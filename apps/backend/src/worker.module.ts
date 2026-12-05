import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CameraCollectionService } from './modules/budget/camera-collection.service';
import { CameraStaffCollectionService } from './modules/budget/camera-staff-collection.service';
import { SenatoCollectionService } from './modules/budget/senato-collection.service';
import { QuirinaleCatalogService } from './modules/budget/quirinale-catalog.service';
import { IngestionModule } from './ingestion/ingestion.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkerService } from './worker.service';

@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
  providers: [
    WorkerService,
    CameraCollectionService,
    CameraStaffCollectionService,
    SenatoCollectionService,
    QuirinaleCatalogService,
  ],
})
export class WorkerModule {}

@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
  providers: [SenatoCollectionService],
})
export class SenatoWorkerModule {}

@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
  providers: [QuirinaleCatalogService],
})
export class QuirinaleWorkerModule {}
