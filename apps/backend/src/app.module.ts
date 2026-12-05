import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CameraBudgetModule } from './modules/budget/camera-budget.module';
import { SenatoBudgetModule } from './modules/budget/senato-budget.module';
import { QuirinaleBudgetModule } from './modules/budget/quirinale-budget.module';
import { HealthModule } from './modules/health/health.module';
import { TerritoryModule } from './modules/territory/territory.module';

@Module({
  imports: [
    AppConfigModule,
    HealthModule,
    TerritoryModule,
    CameraBudgetModule,
    SenatoBudgetModule,
    QuirinaleBudgetModule,
  ],
})
export class AppModule {}
