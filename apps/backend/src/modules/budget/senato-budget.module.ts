import {
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Header,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';
import {
  COMPOSITE_SHA256,
  COMPOSITE_V2_SHA256,
  COMPOSITE_V3_SHA256,
} from '../../import-senato-preview';

@Injectable()
export class SenatoPreviewGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const expected = process.env.CSI_SENATO_PREVIEW_TOKEN ?? '';
    const supplied = request.get('X-CSI-Senato-Token') ?? '';
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (
      process.env.NODE_ENV !== 'development' ||
      process.env.CSI_SENATO_PREVIEW !== '1' ||
      expectedBytes.length < 32 ||
      expectedBytes.length !== suppliedBytes.length ||
      !timingSafeEqual(expectedBytes, suppliedBytes)
    ) {
      throw new NotFoundException();
    }
    return true;
  }
}

@ApiTags('Bilanci - anteprima locale Senato')
@UseGuards(SenatoPreviewGuard)
@Controller('bilanci/senato')
export class SenatoBudgetController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('storico')
  @Header('Cache-Control', 'no-store')
  history() {
    return this.prisma.senatoBudgetSnapshot.findMany({
      orderBy: [{ referenceYear: 'desc' }, { importedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, referenceYear: true, contentSha256: true, importedAt: true },
    });
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  latest() {
    return this.findSnapshot();
  }

  @Get(':anno')
  @Header('Cache-Control', 'no-store')
  year(@Param('anno', ParseIntPipe) year: number) {
    return this.findSnapshot(year);
  }

  private async findSnapshot(year?: number) {
    const snapshot = await this.prisma.senatoBudgetSnapshot.findFirst({
      where: year === undefined ? undefined : { referenceYear: year },
      orderBy: [{ referenceYear: 'desc' }, { importedAt: 'desc' }, { id: 'desc' }],
    });
    if (!snapshot) throw new NotFoundException('Nessuna raccolta del Senato importata');
    if (snapshot.referenceYear === 2024) {
      for (const hash of [COMPOSITE_V3_SHA256, COMPOSITE_V2_SHA256, COMPOSITE_SHA256]) {
        const composite = await this.prisma.senatoBudgetSnapshot.findUnique({
          where: { contentSha256: hash },
        });
        if (composite && composite.referenceYear === 2024) return composite;
      }
    }
    return snapshot;
  }
}

@Module({
  imports: [PrismaModule],
  controllers: [SenatoBudgetController],
  providers: [SenatoPreviewGuard],
})
export class SenatoBudgetModule {}
