import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ISTAT_COMUNI_PROVENANCE,
  type Comune,
  type ComuniListResponse,
  type ComuneResponse,
  type Provenance,
  type Provincia,
  type ProvinceResponse,
  type Regione,
  type RegioniResponse,
} from '@csi/shared';
import { normalizeName } from '../../ingestion/comuni/normalize-name';
import { PrismaService } from '../../prisma/prisma.service';
import type { ListComuniQueryDto, ListProvinceQueryDto } from './dto/territory-query.dto';

const RIPARTIZIONE_LABEL: Record<string, string> = {
  nord_ovest: 'Nord-ovest',
  nord_est: 'Nord-est',
  centro: 'Centro',
  sud: 'Sud',
  isole: 'Isole',
};

const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

const comuneInclude = { region: true, uts: true } satisfies Prisma.TerritoryComuneInclude;

type ComuneRow = Prisma.TerritoryComuneGetPayload<{ include: typeof comuneInclude }>;

@Injectable()
export class TerritoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listComuni(query: ListComuniQueryDto): Promise<ComuniListResponse> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const normalized = query.q ? normalizeName(query.q) : undefined;
    const codePrefix = normalized && /^\d{2,6}$/.test(normalized) ? normalized : undefined;
    const where: Prisma.TerritoryComuneWhereInput = {
      ...(normalized
        ? {
            OR: [
              { nameNormalized: { contains: normalized } },
              ...(codePrefix ? [{ istatCode: { startsWith: codePrefix } }] : []),
            ],
          }
        : {}),
      ...(query.regione ? { region: { istatCode: query.regione } } : {}),
      ...(query.provincia ? { uts: { istatCode: query.provincia } } : {}),
    };
    const exactMatch: Prisma.TerritoryComuneWhereInput | undefined = normalized
      ? {
          OR: [
            { nameNormalized: normalized },
            ...(codePrefix?.length === 6 ? [{ istatCode: codePrefix }] : []),
          ],
        }
      : undefined;
    const [total, rows, acquisition] = await this.prisma.$transaction(async (tx) => {
      const total = await tx.territoryComune.count({ where });
      const exactWhere = exactMatch ? { ...where, AND: [exactMatch] } : undefined;
      const exactCount = exactWhere ? await tx.territoryComune.count({ where: exactWhere }) : 0;
      const offset = (page - 1) * pageSize;
      const direction = query.direction ?? 'asc';
      const orderBy: Prisma.TerritoryComuneOrderByWithRelationInput[] = [];
      if (query.sort === 'provincia') orderBy.push({ uts: { name: direction } });
      if (query.sort === 'regione') orderBy.push({ region: { name: direction } });
      if (query.sort !== 'codiceIstat') orderBy.push({ nameIt: direction });
      orderBy.push({ istatCode: direction });
      const exact =
        exactWhere && offset < exactCount
          ? await tx.territoryComune.findMany({
              where: exactWhere,
              include: comuneInclude,
              orderBy,
              skip: offset,
              take: pageSize,
            })
          : [];
      const remaining = pageSize - exact.length;
      const otherWhere = exactMatch ? { ...where, NOT: exactMatch } : where;
      const others =
        remaining > 0
          ? await tx.territoryComune.findMany({
              where: otherWhere,
              include: comuneInclude,
              orderBy,
              skip: Math.max(0, offset - exactCount),
              take: remaining,
            })
          : [];
      const acquisition = await tx.territoryIstatAcquisition.findUnique({ where: { id: 1 } });
      return [total, [...exact, ...others], acquisition] as const;
    }, snapshot);
    return {
      data: rows.map(toComune),
      meta: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
      provenance: toProvenance(acquisition),
    };
  }

  async getComune(codiceIstat: string): Promise<ComuneResponse> {
    const [row, acquisition] = await this.prisma.$transaction(
      [
        this.prisma.territoryComune.findUnique({
          where: { istatCode: codiceIstat },
          include: comuneInclude,
        }),
        this.acquisition(),
      ],
      snapshot,
    );
    if (!row) {
      throw new NotFoundException(`Comune ${codiceIstat} non trovato`);
    }
    return { data: toComune(row), provenance: toProvenance(acquisition) };
  }

  async listRegioni(): Promise<RegioniResponse> {
    const [rows, acquisition] = await this.prisma.$transaction(
      [
        this.prisma.territoryRegion.findMany({
          orderBy: [{ istatCode: 'asc' }],
        }),
        this.acquisition(),
      ],
      snapshot,
    );
    const data: Regione[] = rows.map((row) => ({
      codice: row.istatCode,
      nome: row.name,
      ripartizione: RIPARTIZIONE_LABEL[row.ripartizione] ?? row.ripartizione,
    }));
    return { data, provenance: toProvenance(acquisition) };
  }

  async listProvince(query: ListProvinceQueryDto): Promise<ProvinceResponse> {
    const [rows, acquisition] = await this.prisma.$transaction(
      [
        this.prisma.territoryUts.findMany({
          where: query.regione ? { region: { istatCode: query.regione } } : undefined,
          include: { region: true },
          orderBy: [{ name: 'asc' }, { istatCode: 'asc' }],
        }),
        this.acquisition(),
      ],
      snapshot,
    );
    const data: Provincia[] = rows.map((row) => ({
      codice: row.istatCode,
      nome: row.name,
      sigla: row.sigla,
      regioneCodice: row.region.istatCode,
    }));
    return { data, provenance: toProvenance(acquisition) };
  }

  private acquisition() {
    return this.prisma.territoryIstatAcquisition.findUnique({ where: { id: 1 } });
  }
}

function toProvenance(row: { referenceDate: Date | null; acquiredAt: Date } | null): Provenance {
  return {
    ...ISTAT_COMUNI_PROVENANCE,
    referenceDate: row?.referenceDate ? isoDate(row.referenceDate) : null,
    lastAcquiredAt: row ? row.acquiredAt.toISOString() : null,
  };
}

function toComune(row: ComuneRow): Comune {
  return {
    codiceIstat: row.istatCode,
    nome: row.nameIt,
    nomeAltraLingua: row.nameOther,
    codiceCatastale: row.catastaleCode,
    capoluogoProvincia: row.isCapoluogo,
    regione: { codice: row.region.istatCode, nome: row.region.name },
    provincia: { codice: row.uts.istatCode, nome: row.uts.name, sigla: row.uts.sigla },
  };
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}
