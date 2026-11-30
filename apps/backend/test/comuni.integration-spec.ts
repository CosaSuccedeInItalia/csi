import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ISTAT_COMUNI_PROVENANCE } from '@csi/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { AppConfigService } from '../src/config/app-config.service';
import { ImportIstatComuniService } from '../src/ingestion/comuni/import-istat-comuni.service';
import { SchedulerService } from '../src/ingestion/scheduler/scheduler.service';
import { PrismaService } from '../src/prisma/prisma.service';

import { nationalFixtureWorkbook } from './minimal-xlsx';

const miniFixture = path.join(__dirname, 'fixtures/elenco-comuni-mini.xlsx');
const NATIONAL_TOTAL = 7894;

/**
 * Richiede PostgreSQL e le migrazioni. Non fa parte di `pnpm test`.
 */
describe('elenco comuni against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let importer: ImportIstatComuniService;
  let fixtureDir: string;
  let fixturePath: string;

  beforeAll(async () => {
    fixtureDir = await mkdtemp(path.join(tmpdir(), 'csi-istat-test-'));
    fixturePath = path.join(fixtureDir, 'comuni.xlsx');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    importer = new ImportIstatComuniService(prisma, new SchedulerService(prisma), {
      istatComuniFile: fixturePath,
    } as AppConfigService);
    await prisma.$executeRaw`
      TRUNCATE TABLE territory_comune, territory_uts, territory_region, territory_istat_acquisition
      RESTART IDENTITY CASCADE
    `;
    await writeFile(fixturePath, await readFile(miniFixture));
    await expect(importer.importConfigured()).rejects.toThrow(/richieste tutte le 20 regioni/);
    expect(await prisma.territoryIstatAcquisition.count()).toBe(0);

    await writeFile(fixturePath, nationalFixtureWorkbook({ omitted: 1 }));
    await expect(importer.importConfigured()).rejects.toThrow(/deve contenere 7894 comuni/);
    expect(await prisma.territoryComune.count()).toBe(0);
    expect(await prisma.territoryIstatAcquisition.count()).toBe(0);

    await writeFile(fixturePath, nationalFixtureWorkbook());
    const first = await importer.importConfigured();
    expect(first.status).toBe('imported');
    expect(first.rowCount).toBe(NATIONAL_TOTAL);
  });

  afterAll(async () => {
    await prisma.$executeRaw`
      TRUNCATE TABLE territory_comune, territory_uts, territory_region, territory_istat_acquisition
      RESTART IDENTITY CASCADE
    `;
    await rm(fixtureDir, { recursive: true, force: true });
    await prisma.$disconnect();
    await app.close();
  });

  it('finds Milano without caring about case or accents', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ q: 'milano' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      expect.objectContaining({
        codiceIstat: '015146',
        nome: 'Milano',
        nomeAltraLingua: null,
        codiceCatastale: 'F205',
        capoluogoProvincia: true,
        regione: { codice: '03', nome: 'Lombardia' },
        provincia: { codice: '215', nome: 'Milano', sigla: 'MI' },
      }),
    ]);
    expect(response.body.meta).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
    expect(response.body.provenance).toMatchObject({
      ...ISTAT_COMUNI_PROVENANCE,
      referenceDate: '2026-02-21',
    });
    expect(response.body.provenance.lastAcquiredAt).toEqual(expect.any(String));

    const accented = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: 'FORLÌ' });
    expect(accented.body.data.map((item: { codiceIstat: string }) => item.codiceIstat)).toEqual([
      '040012',
    ]);
    const folded = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: 'citta' });
    expect(folded.body.data.map((item: { nome: string }) => item.nome)).toEqual([
      'Città di Castello',
    ]);
  });

  it('searches by ISTAT code and prefix without dropping leading zeroes or region filters', async () => {
    const exact = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: '058091' });
    expect(exact.status).toBe(200);
    expect(exact.body.meta.total).toBe(1);
    expect(exact.body.data[0]).toMatchObject({ codiceIstat: '058091', nome: 'Roma' });

    const prefix = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ q: '058', regione: '12', sort: 'codiceIstat', pageSize: 2, page: 2 });
    expect(prefix.status).toBe(200);
    expect(prefix.body.meta.total).toBeGreaterThan(4);
    expect(prefix.body.data).toHaveLength(2);
    for (const row of prefix.body.data) expect(row.codiceIstat).toMatch(/^058/);

    const excluded = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ q: '058091', regione: '03' });
    expect(excluded.body.meta.total).toBe(0);
  });

  it('prioritizes exact normalized names across pages and filters', async () => {
    const roma = await prisma.territoryComune.findUniqueOrThrow({ where: { istatCode: '058091' } });
    const synthetic = await prisma.territoryComune.findMany({
      where: { nameIt: { startsWith: 'Zeta sintetico' } },
      take: 25,
      orderBy: { istatCode: 'asc' },
    });
    try {
      for (const [index, row] of synthetic.entries()) {
        await prisma.territoryComune.update({
          where: { id: row.id },
          data: {
            nameIt: `Aróma ${String(index).padStart(2, '0')}`,
            nameNormalized: `aroma ${String(index).padStart(2, '0')}`,
          },
        });
      }
      const first = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: 'RÓMA' });
      const second = await request(app.getHttpServer())
        .get('/api/v1/comuni')
        .query({ q: 'roma', page: 2 });
      expect(first.body.meta.total).toBe(26);
      expect(first.body.data[0].codiceIstat).toBe('058091');
      const sorted = await request(app.getHttpServer())
        .get('/api/v1/comuni')
        .query({ q: 'roma', sort: 'codiceIstat', direction: 'desc' });
      expect(sorted.body.data[0].codiceIstat).toBe('058091');
      expect(second.body.data).toHaveLength(6);
      const ids = [...first.body.data, ...second.body.data].map(
        (item: { codiceIstat: string }) => item.codiceIstat,
      );
      expect(new Set(ids).size).toBe(26);
      const filtered = await request(app.getHttpServer())
        .get('/api/v1/comuni')
        .query({ q: 'ROMA', regione: '12', provincia: '258' });
      expect(filtered.body.data[0].codiceIstat).toBe('058091');
      expect(
        filtered.body.data.every(
          (item: { regione: { codice: string }; provincia: { codice: string } }) =>
            item.regione.codice === '12' && item.provincia.codice === '258',
        ),
      ).toBe(true);
      expect(roma.nameIt).toBe('Roma');
    } finally {
      for (const row of synthetic) {
        await prisma.territoryComune.update({
          where: { id: row.id },
          data: { nameIt: row.nameIt, nameNormalized: row.nameNormalized },
        });
      }
    }
  });

  it('filters by region and by the statistical province code', async () => {
    const region = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ regione: '03' });
    expect(region.status).toBe(200);
    expect(
      region.body.data.map((item: { codiceIstat: string }) => item.codiceIstat).sort(),
    ).toEqual(['015002', '015146']);

    const province = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ provincia: '215' });
    expect(province.body.meta.total).toBe(2);

    const empty = await request(app.getHttpServer()).get('/api/v1/comuni').query({ regione: '99' });
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual([]);
    expect(empty.body.meta.totalPages).toBe(0);
  });

  it('paginates in the same order as the full list', async () => {
    const all = await request(app.getHttpServer()).get('/api/v1/comuni').query({ pageSize: '20' });
    const page = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ page: '2', pageSize: '2' });

    expect(all.body.meta).toEqual({
      page: 1,
      pageSize: 20,
      total: NATIONAL_TOTAL,
      totalPages: Math.ceil(NATIONAL_TOTAL / 20),
    });
    expect(page.body.meta).toEqual({
      page: 2,
      pageSize: 2,
      total: NATIONAL_TOTAL,
      totalPages: Math.ceil(NATIONAL_TOTAL / 2),
    });
    expect(page.body.data.map((item: { codiceIstat: string }) => item.codiceIstat)).toEqual(
      all.body.data.slice(2, 4).map((item: { codiceIstat: string }) => item.codiceIstat),
    );
    const names = all.body.data.map((item: { nome: string }) => item.nome);
    expect(names).toEqual(
      [...names].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)),
    );
  });

  it.each(['nome', 'provincia', 'regione', 'codiceIstat'] as const)(
    'sorts %s consistently across pages in both directions',
    async (sort) => {
      for (const direction of ['asc', 'desc']) {
        const all = await request(app.getHttpServer())
          .get('/api/v1/comuni')
          .query({ sort, direction, pageSize: 10 });
        const first = await request(app.getHttpServer())
          .get('/api/v1/comuni')
          .query({ sort, direction, pageSize: 5 });
        const second = await request(app.getHttpServer())
          .get('/api/v1/comuni')
          .query({ sort, direction, pageSize: 5, page: 2 });
        expect(all.status).toBe(200);
        expect([...first.body.data, ...second.body.data]).toEqual(all.body.data);
        expect(
          new Set(all.body.data.map((item: { codiceIstat: string }) => item.codiceIstat)).size,
        ).toBe(10);
      }
    },
  );

  it('rejects unsupported sorting parameters', async () => {
    expect(
      (await request(app.getHttpServer()).get('/api/v1/comuni').query({ sort: 'invalid' })).status,
    ).toBe(400);
    expect(
      (await request(app.getHttpServer()).get('/api/v1/comuni').query({ direction: 'invalid' }))
        .status,
    ).toBe(400);
  });

  it('returns the detail, 404 and 400', async () => {
    const found = await request(app.getHttpServer()).get('/api/v1/comuni/015146');
    expect(found.status).toBe(200);
    expect(found.body.data.codiceIstat).toBe('015146');
    expect(found.body.data.nomeAltraLingua).toBeNull();

    const missing = await request(app.getHttpServer()).get('/api/v1/comuni/000000');
    expect(missing.status).toBe(404);
    expect(missing.body.statusCode).toBe(404);
    expect(missing.body.error).toBe('Not Found');
    expect(missing.body.message).toMatch(/000000/);

    const badCode = await request(app.getHttpServer()).get('/api/v1/comuni/15146');
    expect(badCode.status).toBe(400);

    const shortQuery = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: 'm' });
    expect(shortQuery.status).toBe(400);
    expect(shortQuery.body.statusCode).toBe(400);
  });

  it('lists regions and provinces for the filters', async () => {
    const regioni = await request(app.getHttpServer()).get('/api/v1/regioni');
    expect(regioni.status).toBe(200);
    expect(regioni.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ codice: '03', nome: 'Lombardia', ripartizione: 'Nord-ovest' }),
      ]),
    );
    expect(regioni.body.data.map((item: { codice: string }) => item.codice)).toEqual(
      [...regioni.body.data.map((item: { codice: string }) => item.codice)].sort(),
    );

    const province = await request(app.getHttpServer())
      .get('/api/v1/province')
      .query({ regione: '03' });
    expect(province.body.data).toEqual([
      { codice: '215', nome: 'Milano', sigla: 'MI', regioneCodice: '03' },
    ]);

    const bad = await request(app.getHttpServer()).get('/api/v1/province').query({ regione: '3' });
    expect(bad.status).toBe(400);
  });

  it('imports again without duplicating rows or changing the internal id', async () => {
    const before = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '015146' },
    });
    const again = await importer.importConfigured();
    const after = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '015146' },
    });

    expect(again.status).toBe('imported');
    expect(after.id).toBe(before.id);
    expect(await prisma.territoryComune.count()).toBe(NATIONAL_TOTAL);
    expect(await prisma.territoryRegion.count()).toBe(20);
    expect(await prisma.territoryUts.count()).toBe(20);
    const acquisition = await prisma.territoryIstatAcquisition.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(acquisition.rowCount).toBe(NATIONAL_TOTAL);
    expect(acquisition.contentSha256).toBe(
      createHash('sha256')
        .update(await readFile(fixturePath))
        .digest('hex'),
    );
    expect(await prisma.territoryIstatAcquisition.count()).toBe(1);
  });

  it.each([
    ['missing regions', () => readFile(miniFixture), /richieste tutte le 20 regioni/],
    ['one missing comune', () => nationalFixtureWorkbook({ omitted: 1 }), /non riconciliato/],
    ['national decrease', () => nationalFixtureWorkbook({ omitted: 40 }), /totale nazionale/],
    ['regional decrease', () => nationalFixtureWorkbook({ regionDrop: 8 }), /nella regione/],
  ] as const)('keeps the published snapshot after rejecting %s', async (_case, workbook, error) => {
    const rowsBefore = await prisma.territoryComune.findMany({ orderBy: { id: 'asc' } });
    const acquisitionBefore = await prisma.territoryIstatAcquisition.findUniqueOrThrow({
      where: { id: 1 },
    });
    const original = await readFile(fixturePath);
    try {
      await writeFile(fixturePath, await workbook());
      await expect(importer.importConfigured()).rejects.toThrow(error);
    } finally {
      await writeFile(fixturePath, original);
    }
    const rowsAfter = await prisma.territoryComune.findMany({ orderBy: { id: 'asc' } });
    expect(rowsAfter).toEqual(rowsBefore);
    expect(await prisma.territoryIstatAcquisition.findUnique({ where: { id: 1 } })).toEqual(
      acquisitionBefore,
    );
  });

  it('reads rows, count and provenance from the same snapshot during publication', async () => {
    const comune = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '015146' },
    });
    const original = await prisma.territoryIstatAcquisition.findUniqueOrThrow({ where: { id: 1 } });
    const nextDate = new Date('2026-02-22');
    const newCode = '999999';
    const { pending } = await prisma.$transaction(async (writer) => {
      await writer.$executeRaw`LOCK TABLE territory_istat_acquisition IN ACCESS EXCLUSIVE MODE`;
      const pending = request(app.getHttpServer())
        .get('/api/v1/comuni')
        .query({ q: 'milano' })
        .then((response) => response);

      // Wait until the reader reaches provenance while the old rows remain visible.
      let waiting = false;
      for (let attempt = 0; attempt < 50 && !waiting; attempt += 1) {
        const [state] = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database()
              AND wait_event_type = 'Lock'
              AND query LIKE '%territory_istat_acquisition%'
          ) AS waiting
        `;
        waiting = state.waiting;
        if (!waiting) await delay(40);
      }
      expect(waiting).toBe(true);

      await writer.territoryComune.create({
        data: {
          istatCode: newCode,
          catastaleCode: 'X999',
          nameIt: 'Milano di prova',
          nameNormalized: 'milano di prova',
          utsId: comune.utsId,
          regionId: comune.regionId,
          isCapoluogo: false,
        },
      });
      await writer.territoryIstatAcquisition.update({
        where: { id: 1 },
        data: { referenceDate: nextDate, rowCount: original.rowCount + 1 },
      });
      return { pending };
    });

    try {
      const oldResponse = await pending;
      expect(oldResponse.status).toBe(200);
      expect(oldResponse.body.meta.total).toBe(1);
      expect(
        oldResponse.body.data.map((item: { codiceIstat: string }) => item.codiceIstat),
      ).toEqual(['015146']);
      expect(oldResponse.body.provenance.referenceDate).toBe('2026-02-21');

      const newResponse = await request(app.getHttpServer())
        .get('/api/v1/comuni')
        .query({ q: 'milano' });
      expect(newResponse.body.meta.total).toBe(2);
      expect(newResponse.body.provenance.referenceDate).toBe('2026-02-22');
    } finally {
      await prisma.$transaction([
        prisma.territoryComune.delete({ where: { istatCode: newCode } }),
        prisma.territoryIstatAcquisition.update({
          where: { id: 1 },
          data: { referenceDate: original.referenceDate, rowCount: original.rowCount },
        }),
      ]);
    }
  });

  it('preserves IDs across changes to either official code', async () => {
    const before = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '015146' },
    });
    const otherBefore = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '015002' },
    });
    const stableIstat = await prisma.territoryComune.findUniqueOrThrow({
      where: { istatCode: '001001' },
    });
    await writeFile(fixturePath, nationalFixtureWorkbook({ recode: true }));
    await expect(importer.importConfigured()).resolves.toMatchObject({ status: 'imported' });

    expect(await prisma.territoryComune.findUnique({ where: { istatCode: '215146' } })).toEqual({
      ...before,
      istatCode: '215146',
    });
    expect(await prisma.territoryComune.findUnique({ where: { istatCode: '015146' } })).toEqual({
      ...otherBefore,
      istatCode: '015146',
    });
    expect(await prisma.territoryComune.findUnique({ where: { istatCode: '015002' } })).toBeNull();
    expect(await prisma.territoryComune.findUnique({ where: { istatCode: '001001' } })).toEqual({
      ...stableIstat,
      catastaleCode: 'Y074',
    });
  });
});
