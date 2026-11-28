import { ApiProperty } from '@nestjs/swagger';
import {
  ISTAT_COMUNI_PROVENANCE,
  type Comune,
  type PageMeta,
  type Provenance,
  type Provincia,
  type Regione,
} from '@csi/shared';

export class TerritorioRefDto {
  @ApiProperty({ example: '03', description: 'Codice ISTAT, con gli zeri iniziali' })
  codice!: string;

  @ApiProperty({ example: 'Lombardia' })
  nome!: string;
}

export class ProvinciaRefDto {
  @ApiProperty({
    example: '215',
    description:
      'Codice ISTAT dell’unità territoriale sovracomunale (3 cifre). Per Milano è 215, non il prefisso storico 015 del codice comune 015146.',
  })
  codice!: string;

  @ApiProperty({ example: 'Milano' })
  nome!: string;

  @ApiProperty({ example: 'MI' })
  sigla!: string;
}

export class ComuneDto implements Comune {
  @ApiProperty({ example: '015146' })
  codiceIstat!: string;

  @ApiProperty({ example: 'Milano' })
  nome!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  nomeAltraLingua!: string | null;

  @ApiProperty({ example: 'F205' })
  codiceCatastale!: string;

  @ApiProperty({ example: true })
  capoluogoProvincia!: boolean;

  @ApiProperty({ type: TerritorioRefDto })
  regione!: TerritorioRefDto;

  @ApiProperty({ type: ProvinciaRefDto })
  provincia!: ProvinciaRefDto;
}

export class PageMetaDto implements PageMeta {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 7894 })
  total!: number;

  @ApiProperty({ example: 395 })
  totalPages!: number;
}

export class ProvenanceDto implements Provenance {
  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.source })
  source!: Provenance['source'];

  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.dataset })
  dataset!: Provenance['dataset'];

  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.license })
  license!: Provenance['license'];

  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.licenseUrl })
  licenseUrl!: string;

  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.attribution })
  attribution!: string;

  @ApiProperty({ example: ISTAT_COMUNI_PROVENANCE.sourceUrl })
  sourceUrl!: string;

  @ApiProperty({ type: String, nullable: true, example: '2026-02-21' })
  referenceDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-11-28T21:00:00.000Z' })
  lastAcquiredAt!: string | null;
}

export class ComuniListResponseDto {
  @ApiProperty({ type: [ComuneDto] })
  data!: ComuneDto[];

  @ApiProperty({ type: PageMetaDto })
  meta!: PageMetaDto;

  @ApiProperty({ type: ProvenanceDto })
  provenance!: ProvenanceDto;
}

export class ComuneResponseDto {
  @ApiProperty({ type: ComuneDto })
  data!: ComuneDto;

  @ApiProperty({ type: ProvenanceDto })
  provenance!: ProvenanceDto;
}

export class RegioneDto implements Regione {
  @ApiProperty({ example: '03' })
  codice!: string;

  @ApiProperty({ example: 'Lombardia' })
  nome!: string;

  @ApiProperty({
    example: 'Nord-ovest',
    enum: ['Nord-ovest', 'Nord-est', 'Centro', 'Sud', 'Isole'],
  })
  ripartizione!: string;
}

export class RegioniResponseDto {
  @ApiProperty({ type: [RegioneDto] })
  data!: RegioneDto[];

  @ApiProperty({ type: ProvenanceDto })
  provenance!: ProvenanceDto;
}

export class ProvinciaDto implements Provincia {
  @ApiProperty({ example: '215' })
  codice!: string;

  @ApiProperty({ example: 'Milano' })
  nome!: string;

  @ApiProperty({ example: 'MI' })
  sigla!: string;

  @ApiProperty({ example: '03' })
  regioneCodice!: string;
}

export class ProvinceResponseDto {
  @ApiProperty({ type: [ProvinciaDto] })
  data!: ProvinciaDto[];

  @ApiProperty({ type: ProvenanceDto })
  provenance!: ProvenanceDto;
}

export class ApiErrorDto {
  @ApiProperty({ example: 404 })
  statusCode!: number;

  @ApiProperty({ example: 'Not Found' })
  error!: string;

  @ApiProperty({ example: 'Comune 000000 non trovato' })
  message!: string;

  @ApiProperty({ example: '2026-11-28T21:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ example: '/api/v1/comuni/000000' })
  path!: string;
}
