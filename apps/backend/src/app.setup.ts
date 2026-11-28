import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_VERSION } from '@csi/shared';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppConfigService } from './config/app-config.service';

export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);
  const http = app.getHttpAdapter().getInstance() as { disable: (name: string) => void };
  http.disable('x-powered-by');

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: config.corsOrigin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('CosaSuccedeInItalia API')
      .setDescription('Contratto REST del backend. Prefisso /api/v1.')
      .setVersion(API_VERSION)
      .build(),
  );
  SwaggerModule.setup('api/docs', app, document);
}
