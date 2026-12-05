import { ExecutionContext } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SchedulerService } from '../../ingestion/scheduler/scheduler.service';
import {
  APPROVED_QUIRINALE_REVISIONS,
  chapter,
  historicalOutsideChapterItems,
  prepareQuirinale,
  QUIRINALE_SHA256,
} from '../../quirinale-preview-data';
import * as previewData from '../../quirinale-preview-data';
import { importQuirinale } from '../../import-quirinale-preview';
import { PrismaClient } from '@prisma/client';
import { QuirinaleBudgetController, QuirinaleGuard } from './quirinale-budget.module';
import { extractCatalog, QuirinaleCatalogService } from './quirinale-catalog.service';

describe('anteprima Quirinale', () => {
  const saved = process.env;
  afterEach(() => {
    process.env = saved;
    jest.restoreAllMocks();
  });
  const ctx = (token?: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ get: () => token }) }),
    }) as unknown as ExecutionContext;
  it('richiede development, opt-in e token', () => {
    process.env = {
      ...saved,
      NODE_ENV: 'production',
      CSI_QUIRINALE_PREVIEW: '1',
      CSI_QUIRINALE_PREVIEW_TOKEN: 'x'.repeat(32),
    };
    const guard = new QuirinaleGuard();
    expect(() => guard.canActivate(ctx('x'.repeat(32)))).toThrow();
    process.env.NODE_ENV = 'development';
    process.env.CSI_QUIRINALE_PREVIEW = '0';
    expect(() => guard.canActivate(ctx('x'.repeat(32)))).toThrow();
    process.env.CSI_QUIRINALE_PREVIEW = '1';
    expect(() => guard.canActivate(ctx('y'.repeat(32)))).toThrow();
    expect(guard.canActivate(ctx('x'.repeat(32)))).toBe(true);
  });
  it('nega JSON con SHA sconosciuto', () =>
    expect(() => prepareQuirinale(Buffer.from('{}'))).toThrow('SHA256 Quirinale non autorizzato'));
  it('riconosce preventivo, conto consuntivo e rendiconto con deduplica', () => {
    const html =
      '<h1>Archivio dei bilanci</h1><a href="/p/bilancio">Bilancio 2025</a><a href="/p/consuntivo">Conto consuntivo</a><a href="/p/rendiconto">Rendiconto</a><a href="/p/rendiconto">Rendiconto</a><a href="https://evil.test/p">Rendiconto</a>';
    expect(extractCatalog(html)).toEqual([
      'https://www.quirinale.it/p/bilancio',
      'https://www.quirinale.it/p/consuntivo',
      'https://www.quirinale.it/p/rendiconto',
    ]);
    expect(() => extractCatalog('<h1>403</h1>')).toThrow();
  });
  it('risponde con metadati e dettagli dello stesso snapshot', async () => {
    const summary = {
      year: 2017,
      plannedRevenueCashCents: 500,
      plannedExpenseCashCents: 500,
    };
    const detail = {
      ...summary,
      chapters: [
        { direction: 'entrate', titleNumber: 1, plannedCashCents: 300 },
        { direction: 'entrate', titleNumber: 2, plannedCashCents: 10 },
        { direction: 'entrate', titleNumber: 3, plannedCashCents: 20 },
        { direction: 'entrate', titleNumber: 4, plannedCashCents: 30 },
        { direction: 'spese', titleNumber: 1, plannedCashCents: 390 },
        { direction: 'spese', titleNumber: 2, plannedCashCents: 10 },
        { direction: 'spese', titleNumber: 3, plannedCashCents: 20 },
        { direction: 'spese', titleNumber: 4, plannedCashCents: 30 },
      ],
      outsideChapterItems: [
        { direction: 'entrate', plannedCashCents: 140 },
        { direction: 'entrate', plannedCashCents: null },
        { direction: 'spese', plannedCashCents: 50 },
      ],
    };
    const operating = {
      operatingCashRevenueCents: 310,
      operatingCashExpenseCents: 400,
      operatingCashRevenueTitles: { I: 300, II: 10 },
      operatingCashSpendingTitles: { I: 390, II: 10 },
    };
    const db = {
      quirinaleSnapshot: {
        findUnique: jest.fn().mockResolvedValue({ id: 's', importedAt: new Date('2026-01-01') }),
      },
      quirinaleYear: {
        findMany: jest.fn().mockResolvedValue([{ year: 2017, summary, detail }]),
        findUnique: jest.fn().mockResolvedValue({ detail }),
      },
    };
    const c = new QuirinaleBudgetController(db as unknown as PrismaService);
    expect(await c.history()).toEqual([
      {
        referenceYear: 2017,
        importedAt: new Date('2026-01-01'),
        payload: { ...summary, ...operating },
      },
    ]);
    expect(db.quirinaleYear.findMany).toHaveBeenCalledTimes(1);
    expect(await c.detail(2017)).toEqual({
      referenceYear: 2017,
      importedAt: new Date('2026-01-01'),
      payload: { ...detail, ...operating },
    });
  });
  it('conserva competenza nulla e zero distinti nelle poste documentate', () => {
    const row = (competenza: number | null) => ({
      denominazione: 'Fondo',
      valori_centesimi: { residui: null, competenza, cassa: 100 },
      fonte: {
        url: 'https://www.quirinale.it/bilancio.pdf#page=2',
        pagina_pdf: 2,
        metodo: 'lettura',
      },
      stato: 'verificato',
      simboli_fonte: { competenza: competenza === 0 ? '=' : null },
    });
    const result = historicalOutsideChapterItems({
      altre_poste: { entrate: [row(null), row(0)], spese: [] },
    });
    expect(result.map((x) => x.amountCents)).toEqual([null, 0]);
    expect(result[0].source.page).toBe(2);
    expect(result[1]).toEqual(expect.objectContaining({ sourceSymbols: { competenza: '=' } }));
  });

  it('preferisce la revisione ammessa più recente anche se quella precedente è stata reimportata', async () => {
    const revisions = APPROVED_QUIRINALE_REVISIONS as string[];
    const candidate = 'f'.repeat(64);
    revisions.push(candidate);
    try {
      const findUnique = jest
        .fn()
        .mockImplementation(({ where }: { where: { contentSha256: string } }) =>
          Promise.resolve({ id: where.contentSha256, importedAt: new Date('2026-01-01') }),
        );

      const c = new QuirinaleBudgetController({
        quirinaleSnapshot: { findUnique },
        quirinaleYear: { findMany: jest.fn().mockResolvedValue([]) },
      } as unknown as PrismaService);
      await c.history();
      expect(findUnique).toHaveBeenCalledTimes(1);
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { contentSha256: candidate } }),
      );
    } finally {
      revisions.pop();
    }
  });

  it('conserva classificazione e fonte delle sottovoci verificate', () => {
    const url = 'https://www.quirinale.it/bilancio.pdf#page=6';
    const result = chapter({
      direzione: 'spese',
      codice: '10',
      denominazione: 'Personale',
      titolo_numero: '1',
      categoria_numero: '1',
      preventivo_centesimi: { competenza: 10 },
      fonte: { url, pagina_pdf: 6 },
      classificazione_fonte: { url, pagina_pdf: 6, metodo: 'lettura_visuale_pdf_originale' },
      sottovoci_stato: 'verificate_visivamente_e_quadrate',
      sottovoci: [
        {
          denominazione: 'Personale di ruolo',
          preventivo_centesimi: { competenza: 10 },
          fonte: { url, pagina_pdf: 6, metodo: 'lettura_visuale_pdf_originale' },
          stato: 'verificato_visivamente',
        },
      ],
    });
    expect(result.titleNumber).toBe(1);
    expect(result.categoryNumber).toBe(1);
    expect(result.classificationSource?.page).toBe(6);
    expect(result.subitems[0]).toEqual(
      expect.objectContaining({
        evidence: 'verificato_visivamente',
        sourceMethod: 'lettura_visuale_pdf_originale',
      }),
    );
  });

  it('usa lo SHA validato per insert e reimport senza aggiornare data o payload', async () => {
    const parsed = { contentSha256: QUIRINALE_SHA256, source: {}, years: [] };
    jest.spyOn(previewData, 'prepareQuirinale').mockReturnValue(parsed);
    const saved = { id: 's', importedAt: new Date('2026-01-01') };
    const findUnique = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(saved);
    const create = jest.fn().mockResolvedValue(saved);
    const prisma = {
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ quirinaleSnapshot: { findUnique, create } }),
    };
    const first = await importQuirinale(prisma as unknown as PrismaClient, Buffer.from('fake'));
    const second = await importQuirinale(prisma as unknown as PrismaClient, Buffer.from('fake'));
    expect(first.status).toBe('imported');
    expect(second.status).toBe('unchanged');
    expect(second.importedAt).toEqual(first.importedAt);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ contentSha256: QUIRINALE_SHA256 }),
      }),
    );
  });

  it('registra HTTP 403 senza modificare gli snapshot', async () => {
    const create = jest.fn().mockResolvedValue({});
    const db = {
      quirinaleSnapshot: { findFirst: jest.fn().mockResolvedValue({ source: {} }) },
      quirinaleCatalogCheck: { create },
    };
    const scheduler = {
      withJobLock: async (_key: string, callback: () => Promise<void>) => {
        await callback();
        return true;
      },
    };
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 403 }));
    const service = new QuirinaleCatalogService(
      db as unknown as PrismaService,
      scheduler as unknown as SchedulerService,
    );

    await service.check();
    service.onModuleDestroy();
    expect(create).toHaveBeenCalledWith({
      data: { status: 'error', result: expect.objectContaining({ error: 'Catalogo HTTP 403' }) },
    });
  });

  it('registra noti e nuovi senza importare documenti', async () => {
    const create = jest.fn().mockResolvedValue({});
    const db = {
      quirinaleSnapshot: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ source: { url: 'https://www.quirinale.it/p/known' } }),
      },
      quirinaleCatalogCheck: { create },
    };
    const scheduler = {
      withJobLock: async (_key: string, callback: () => Promise<void>) => {
        await callback();
        return true;
      },
    };
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(
          '<h1>Archivio dei bilanci</h1><a href="/p/known">Bilancio 2024</a><a href="/p/new">Conto consuntivo</a>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        ),
      );
    const service = new QuirinaleCatalogService(
      db as unknown as PrismaService,
      scheduler as unknown as SchedulerService,
    );
    await service.check();
    service.onModuleDestroy();
    expect(create).toHaveBeenCalledWith({
      data: {
        status: 'ok',
        result: expect.objectContaining({
          known: ['https://www.quirinale.it/p/known'],
          pending: ['https://www.quirinale.it/p/new'],
        }),
      },
    });
  });
});
