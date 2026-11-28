import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { errorMessage } from './common/sanitize';
import { WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  Logger.log('Worker avviato, in attesa di job di ingestion', 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  Logger.error(errorMessage(error), 'Bootstrap');
  process.exit(1);
});
