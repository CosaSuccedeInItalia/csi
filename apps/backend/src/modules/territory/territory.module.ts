import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ComuniController, ProvinceController, RegioniController } from './territory.controller';
import { TerritoryService } from './territory.service';

@Module({
  imports: [PrismaModule],
  controllers: [ComuniController, RegioniController, ProvinceController],
  providers: [TerritoryService],
})
export class TerritoryModule {}
