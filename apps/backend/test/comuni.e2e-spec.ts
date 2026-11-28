import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('comuni contract', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn(),
        $disconnect: jest.fn(),
        $queryRaw: jest.fn(),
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

  it('rejects a query shorter than two characters', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/comuni').query({ q: 'm' });

    expect(response.status).toBe(400);
    expect(response.body.statusCode).toBe(400);
    expect(response.body.error).toBe('Bad Request');
    expect(messageText(response.body.message)).toMatch(/almeno 2 caratteri/);
  });

  it('rejects a region code that is not two digits', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ regione: '3' });

    expect(response.status).toBe(400);
    expect(messageText(response.body.message)).toMatch(/2 cifre/);
  });

  it('rejects a page size above 100', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/comuni')
      .query({ pageSize: '101' });

    expect(response.status).toBe(400);
    expect(messageText(response.body.message)).toMatch(/pageSize/);
  });

  it('rejects a comune code that is not six digits', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/comuni/15146');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Bad Request');
  });

  it('documents the territorial endpoints in OpenAPI', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json');

    expect(response.status).toBe(200);
    expect(response.body.paths['/api/v1/comuni'].get).toBeDefined();
    expect(response.body.paths['/api/v1/comuni/{codiceIstat}'].get).toBeDefined();
    expect(response.body.paths['/api/v1/regioni'].get).toBeDefined();
    expect(response.body.paths['/api/v1/province'].get).toBeDefined();
    const list = response.body.paths['/api/v1/comuni'].get;
    expect(list.responses['200']).toBeDefined();
    expect(list.responses['400']).toBeDefined();
    expect(list.parameters.map((item: { name: string }) => item.name)).toEqual(
      expect.arrayContaining(['q', 'regione', 'provincia', 'page', 'pageSize']),
    );
  });
});

function messageText(message: unknown): string {
  return Array.isArray(message) ? message.join(' ') : String(message);
}
