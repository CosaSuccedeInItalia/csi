import path from 'node:path';
import type { AppConfigService } from '../../config/app-config.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { SchedulerService } from '../scheduler/scheduler.service';
import { ISTAT_COMUNI_JOB_KEY } from './istat-comuni.constants';
import { ImportIstatComuniService } from './import-istat-comuni.service';

const fixture = path.join(__dirname, '../../../test/fixtures/elenco-comuni-mini.xlsx');

describe('ImportIstatComuniService', () => {
  it('does not write when another import holds the lock', async () => {
    const transaction = jest.fn();
    const withJobLock = jest.fn().mockResolvedValue(false);
    const service = new ImportIstatComuniService(
      { $transaction: transaction } as unknown as PrismaService,
      { withJobLock } as unknown as SchedulerService,
      { istatComuniFile: fixture } as AppConfigService,
    );

    const result = await service.importConfigured();

    expect(result.status).toBe('locked');
    expect(result.rowCount).toBe(10);
    expect(result.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(withJobLock).toHaveBeenCalledWith(
      ISTAT_COMUNI_JOB_KEY,
      expect.any(Function),
      expect.objectContaining({ leaseMs: expect.any(Number) }),
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('skips the write on startup when the table is no longer empty', async () => {
    const transaction = jest.fn();
    const count = jest.fn().mockResolvedValue(4);
    const withJobLock = jest.fn(async (_key: string, task: () => Promise<void>) => {
      await task();
      return true;
    });
    const service = new ImportIstatComuniService(
      {
        $transaction: transaction,
        territoryComune: { count },
      } as unknown as PrismaService,
      { withJobLock } as unknown as SchedulerService,
      { istatComuniFile: fixture } as AppConfigService,
    );

    const result = await service.importConfigured({ onlyIfEmpty: true });

    expect(result.status).toBe('skipped');
    expect(result.rowCount).toBe(4);
    expect(transaction).not.toHaveBeenCalled();
  });
});
