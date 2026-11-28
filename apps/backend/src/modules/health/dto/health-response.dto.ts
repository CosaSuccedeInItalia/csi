import { ApiProperty } from '@nestjs/swagger';
import { API_VERSION, SERVICE_NAME, type HealthResponse } from '@csi/shared';

export class HealthChecksDto {
  @ApiProperty({ enum: ['ok', 'error'], example: 'ok' })
  database!: 'ok' | 'error';
}

export class HealthResponseDto implements HealthResponse {
  @ApiProperty({ enum: ['ok', 'error'], example: 'ok' })
  status!: 'ok' | 'error';

  @ApiProperty({ example: SERVICE_NAME })
  service!: typeof SERVICE_NAME;

  @ApiProperty({ example: API_VERSION })
  version!: string;

  @ApiProperty({ example: '2026-11-28T20:00:00.000Z', format: 'date-time' })
  timestamp!: string;

  @ApiProperty({ type: HealthChecksDto })
  checks!: HealthChecksDto;
}
