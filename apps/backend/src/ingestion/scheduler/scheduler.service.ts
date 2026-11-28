import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorMessage } from '../../common/sanitize';
import { PrismaService } from '../../prisma/prisma.service';

const TICK_MS = 60_000;
const DEFAULT_LEASE_MS = 60_000;
const DEFAULT_HEARTBEAT_MS = 20_000;

export interface JobLockOptions {
  /** Durata del lease. Il heartbeat la rinnova finché il job è in corso. */
  leaseMs?: number;
  /** Intervallo di rinnovo. Deve essere minore di leaseMs. */
  heartbeatMs?: number;
  /** Identità di chi tiene il lock. Default: un id casuale di questo processo. */
  owner?: string;
}

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.logger.log('Scheduler attivo: nessun job di ingestion registrato');
    this.timer = setInterval(() => {
      this.logger.debug('Scheduler in attesa di job');
    }, TICK_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * Esegue `task` solo se questo processo ottiene il lease su `job_lock`.
   * Il task non sta in una transazione: il lease si rinnova con un heartbeat
   * e si cancella a fine job. Ritorna false se un altro owner lo tiene ancora.
   */
  async withJobLock(
    jobName: string,
    task: () => Promise<void>,
    options: JobLockOptions = {},
  ): Promise<boolean> {
    if (jobName.trim().length === 0) {
      throw new Error('jobName è obbligatorio');
    }
    const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
    const heartbeatMs = options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
    if (!Number.isFinite(leaseMs) || leaseMs <= 0) {
      throw new Error('leaseMs deve essere positivo');
    }
    if (!Number.isFinite(heartbeatMs) || heartbeatMs <= 0 || heartbeatMs >= leaseMs) {
      throw new Error('heartbeatMs deve essere positivo e minore di leaseMs');
    }
    const owner = options.owner ?? randomUUID();

    const acquired = await this.tryAcquire(jobName, owner, leaseMs);
    if (!acquired) {
      this.logger.warn(`Job "${jobName}" già in esecuzione, salto`);
      return false;
    }

    const heartbeat = setInterval(() => {
      void this.renew(jobName, owner, leaseMs)
        .then((stillHeld) => {
          if (!stillHeld) {
            this.logger.error(`Lock perso per il job "${jobName}"`);
          }
        })
        .catch((error: unknown) => {
          this.logger.error(`Heartbeat del job "${jobName}" fallito: ${errorMessage(error)}`);
        });
    }, heartbeatMs);

    try {
      await task();
      return true;
    } finally {
      clearInterval(heartbeat);
      try {
        await this.release(jobName, owner);
      } catch (error) {
        this.logger.error(`Rilascio lock "${jobName}" non riuscito: ${errorMessage(error)}`);
      }
    }
  }

  private async tryAcquire(jobKey: string, owner: string, leaseMs: number): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<Array<{ job_key: string }>>`
      INSERT INTO job_lock (job_key, owner, acquired_at, expires_at)
      VALUES (
        ${jobKey},
        ${owner},
        NOW(),
        NOW() + (${leaseMs} * INTERVAL '1 millisecond')
      )
      ON CONFLICT (job_key) DO UPDATE
      SET owner = EXCLUDED.owner,
          acquired_at = EXCLUDED.acquired_at,
          expires_at = EXCLUDED.expires_at
      WHERE job_lock.expires_at <= NOW()
      RETURNING job_key
    `;
    return rows.length > 0;
  }

  private async renew(jobKey: string, owner: string, leaseMs: number): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<Array<{ job_key: string }>>`
      UPDATE job_lock
      SET expires_at = NOW() + (${leaseMs} * INTERVAL '1 millisecond')
      WHERE job_key = ${jobKey}
        AND owner = ${owner}
        AND expires_at > NOW()
      RETURNING job_key
    `;
    return rows.length > 0;
  }

  private async release(jobKey: string, owner: string): Promise<void> {
    await this.prisma.$executeRaw`
      DELETE FROM job_lock
      WHERE job_key = ${jobKey}
        AND owner = ${owner}
    `;
  }
}
