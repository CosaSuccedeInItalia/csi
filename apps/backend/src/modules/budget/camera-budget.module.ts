import { Controller, Get, Header, Module, NotFoundException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Bilanci')
@Controller('bilanci/camera')
class CameraBudgetController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('personale')
  @Header('Cache-Control', 'no-store')
  staff() {
    return this.prisma.cameraStaffObservation.findMany({
      orderBy: [{ referenceDate: 'desc' }, { scope: 'desc' }],
      select: { referenceDate: true, count: true, scope: true, sourceUrl: true },
    });
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async latest() {
    const snapshot = await this.prisma.cameraBudgetSnapshot.findFirst({
      orderBy: { collectedAt: 'desc' },
      select: { collectedAt: true, history: true, comparison: true },
    });
    if (!snapshot) throw new NotFoundException('Nessuna raccolta della Camera importata');
    return snapshot;
  }
}

@Module({ imports: [PrismaModule], controllers: [CameraBudgetController] })
export class CameraBudgetModule {}
