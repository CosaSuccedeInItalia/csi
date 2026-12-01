import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { HealthModule } from './modules/health/health.module';
import { TerritoryModule } from './modules/territory/territory.module';

@Module({
  imports: [AppConfigModule, HealthModule, TerritoryModule],
})
export class AppModule {}
