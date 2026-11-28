import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LogLevel } from '@nestjs/common';
import type { AppEnv } from './env.validation';
import { logLevels } from './env.validation';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  get nodeEnv(): AppEnv['nodeEnv'] {
    return this.config.getOrThrow('nodeEnv');
  }

  get port(): number {
    return this.config.getOrThrow('port');
  }

  get databaseUrl(): string {
    return this.config.getOrThrow('databaseUrl');
  }

  get corsOrigin(): AppEnv['corsOrigin'] {
    return this.config.getOrThrow('corsOrigin');
  }

  get logLevel(): LogLevel {
    return this.config.getOrThrow('logLevel');
  }

  get nestLogLevels(): LogLevel[] {
    return logLevels(this.logLevel);
  }

  get istatComuniFile(): string | undefined {
    return this.config.get('istatComuniFile');
  }
}
