import { Injectable, Logger } from '@nestjs/common';
import { API_VERSION, SERVICE_NAME, type HealthResponse, type HealthStatus } from '@csi/shared';
import { errorMessage } from '../../common/sanitize';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthResponse> {
    const database = await this.databaseStatus();
    return {
      status: database,
      service: SERVICE_NAME,
      version: API_VERSION,
      timestamp: new Date().toISOString(),
      checks: { database },
    };
  }

  private async databaseStatus(): Promise<HealthStatus> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'ok';
    } catch (error) {
      this.logger.warn(`Health check database: ${errorMessage(error)}`);
      return 'error';
    }
  }
}
