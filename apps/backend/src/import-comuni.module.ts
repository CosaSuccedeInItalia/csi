import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { IngestionModule } from './ingestion/ingestion.module';
import { PrismaModule } from './prisma/prisma.module';

/** Contesto del comando `import:comuni`. Non avvia il ciclo del worker. */
@Module({
  imports: [AppConfigModule, PrismaModule, IngestionModule],
})
export class ImportComuniModule {}
