import { SchedulerService, advisoryLockKey } from './scheduler.service';
import type { PrismaService } from '../../prisma/prisma.service';

describe('SchedulerService', () => {
  it('keeps a stable lock key for the same job name', () => {
    expect(advisoryLockKey('istat-population')).toBe(advisoryLockKey('istat-population'));
    expect(advisoryLockKey('istat-population')).not.toBe(advisoryLockKey('other'));
  });

  it('runs the task when the advisory lock is acquired', async () => {
    const task = jest.fn().mockResolvedValue(undefined);
    const service = new SchedulerService(mockPrisma(true) as unknown as PrismaService);

    await expect(service.withJobLock('demo', task)).resolves.toBe(true);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('skips the task when the lock is already held', async () => {
    const task = jest.fn();
    const service = new SchedulerService(mockPrisma(false) as unknown as PrismaService);

    await expect(service.withJobLock('demo', task)).resolves.toBe(false);
    expect(task).not.toHaveBeenCalled();
  });

  it('propagates a task failure so the transaction rolls back the lock', async () => {
    const task = jest.fn().mockRejectedValue(new Error('job failed'));
    const service = new SchedulerService(mockPrisma(true) as unknown as PrismaService);

    await expect(service.withJobLock('demo', task)).rejects.toThrow('job failed');
  });
});

function mockPrisma(acquired: boolean): Pick<PrismaService, '$transaction'> {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ acquired }]),
  };
  return {
    $transaction: (async (fn: (client: typeof tx) => Promise<boolean>) =>
      fn(tx)) as unknown as PrismaService['$transaction'],
  };
}
