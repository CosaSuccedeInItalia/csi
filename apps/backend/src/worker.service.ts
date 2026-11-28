import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorMessage } from './common/sanitize';
import { ImportIstatComuniService } from './ingestion/comuni/import-istat-comuni.service';
import { PrismaService } from './prisma/prisma.service';

const INITIAL_IMPORT_RETRY_MS = 60_000;

@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private retryTimer: NodeJS.Timeout | undefined;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly importComuni: ImportIstatComuniService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      throw new Error(`Worker: database non raggiungibile (${errorMessage(error)})`, {
        cause: error,
      });
    }

    await this.importIfEmpty();
  }

  onModuleDestroy(): void {
    this.stopping = true;
    clearTimeout(this.retryTimer);
  }

  private async importIfEmpty(): Promise<void> {
    try {
      const count = await this.prisma.territoryComune.count();
      if (count > 0) {
        this.logger.log(`Elenco comuni presente (${count}). Import automatico non necessario.`);
        return;
      }

      this.logger.log('Tabelle territoriali vuote: avvio import ISTAT');
      const result = await this.importComuni.importConfigured({ onlyIfEmpty: true });
      if (result.status === 'imported') {
        this.logger.log(`Import ISTAT completato: ${result.rowCount} comuni`);
        return;
      }
      if (result.status === 'skipped') {
        this.logger.log('Import ISTAT saltato: i comuni risultano già presenti');
        return;
      }
      this.logger.warn('Import ISTAT non avviato: un altro processo lo sta già eseguendo');
    } catch (error) {
      this.logger.error(`Import ISTAT non riuscito: ${errorMessage(error)}`);
    }
    if (!this.stopping) {
      this.retryTimer = setTimeout(() => void this.importIfEmpty(), INITIAL_IMPORT_RETRY_MS);
    }
  }
}
