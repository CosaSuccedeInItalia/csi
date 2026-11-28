import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { API_VERSION } from '@csi/shared';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('GET /api/v1/health', () => {
  let app: INestApplication;
  const queryRaw = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn(),
        $disconnect: jest.fn(),
        $queryRaw: queryRaw,
        onModuleInit: jest.fn(),
        onModuleDestroy: jest.fn(),
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    queryRaw.mockReset();
  });

  it('returns 200 and the agreed contract when PostgreSQL answers', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000');

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(response.body).toEqual({
      status: 'ok',
      service: 'backend',
      version: API_VERSION,
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      checks: { database: 'ok' },
    });
  });

  it('returns 503 and the same schema when PostgreSQL does not answer', async () => {
    queryRaw.mockRejectedValue(new Error('connect ECONNREFUSED'));

    const response = await request(app.getHttpServer()).get('/api/v1/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'error',
      service: 'backend',
      version: '0.1.0',
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      checks: { database: 'error' },
    });
  });

  it('documents the health contract in OpenAPI', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json');

    expect(response.status).toBe(200);
    expect(response.body.paths['/api/v1/health'].get).toBeDefined();
    const success = response.body.paths['/api/v1/health'].get.responses['200'];
    const unavailable = response.body.paths['/api/v1/health'].get.responses['503'];
    expect(success).toBeDefined();
    expect(unavailable).toBeDefined();
  });

  it('returns a uniform error body for unknown routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/missing');

    expect(response.status).toBe(404);
    expect(response.body.statusCode).toBe(404);
    expect(response.body.error).toBe('Not Found');
    expect(response.body.path).toBe('/api/v1/missing');
    expect(response.body.timestamp).toEqual(expect.any(String));
    expect(response.body.message).toEqual(expect.any(String));
  });
});
