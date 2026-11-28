/** Nome del servizio esposto dal health check. Contratto concordato col frontend. */
export const SERVICE_NAME = 'backend' as const;

/** Versione del contratto API di questo bootstrap. */
export const API_VERSION = '0.1.0';

export type HealthStatus = 'ok' | 'error';

export interface HealthChecks {
  database: HealthStatus;
}

/**
 * Corpo di GET /api/v1/health.
 * 200 quando status e checks.database sono "ok".
 * 503 con lo stesso schema quando status e checks.database sono "error".
 */
export interface HealthResponse {
  status: HealthStatus;
  service: typeof SERVICE_NAME;
  version: string;
  timestamp: string;
  checks: HealthChecks;
}

export {
  ISTAT_COMUNI_PROVENANCE,
  RIPARTIZIONI,
  type Comune,
  type ComuneResponse,
  type ComuniListResponse,
  type PageMeta,
  type Provenance,
  type Provincia,
  type ProvinciaRef,
  type ProvinceResponse,
  type Regione,
  type RegioniResponse,
  type Ripartizione,
  type TerritorioRef,
} from './territory';
