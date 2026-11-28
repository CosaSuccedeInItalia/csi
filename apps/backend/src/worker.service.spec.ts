import type { ImportIstatComuniService } from './ingestion/comuni/import-istat-comuni.service';
import type { PrismaService } from './prisma/prisma.service';
import { WorkerService } from './worker.service';

describe('WorkerService', () => {
  it('fails startup when the database does not answer', async () => {
    const importComuni = mockImport();
    const service = new WorkerService(
      {
        $queryRaw: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
        territoryComune: { count: jest.fn() },
      } as unknown as PrismaService,
      importComuni,
    );

    await expect(service.onModuleInit()).rejects.toThrow(/database non raggiungibile/);
    expect(importComuni.importConfigured).not.toHaveBeenCalled();
  });

  it('skips the import when comuni are already stored', async () => {
    const importComuni = mockImport();
    const service = new WorkerService(
      {
        $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        territoryComune: { count: jest.fn().mockResolvedValue(7894) },
      } as unknown as PrismaService,
      importComuni,
    );

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(importComuni.importConfigured).not.toHaveBeenCalled();
  });

  it('imports when the territorial tables are empty', async () => {
    const importComuni = mockImport();
    const service = new WorkerService(
      {
        $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        territoryComune: { count: jest.fn().mockResolvedValue(0) },
      } as unknown as PrismaService,
      importComuni,
    );

    await service.onModuleInit();
    expect(importComuni.importConfigured).toHaveBeenCalledWith({ onlyIfEmpty: true });
  });

  it('retries a transient initial import failure and stops after success', async () => {
    jest.useFakeTimers();
    const importComuni = mockImport();
    importComuni.importConfigured.mockRejectedValueOnce(new Error('ISTAT non raggiungibile'));
    const service = new WorkerService(
      {
        $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        territoryComune: { count: jest.fn().mockResolvedValue(0) },
      } as unknown as PrismaService,
      importComuni,
    );

    try {
      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(importComuni.importConfigured).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(importComuni.importConfigured).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(importComuni.importConfigured).toHaveBeenCalledTimes(2);
    } finally {
      service.onModuleDestroy();
      jest.useRealTimers();
    }
  });
});

function mockImport(): ImportIstatComuniService & {
  importConfigured: jest.Mock;
} {
  return {
    importConfigured: jest.fn().mockResolvedValue({
      status: 'imported',
      rowCount: 7894,
      contentSha256: 'a'.repeat(64),
      referenceDate: '2026-02-21',
      acquiredAt: '2026-11-28T21:00:00.000Z',
    }),
  } as unknown as ImportIstatComuniService & { importConfigured: jest.Mock };
}
