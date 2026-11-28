import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ISTAT_COMUNI_PROVENANCE } from '@csi/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AppConfigService } from '../src/config/app-config.service';
import { ImportIstatComuniService } from '../src/ingestion/comuni/import-istat-comuni.service';
import { SchedulerService } from '../src/ingestion/scheduler/scheduler.service';
import { PrismaService } from '../src/prisma/prisma.service';

const fixturePath = path.join(__dirname, 'fixtures/elenco-comuni-mini.xlsx');

/**
 * Richiede PostgreSQL e le migrazioni. Non fa parte di `pnpm test`.
 */
describe('elenco comuni against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let importer: ImportIstatComuniService;

  beforeAll(async () => {
    process.env.ISTAT_COMUNI_FILE = fixturePath;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    importer = new ImportIstatComuniService(
      prisma,
      new SchedulerService(prisma),
      app.get(AppConfigService),
    );
    await prisma.$executeRaw`
      TRUNCATE TABLE territory_comune, territory_uts, territory_region, territory_istat_acquisition
      RESTART IDENTITY CASCADE
    `;
    const first = await importer.importConfigured();
    expect(first.status).toBe('imported');
    expect(first.rowCount).toBe(10);
  });

  afterAll(async () => {
    await prisma.$executeRaw`
      TRUNCATE TABLE territory_comune, territory_uts, territory_region, territory_istat_acquisition
      RESTART IDENTITY CASCADE
    `;
    delete process.env.ISTAT_COMUNI_FILE;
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

    expect(all.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 10, totalPages: 1 });
    expect(page.body.meta).toEqual({ page: 2, pageSize: 2, total: 10, totalPages: 5 });
    expect(page.body.data.map((item: { codiceIstat: string }) => item.codiceIstat)).toEqual(
      all.body.data.slice(2, 4).map((item: { codiceIstat: string }) => item.codiceIstat),
    );
    const names = all.body.data.map((item: { nome: string }) => item.nome);
    expect(names).toEqual(
      [...names].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0)),
    );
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
    expect(await prisma.territoryComune.count()).toBe(10);
    expect(await prisma.territoryRegion.count()).toBe(7);
    expect(await prisma.territoryUts.count()).toBe(7);
    const acquisition = await prisma.territoryIstatAcquisition.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(acquisition.rowCount).toBe(10);
    expect(acquisition.contentSha256).toBe(
      createHash('sha256').update(readFileSync(fixturePath)).digest('hex'),
    );
    expect(await prisma.territoryIstatAcquisition.count()).toBe(1);
  });
});
