import type { PrismaService } from './prisma/prisma.service';
import { WorkerService } from './worker.service';

describe('WorkerService', () => {
  it('fails startup when the database does not answer', async () => {
    const service = new WorkerService({
      $queryRaw: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    } as unknown as PrismaService);

    await expect(service.onModuleInit()).rejects.toThrow(/database non raggiungibile/);
  });

  it('resolves when the database answers', async () => {
    const service = new WorkerService({
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaService);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
  });
});
