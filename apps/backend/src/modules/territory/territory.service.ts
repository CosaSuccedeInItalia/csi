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

const comuneInclude = { region: true, uts: true } satisfies Prisma.TerritoryComuneInclude;

type ComuneRow = Prisma.TerritoryComuneGetPayload<{ include: typeof comuneInclude }>;

@Injectable()
export class TerritoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listComuni(query: ListComuniQueryDto): Promise<ComuniListResponse> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = this.comuneWhere(query);
    const [total, rows, provenance] = await Promise.all([
      this.prisma.territoryComune.count({ where }),
      this.prisma.territoryComune.findMany({
        where,
        include: comuneInclude,
        orderBy: [{ nameIt: 'asc' }, { istatCode: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.provenance(),
    ]);
    return {
      data: rows.map(toComune),
      meta: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
      provenance,
    };
  }

  async getComune(codiceIstat: string): Promise<ComuneResponse> {
    const row = await this.prisma.territoryComune.findUnique({
      where: { istatCode: codiceIstat },
      include: comuneInclude,
    });
    if (!row) {
      throw new NotFoundException(`Comune ${codiceIstat} non trovato`);
    }
    return { data: toComune(row), provenance: await this.provenance() };
  }

  async listRegioni(): Promise<RegioniResponse> {
    const [rows, provenance] = await Promise.all([
      this.prisma.territoryRegion.findMany({
        orderBy: [{ istatCode: 'asc' }],
      }),
      this.provenance(),
    ]);
    const data: Regione[] = rows.map((row) => ({
      codice: row.istatCode,
      nome: row.name,
      ripartizione: RIPARTIZIONE_LABEL[row.ripartizione] ?? row.ripartizione,
    }));
    return { data, provenance };
  }

  async listProvince(query: ListProvinceQueryDto): Promise<ProvinceResponse> {
    const [rows, provenance] = await Promise.all([
      this.prisma.territoryUts.findMany({
        where: query.regione ? { region: { istatCode: query.regione } } : undefined,
        include: { region: true },
        orderBy: [{ name: 'asc' }, { istatCode: 'asc' }],
      }),
      this.provenance(),
    ]);
    const data: Provincia[] = rows.map((row) => ({
      codice: row.istatCode,
      nome: row.name,
      sigla: row.sigla,
      regioneCodice: row.region.istatCode,
    }));
    return { data, provenance };
  }

  private comuneWhere(query: ListComuniQueryDto): Prisma.TerritoryComuneWhereInput {
    return {
      ...(query.q ? { nameNormalized: { contains: normalizeName(query.q) } } : {}),
      ...(query.regione ? { region: { istatCode: query.regione } } : {}),
      ...(query.provincia ? { uts: { istatCode: query.provincia } } : {}),
    };
  }

  private async provenance(): Promise<Provenance> {
    const row = await this.prisma.territoryIstatAcquisition.findUnique({ where: { id: 1 } });
    return {
      ...ISTAT_COMUNI_PROVENANCE,
      referenceDate: row?.referenceDate ? isoDate(row.referenceDate) : null,
      lastAcquiredAt: row ? row.acquiredAt.toISOString() : null,
    };
  }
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
