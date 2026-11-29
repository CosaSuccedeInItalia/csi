import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type {
  ComuneResponse,
  ComuniListResponse,
  ProvinceResponse,
  RegioniResponse,
} from '@csi/shared';
import { CodiceIstatPipe } from './codice-istat.pipe';
import {
  ApiErrorDto,
  ComuneResponseDto,
  ComuniListResponseDto,
  ProvinceResponseDto,
  RegioniResponseDto,
} from './dto/territory.dto';
import { ListComuniQueryDto, ListProvinceQueryDto } from './dto/territory-query.dto';
import { TerritoryService } from './territory.service';

@ApiTags('comuni')
@Controller('comuni')
export class ComuniController {
  constructor(private readonly territory: TerritoryService) {}

  @Get()
  @ApiOperation({
    summary: 'Elenco dei comuni italiani',
    description:
      'Ricerca per denominazione italiana, filtri per regione e unità territoriale sovracomunale, paginazione e ordinamento. Una corrispondenza esatta precede gli altri risultati anche con ordinamento esplicito. I dati arrivano dall’import ISTAT, non da una chiamata esterna a ogni richiesta.',
  })
  @ApiQuery({ name: 'q', required: false, example: 'milano', description: 'Almeno 2 caratteri' })
  @ApiQuery({ name: 'regione', required: false, example: '03' })
  @ApiQuery({ name: 'provincia', required: false, example: '215' })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ['nome', 'provincia', 'regione', 'codiceIstat'],
    default: 'nome',
  })
  @ApiQuery({ name: 'direction', required: false, enum: ['asc', 'desc'], default: 'asc' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 20 })
  @ApiOkResponse({ type: ComuniListResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto })
  list(@Query() query: ListComuniQueryDto): Promise<ComuniListResponse> {
    return this.territory.listComuni(query);
  }

  @Get(':codiceIstat')
  @ApiOperation({ summary: 'Scheda di un comune' })
  @ApiParam({ name: 'codiceIstat', example: '015146', description: 'Codice ISTAT di 6 cifre' })
  @ApiOkResponse({ type: ComuneResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto })
  @ApiNotFoundResponse({ type: ApiErrorDto })
  get(@Param('codiceIstat', CodiceIstatPipe) codiceIstat: string): Promise<ComuneResponse> {
    return this.territory.getComune(codiceIstat);
  }
}

@ApiTags('regioni')
@Controller('regioni')
export class RegioniController {
  constructor(private readonly territory: TerritoryService) {}

  @Get()
  @ApiOperation({ summary: 'Regioni, in ordine di codice ISTAT' })
  @ApiOkResponse({ type: RegioniResponseDto })
  list(): Promise<RegioniResponse> {
    return this.territory.listRegioni();
  }
}

@ApiTags('province')
@Controller('province')
export class ProvinceController {
  constructor(private readonly territory: TerritoryService) {}

  @Get()
  @ApiOperation({
    summary: 'Unità territoriali sovracomunali',
    description:
      'Province, città metropolitane, liberi consorzi ed ex province. Il codice è quello statistico ISTAT a 3 cifre.',
  })
  @ApiQuery({ name: 'regione', required: false, example: '03' })
  @ApiOkResponse({ type: ProvinceResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto })
  list(@Query() query: ListProvinceQueryDto): Promise<ProvinceResponse> {
    return this.territory.listProvince(query);
  }
}
