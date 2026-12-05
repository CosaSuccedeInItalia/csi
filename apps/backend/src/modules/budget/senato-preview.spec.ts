import { ExecutionContext } from '@nestjs/common';
import { SenatoBudgetController, SenatoPreviewGuard } from './senato-budget.module';
import {
  COMPOSITE_SHA256,
  COMPOSITE_V2_SHA256,
  COMPOSITE_V3_SHA256,
  validateComposite,
  validateCompositeV2,
  validateCompositeV3,
  validateDocument,
} from '../../import-senato-preview';
import { PrismaService } from '../../prisma/prisma.service';

describe('anteprima Senato', () => {
  const original = process.env;
  afterEach(() => {
    process.env = original;
  });
  const context = (token?: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ get: () => token }) }),
    }) as unknown as ExecutionContext;

  it('nega production anche con opt-in e token valido', () => {
    process.env = {
      ...original,
      NODE_ENV: 'production',
      CSI_SENATO_PREVIEW: '1',
      CSI_SENATO_PREVIEW_TOKEN: 'a'.repeat(32),
    };
    expect(() => new SenatoPreviewGuard().canActivate(context('a'.repeat(32)))).toThrow();
  });

  it('nega senza opt-in, token, o con token errato e consente development autorizzato', () => {
    process.env = {
      ...original,
      NODE_ENV: 'development',
      CSI_SENATO_PREVIEW: '0',
      CSI_SENATO_PREVIEW_TOKEN: 'a'.repeat(32),
    };
    const guard = new SenatoPreviewGuard();
    expect(() => guard.canActivate(context('a'.repeat(32)))).toThrow();
    process.env.CSI_SENATO_PREVIEW = '1';
    expect(() => guard.canActivate(context())).toThrow();
    expect(() => guard.canActivate(context('b'.repeat(32)))).toThrow();
    expect(guard.canActivate(context('a'.repeat(32)))).toBe(true);
    process.env.CSI_SENATO_PREVIEW_TOKEN = 'short';
    expect(() => guard.canActivate(context('short'))).toThrow();
  });

  it('rifiuta un documento non approvato prima delle scritture', () => {
    expect(() => validateDocument(Buffer.from('{}'))).toThrow('SHA256 non autorizzato');
  });

  it('preferisce il composito 2024 anche quando la query temporale restituisce il file base', async () => {
    const base = { referenceYear: 2024, contentSha256: 'base' };
    const composite = { referenceYear: 2024, contentSha256: COMPOSITE_SHA256 };
    const v2 = { referenceYear: 2024, contentSha256: COMPOSITE_V2_SHA256 };
    const v3 = { referenceYear: 2024, contentSha256: COMPOSITE_V3_SHA256 };
    const store = {
      findFirst: jest.fn().mockResolvedValue(base),
      findUnique: jest
        .fn()
        .mockImplementation(({ where }: { where: { contentSha256: string } }) =>
          Promise.resolve(
            where.contentSha256 === COMPOSITE_V3_SHA256
              ? v3
              : where.contentSha256 === COMPOSITE_V2_SHA256
                ? v2
                : composite,
          ),
        ),
    };
    const controller = new SenatoBudgetController({
      senatoBudgetSnapshot: store,
    } as unknown as PrismaService);
    await expect(controller.latest()).resolves.toEqual(v3);
    await expect(controller.year(2024)).resolves.toEqual(v3);
    store.findUnique.mockImplementation(({ where }: { where: { contentSha256: string } }) =>
      Promise.resolve(where.contentSha256 === COMPOSITE_V2_SHA256 ? v2 : null),
    );
    await expect(controller.year(2024)).resolves.toEqual(v2);
    store.findUnique.mockImplementation(({ where }: { where: { contentSha256: string } }) =>
      Promise.resolve(where.contentSha256 === COMPOSITE_SHA256 ? composite : null),
    );
    await expect(controller.year(2024)).resolves.toEqual(composite);
    expect(store.findUnique).toHaveBeenCalledWith({ where: { contentSha256: COMPOSITE_SHA256 } });
    store.findUnique.mockResolvedValue(null);
    await expect(controller.year(2024)).resolves.toEqual(base);
  });

  it('rifiuta le sezioni aggiuntive mancanti o incomplete', () => {
    expect(() => validateCompositeV3({})).toThrow('Capitoli storici Senato non validi');
    expect(() => validateCompositeV2({})).toThrow('Dati senatori o preventivo 2025 non validi');
    expect(() =>
      validateCompositeV2({ serie_senatori: { serie: [] }, dettaglio_preventivo_2025: {} }),
    ).toThrow();
  });

  it('valida struttura e copertura delle due serie senza correggere le discordanze', () => {
    const annual = Array.from({ length: 10 }, (_, i) => ({
      esercizio: 2015 + i,
      consuntivo_spese_titoli_I_II_netto_risparmi_euro: '1.00',
      fonte_url: 'https://example.test/annual',
      pagina_pdf: 1,
    }));
    const staff = Array.from({ length: 11 }, (_, i) => ({
      anno: 2015 + i,
      assistenti: 1,
      coadiutori: 1,
      segretari: 1,
      stenografi: 1,
      consiglieri: 1,
      totale_pubblicato: 6,
      somma_categorie: 5,
      quadratura: 'discordanza_nella_fonte_da_verificare',
      data_puntuale: null,
    }));
    const data = {
      serie_annuale: {
        stato: 'verificata',
        unita: 'EUR',
        metodo: 'fonte',
        consuntivi: annual,
        preventivo_2025: {},
        limiti: [],
      },
      serie_personale: {
        fonte_url: 'https://example.test/staff',
        sha256_html: 'abc',
        consultato_il: '2026-12-04',
        serie: staff,
      },
    };
    expect(() => validateComposite(data)).not.toThrow();
    staff[0].anno = 2016;
    expect(() => validateComposite(data)).toThrow('Serie Senato non valide');
    staff[0].anno = 2015;
    annual.pop();
    expect(() => validateComposite(data)).toThrow('Serie Senato non valide');
  });
});
