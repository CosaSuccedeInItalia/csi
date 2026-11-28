import { API_VERSION, SERVICE_NAME } from '@csi/shared';
import { HealthService } from './health.service';
import type { PrismaService } from '../../prisma/prisma.service';

describe('HealthService', () => {
  function createService(queryRaw: jest.Mock): HealthService {
    return new HealthService({ $queryRaw: queryRaw } as unknown as PrismaService);
  }

  it('reports ok when the database answers', async () => {
    const service = createService(jest.fn().mockResolvedValue([{ '?column?': 1 }]));
    const body = await service.check();

    expect(body.status).toBe('ok');
    expect(body.service).toBe(SERVICE_NAME);
    expect(body.version).toBe(API_VERSION);
    expect(body.checks).toEqual({ database: 'ok' });
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('reports error when the database query throws', async () => {
    const service = createService(jest.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    const body = await service.check();

    expect(body.status).toBe('error');
    expect(body.checks).toEqual({ database: 'error' });
    expect(body.service).toBe('backend');
    expect(body.version).toBe('0.1.0');
  });
});
