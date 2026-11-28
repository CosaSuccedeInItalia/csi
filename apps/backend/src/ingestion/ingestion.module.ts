import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SchedulerService } from './scheduler/scheduler.service';

@Module({
  imports: [PrismaModule],
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class IngestionModule {}
