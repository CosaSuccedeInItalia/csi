import { ExecutionContext } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SchedulerService } from '../../ingestion/scheduler/scheduler.service';
import { prepareQuirinale } from '../../quirinale-preview-data';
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
    const db = {
      quirinaleSnapshot: {
        findFirst: jest.fn().mockResolvedValue({ id: 's', importedAt: new Date('2026-01-01') }),
      },
      quirinaleYear: {
        findMany: jest.fn().mockResolvedValue([{ year: 2016, summary: { year: 2016 } }]),
        findUnique: jest.fn().mockResolvedValue({ detail: { year: 2016, chapters: [] } }),
      },
    };
    const c = new QuirinaleBudgetController(db as unknown as PrismaService);
    expect(await c.history()).toEqual([
      { referenceYear: 2016, importedAt: new Date('2026-01-01'), payload: { year: 2016 } },
    ]);
    expect(await c.detail(2016)).toEqual({
      referenceYear: 2016,
      importedAt: new Date('2026-01-01'),
      payload: { year: 2016, chapters: [] },
    });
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
