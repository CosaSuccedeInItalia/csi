import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { errorMessage } from './common/sanitize';
import { ImportIstatComuniService } from './ingestion/comuni/import-istat-comuni.service';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class WorkerService implements OnModuleInit {
  private readonly logger = new Logger(WorkerService.name);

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

    let count: number;
    try {
      count = await this.prisma.territoryComune.count();
    } catch (error) {
      this.logger.error(`Impossibile leggere i comuni: ${errorMessage(error)}`);
      return;
    }
    if (count > 0) {
      this.logger.log(`Elenco comuni presente (${count}). Import automatico non necessario.`);
      return;
    }

    this.logger.log('Tabelle territoriali vuote: avvio import ISTAT');
    try {
      const result = await this.importComuni.importConfigured({ onlyIfEmpty: true });
      if (result.status === 'imported') {
        this.logger.log(`Import ISTAT completato: ${result.rowCount} comuni`);
        return;
      }
      if (result.status === 'locked') {
        this.logger.warn('Import ISTAT non avviato: un altro processo lo sta già eseguendo');
        return;
      }
      this.logger.log('Import ISTAT saltato: i comuni risultano già presenti');
    } catch (error) {
      this.logger.error(`Import ISTAT non riuscito: ${errorMessage(error)}`);
    }
  }
}
