import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { errorMessage } from './common/sanitize';
import { SenatoWorkerModule, WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  const module = process.argv[2] === 'senato' ? SenatoWorkerModule : WorkerModule;
  const app = await NestFactory.createApplicationContext(module);
  app.enableShutdownHooks();
  Logger.log('Worker avviato, in attesa di job di ingestion', 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  Logger.error(errorMessage(error), 'Bootstrap');
  process.exit(1);
});
