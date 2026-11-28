import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { errorMessage } from './common/sanitize';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class WorkerService implements OnModuleInit {
  private readonly logger = new Logger(WorkerService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      throw new Error(`Worker: database non raggiungibile (${errorMessage(error)})`, {
        cause: error,
      });
    }
    this.logger.log('Connessione al database verificata. Nessun job di ingestion registrato.');
  }
}
