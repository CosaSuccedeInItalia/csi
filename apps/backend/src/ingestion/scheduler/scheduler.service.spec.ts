import type { PrismaService } from '../../prisma/prisma.service';
import { SchedulerService } from './scheduler.service';

describe('SchedulerService', () => {
  it('runs the task and releases the lease when the lock is acquired', async () => {
    const task = jest.fn().mockResolvedValue(undefined);
    const queryRaw = jest.fn().mockResolvedValue([{ job_key: 'demo' }]);
    const executeRaw = jest.fn().mockResolvedValue(1);
    const service = new SchedulerService(mockPrisma(queryRaw, executeRaw));

    await expect(
      service.withJobLock('demo', task, { leaseMs: 60_000, heartbeatMs: 20_000, owner: 'a' }),
    ).resolves.toBe(true);

    expect(task).toHaveBeenCalledTimes(1);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it('skips the task when another owner holds the lease', async () => {
    const task = jest.fn();
    const queryRaw = jest.fn().mockResolvedValue([]);
    const executeRaw = jest.fn();
    const service = new SchedulerService(mockPrisma(queryRaw, executeRaw));

    await expect(
      service.withJobLock('demo', task, { leaseMs: 60_000, heartbeatMs: 20_000, owner: 'b' }),
    ).resolves.toBe(false);

    expect(task).not.toHaveBeenCalled();
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('releases the lease when the task fails', async () => {
    const task = jest.fn().mockRejectedValue(new Error('job failed'));
    const queryRaw = jest.fn().mockResolvedValue([{ job_key: 'demo' }]);
    const executeRaw = jest.fn().mockResolvedValue(1);
    const service = new SchedulerService(mockPrisma(queryRaw, executeRaw));

    await expect(
      service.withJobLock('demo', task, { leaseMs: 60_000, heartbeatMs: 20_000, owner: 'a' }),
    ).rejects.toThrow('job failed');
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it('rejects a heartbeat that is not shorter than the lease', async () => {
    const service = new SchedulerService(
      mockPrisma(jest.fn(), jest.fn()) as unknown as PrismaService,
    );

    await expect(
      service.withJobLock('demo', async () => undefined, { leaseMs: 1000, heartbeatMs: 1000 }),
    ).rejects.toThrow(/heartbeatMs/);
  });
});

function mockPrisma(queryRaw: jest.Mock, executeRaw: jest.Mock): PrismaService {
  return { $queryRaw: queryRaw, $executeRaw: executeRaw } as unknown as PrismaService;
}
