import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Namespace stabile per gli advisory lock dei job CSI. */
const LOCK_NAMESPACE = 7102;
const TICK_MS = 60_000;

/**
 * Chiave intera stabile per pg_try_advisory_xact_lock.
 * Stesso job name -> stessa chiave, anche tra processi.
 */
export function advisoryLockKey(jobName: string): number {
  let hash = 0;
  for (const char of jobName) {
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  }
  return hash === 0 ? 1 : hash;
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
   * Esegue `task` solo se nessun altro lavoro con lo stesso nome tiene il lock.
   * Il callback resta dentro una transazione: va usato per la sezione critica,
   * non per un import lungo.
   * Ritorna false se il lock è già preso.
   */
  async withJobLock(jobName: string, task: () => Promise<void>): Promise<boolean> {
    const key = advisoryLockKey(jobName);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ acquired: boolean }>>`
        SELECT pg_try_advisory_xact_lock(
          CAST(${LOCK_NAMESPACE} AS INTEGER),
          CAST(${key} AS INTEGER)
        ) AS acquired
      `;
      if (rows[0]?.acquired !== true) {
        this.logger.warn(`Job "${jobName}" già in esecuzione, salto`);
        return false;
      }
      await task();
      return true;
    });
  }
}
