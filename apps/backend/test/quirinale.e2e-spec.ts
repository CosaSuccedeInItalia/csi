import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('quirinale preview contract', () => {
  let app: INestApplication;
  const saved = process.env;
  beforeAll(async () => {
    process.env = {
      ...saved,
      NODE_ENV: 'development',
      CSI_QUIRINALE_PREVIEW: '1',
      CSI_QUIRINALE_PREVIEW_TOKEN: 't'.repeat(32),
    };
    const snapshot = { id: 'snapshot', importedAt: new Date('2026-12-05T00:00:00Z') };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        onModuleInit: jest.fn(),
        onModuleDestroy: jest.fn(),
        quirinaleSnapshot: { findUnique: jest.fn().mockResolvedValue(snapshot) },
        quirinaleYear: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { year: 2016, summary: { year: 2016, context: 'internal_preview' } },
            ]),
          findUnique: jest
            .fn()
            .mockImplementation(({ where }: { where: { snapshotId_year: { year: number } } }) =>
              Promise.resolve(
                where.snapshotId_year.year === 2016
                  ? { detail: { year: 2016, chapters: [] } }
                  : null,
              ),
            ),
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    process.env = saved;
  });
  it('blocca chiamate senza token e in production', async () => {
    expect(
      (await request(app.getHttpServer()).get('/api/v1/bilanci/quirinale/storico')).status,
    ).toBe(404);
    process.env.NODE_ENV = 'production';
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/bilanci/quirinale/storico')
          .set('X-CSI-Quirinale-Token', 't'.repeat(32))
      ).status,
    ).toBe(404);
    process.env.NODE_ENV = 'development';
  });
  it('espone gli envelope e distingue anno assente e non numerico', async () => {
    const token = 't'.repeat(32);
    const history = await request(app.getHttpServer())
      .get('/api/v1/bilanci/quirinale/storico')
      .set('X-CSI-Quirinale-Token', token);
    expect(history.status).toBe(200);
    expect(history.headers['cache-control']).toBe('no-store');
    expect(history.body).toEqual([
      {
        referenceYear: 2016,
        importedAt: '2026-12-05T00:00:00.000Z',
        payload: {
          year: 2016,
          context: 'internal_preview',
          operatingCashRevenueCents: null,
          operatingCashExpenseCents: null,
        },
      },
    ]);
    const detail = await request(app.getHttpServer())
      .get('/api/v1/bilanci/quirinale/2016')
      .set('X-CSI-Quirinale-Token', token);
    expect(detail.body).toEqual({
      referenceYear: 2016,
      importedAt: '2026-12-05T00:00:00.000Z',
      payload: {
        year: 2016,
        chapters: [],
        operatingCashRevenueCents: null,
        operatingCashExpenseCents: null,
      },
    });
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/bilanci/quirinale/1999')
          .set('X-CSI-Quirinale-Token', token)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/bilanci/quirinale/abc')
          .set('X-CSI-Quirinale-Token', token)
      ).status,
    ).toBe(400);
  });
});
