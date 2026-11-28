import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../src/config/app-config.module';
import { IngestionModule } from '../src/ingestion/ingestion.module';
import { SchedulerService } from '../src/ingestion/scheduler/scheduler.service';
import { PrismaService } from '../src/prisma/prisma.service';

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('job_lock against PostgreSQL', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let scheduler: SchedulerService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, IngestionModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    scheduler = moduleRef.get(SchedulerService);
    await prisma.$executeRaw`DELETE FROM job_lock`;
  });

  afterAll(async () => {
    await prisma.$executeRaw`DELETE FROM job_lock`;
    await moduleRef.close();
  });

  it('lets only one of two concurrent acquisitions win', async () => {
    let releaseFirst: () => void = () => undefined;
    const hold = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = scheduler.withJobLock(
      'concurrent',
      async () => {
        await hold;
      },
      { leaseMs: 30_000, heartbeatMs: 10_000, owner: 'owner-a' },
    );
    await delay(150);
    const second = await scheduler.withJobLock('concurrent', async () => undefined, {
      leaseMs: 30_000,
      heartbeatMs: 10_000,
      owner: 'owner-b',
    });

    expect(second).toBe(false);
    releaseFirst();
    await expect(first).resolves.toBe(true);
  });

  it('takes over a lease that has already expired', async () => {
    await prisma.$executeRaw`
      INSERT INTO job_lock (job_key, owner, acquired_at, expires_at)
      VALUES ('stale', 'old-owner', NOW() - INTERVAL '2 minutes', NOW() - INTERVAL '1 second')
    `;

    await expect(
      scheduler.withJobLock('stale', async () => undefined, {
        leaseMs: 5_000,
        heartbeatMs: 1_000,
        owner: 'new-owner',
      }),
    ).resolves.toBe(true);

    const rows = await prisma.$queryRaw<Array<{ owner: string }>>`
      SELECT owner FROM job_lock WHERE job_key = 'stale'
    `;
    expect(rows).toEqual([]);
  });

  it('completes a task longer than the old 5s transaction timeout', async () => {
    const taskMs = Number(process.env.CSI_JOB_LOCK_TASK_MS ?? 6_000);
    const started = Date.now();

    await expect(
      scheduler.withJobLock(
        'long-job',
        async () => {
          await delay(taskMs);
        },
        { leaseMs: 2_000, heartbeatMs: 500, owner: 'long-owner' },
      ),
    ).resolves.toBe(true);

    expect(Date.now() - started).toBeGreaterThanOrEqual(taskMs);
    const rows = await prisma.$queryRaw<Array<{ job_key: string }>>`
        SELECT job_key FROM job_lock WHERE job_key = 'long-job'
      `;
    expect(rows).toEqual([]);
  }, 20_000);
});
