import type { LogLevel } from '@nestjs/common';

export interface AppEnv {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  corsOrigin: string | string[];
  logLevel: LogLevel;
  /** Percorso locale dell'XLSX ISTAT. Se assente, l'import lo scarica. */
  istatComuniFile?: string;
}

const NODE_ENVS = ['development', 'test', 'production'] as const;
const LOG_LEVELS = ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'] as const;

export function logLevels(level: LogLevel): LogLevel[] {
  const index = LOG_LEVELS.indexOf(level);
  const start = index === -1 ? LOG_LEVELS.indexOf('log') : index;
  return [...LOG_LEVELS.slice(start)];
}

function read(config: Record<string, unknown>, key: string): string | undefined {
  const value = config[key];
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function fail(errors: string[]): never {
  throw new Error(`Configurazione non valida:\n- ${errors.join('\n- ')}`);
}

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const errors: string[] = [];

  const nodeEnvRaw = read(config, 'NODE_ENV') ?? 'development';
  if (!NODE_ENVS.includes(nodeEnvRaw as (typeof NODE_ENVS)[number])) {
    errors.push(`NODE_ENV deve essere uno di: ${NODE_ENVS.join(', ')}`);
  }

  const portRaw = read(config, 'PORT') ?? '3001';
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('PORT deve essere un intero fra 1 e 65535');
  }

  const databaseUrl = read(config, 'DATABASE_URL');
  if (!databaseUrl || !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL è obbligatoria e deve iniziare con postgresql:// o postgres://');
  }

  const logLevelRaw = read(config, 'LOG_LEVEL') ?? 'log';
  if (!LOG_LEVELS.includes(logLevelRaw as LogLevel)) {
    errors.push(`LOG_LEVEL deve essere uno di: ${LOG_LEVELS.join(', ')}`);
  }

  const corsRaw = read(config, 'CORS_ORIGIN');
  if (nodeEnvRaw === 'production' && (corsRaw === undefined || corsRaw === '*')) {
    errors.push('CORS_ORIGIN in production deve elencare origini esplicite e non può essere *');
  }

  if (errors.length > 0 || !databaseUrl) {
    fail(errors);
  }

  const corsValue = corsRaw ?? 'http://localhost:3000';
  const corsOrigin =
    corsValue === '*'
      ? '*'
      : corsValue.includes(',')
        ? corsValue
            .split(',')
            .map((origin) => origin.trim())
            .filter((origin) => origin.length > 0)
        : corsValue;

  if (Array.isArray(corsOrigin) && corsOrigin.length === 0) {
    fail(['CORS_ORIGIN non contiene origini valide']);
  }

  return {
    nodeEnv: nodeEnvRaw as AppEnv['nodeEnv'],
    port,
    databaseUrl,
    corsOrigin,
    logLevel: logLevelRaw as LogLevel,
    istatComuniFile: read(config, 'ISTAT_COMUNI_FILE'),
  };
}
