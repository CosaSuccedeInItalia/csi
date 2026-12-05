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
import type { Prisma } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';
import { APPROVED_QUIRINALE_REVISIONS } from '../../quirinale-preview-data';
import { getQuirinaleOperatingCash } from './quirinale-operating-cash';

@Injectable()
export class QuirinaleGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const token = Buffer.from(process.env.CSI_QUIRINALE_PREVIEW_TOKEN ?? '');
    const supplied = Buffer.from(
      ctx.switchToHttp().getRequest<Request>().get('X-CSI-Quirinale-Token') ?? '',
    );
    if (
      process.env.NODE_ENV !== 'development' ||
      process.env.CSI_QUIRINALE_PREVIEW !== '1' ||
      token.length < 32 ||
      token.length !== supplied.length ||
      !timingSafeEqual(token, supplied)
    )
      throw new NotFoundException();
    return true;
  }
}
@ApiTags('Bilanci - anteprima locale Quirinale')
@UseGuards(QuirinaleGuard)
@Controller('bilanci/quirinale')
export class QuirinaleBudgetController {
  constructor(private readonly prisma: PrismaService) {}
  private async latest() {
    for (const hash of [...APPROVED_QUIRINALE_REVISIONS].reverse()) {
      const snapshot = await this.prisma.quirinaleSnapshot.findUnique({
        where: { contentSha256: hash },
        select: { id: true, importedAt: true },
      });
      if (snapshot) return snapshot;
    }
    throw new NotFoundException('Anteprima Quirinale assente');
  }
  @Get('storico')
  @Header('Cache-Control', 'no-store')
  async history() {
    const snapshot = await this.latest();
    const years = await this.prisma.quirinaleYear.findMany({
      where: { snapshotId: snapshot.id },
      orderBy: { year: 'asc' },
      select: { year: true, summary: true, detail: true },
    });
    return years.map((y) => ({
      referenceYear: y.year,
      importedAt: snapshot.importedAt,
      payload: { ...(y.summary as Prisma.JsonObject), ...getQuirinaleOperatingCash(y.detail) },
    }));
  }
  @Get(':anno')
  @Header('Cache-Control', 'no-store')
  async detail(@Param('anno', ParseIntPipe) year: number) {
    const snapshot = await this.latest();
    const record = await this.prisma.quirinaleYear.findUnique({
      where: { snapshotId_year: { snapshotId: snapshot.id, year } },
    });
    if (!record) throw new NotFoundException('Esercizio non disponibile');
    return {
      referenceYear: year,
      importedAt: snapshot.importedAt,
      payload: {
        ...(record.detail as Prisma.JsonObject),
        ...getQuirinaleOperatingCash(record.detail),
      },
    };
  }
}
@Module({
  imports: [PrismaModule],
  controllers: [QuirinaleBudgetController],
  providers: [QuirinaleGuard],
})
export class QuirinaleBudgetModule {}
