import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { HealthResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Stato del servizio e del database',
    description:
      '200 con status e checks.database "ok" se PostgreSQL risponde. 503 con lo stesso schema e valore "error" se il database non è raggiungibile.',
  })
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Database non raggiungibile',
    type: HealthResponseDto,
  })
  async getHealth(@Res({ passthrough: true }) response: Response): Promise<HealthResponseDto> {
    const body = await this.health.check();
    response.status(body.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return body;
  }
}
