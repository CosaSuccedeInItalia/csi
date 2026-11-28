import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config/app-config.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ImportIstatComuniService } from './comuni/import-istat-comuni.service';
import { SchedulerService } from './scheduler/scheduler.service';

@Module({
  imports: [AppConfigModule, PrismaModule],
  providers: [SchedulerService, ImportIstatComuniService],
  exports: [SchedulerService, ImportIstatComuniService],
})
export class IngestionModule {}
