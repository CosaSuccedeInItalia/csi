import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { errorMessage } from './common/sanitize';
import { ImportIstatComuniService } from './ingestion/comuni/import-istat-comuni.service';
import { ImportComuniModule } from './import-comuni.module';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(ImportComuniModule);
  app.enableShutdownHooks();
  try {
    const result = await app.get(ImportIstatComuniService).importConfigured();
    if (result.status === 'locked') {
      Logger.error('Import ISTAT già in esecuzione', 'ImportComuni');
      process.exitCode = 1;
      return;
    }
    Logger.log(
      `Import ISTAT ${result.status}: ${result.rowCount} comuni, sha256 ${result.contentSha256}, riferimento ${result.referenceDate ?? 'n/d'}`,
      'ImportComuni',
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  Logger.error(errorMessage(error), 'ImportComuni');
  process.exit(1);
});
