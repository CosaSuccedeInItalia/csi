import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { IngestionModule } from './ingestion/ingestion.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkerService } from './worker.service';

@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
  providers: [WorkerService],
})
export class WorkerModule {}
