import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class ListComuniQueryDto {
  @ApiPropertyOptional({
    description:
      'Denominazione italiana (senza distinzione di maiuscole e accenti), codice ISTAT a 6 cifre o prefisso del codice. Minimo 2 caratteri.',
    example: 'milano',
    minLength: 2,
    maxLength: 100,
  })
  @Transform(({ value }) => trimString(value))
  @IsOptional()
  @MinLength(2, { message: 'q deve avere almeno 2 caratteri' })
  @MaxLength(100, { message: 'q non può superare 100 caratteri' })
  q?: string;

  @ApiPropertyOptional({
    description: 'Codice ISTAT della regione, 2 cifre',
    example: '03',
  })
  @Transform(({ value }) => trimString(value))
  @IsOptional()
  @Matches(/^\d{2}$/, { message: 'regione deve essere il codice ISTAT di 2 cifre' })
  regione?: string;

  @ApiPropertyOptional({
    description:
      'Codice ISTAT dell’unità territoriale sovracomunale, 3 cifre. Per la Città metropolitana di Milano è 215.',
    example: '215',
  })
  @Transform(({ value }) => trimString(value))
  @IsOptional()
  @Matches(/^\d{3}$/, { message: 'provincia deve essere il codice ISTAT di 3 cifre' })
  provincia?: string;

  @ApiPropertyOptional({ enum: ['nome', 'provincia', 'regione', 'codiceIstat'], default: 'nome' })
  @IsOptional()
  @IsIn(['nome', 'provincia', 'regione', 'codiceIstat'])
  sort?: 'nome' | 'provincia' | 'regione' | 'codiceIstat';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1, minimum: 1, example: 1 })
  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'page deve essere un intero maggiore o uguale a 1' })
  @Min(1, { message: 'page deve essere un intero maggiore o uguale a 1' })
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100, example: 20 })
  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'pageSize deve essere un intero fra 1 e 100' })
  @Min(1, { message: 'pageSize deve essere un intero fra 1 e 100' })
  @Max(100, { message: 'pageSize deve essere un intero fra 1 e 100' })
  pageSize?: number;
}

export class ListProvinceQueryDto {
  @ApiPropertyOptional({
    description: 'Se presente, solo le province di questa regione (codice ISTAT di 2 cifre)',
    example: '03',
  })
  @Transform(({ value }) => trimString(value))
  @IsOptional()
  @Matches(/^\d{2}$/, { message: 'regione deve essere il codice ISTAT di 2 cifre' })
  regione?: string;
}
