import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CameraCollectionService } from './modules/budget/camera-collection.service';
import { CameraStaffCollectionService } from './modules/budget/camera-staff-collection.service';
import { IngestionModule } from './ingestion/ingestion.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkerService } from './worker.service';

@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
  providers: [WorkerService, CameraCollectionService, CameraStaffCollectionService],
})
export class WorkerModule {}
