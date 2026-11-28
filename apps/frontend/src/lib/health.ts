import 'server-only';

import { SERVICE_NAME, type HealthResponse, type HealthStatus } from '@csi/shared';

/** URL del backend in sviluppo, se BACKEND_URL non è impostata. */
export const DEV_BACKEND_URL = 'http://localhost:3001';

const HEALTH_PATH = '/api/v1/health';
const TIMEOUT_MS = 4_000;

export type UnreachableReason =
  | 'missing-config'
  | 'invalid-config'
  | 'timeout'
  | 'network'
  | 'unexpected-status'
  | 'invalid-payload';

export type BackendHealth =
  | { state: 'ok'; health: HealthResponse }
  | { state: 'error'; health: HealthResponse }
  | { state: 'unreachable'; reason: UnreachableReason };

/**
 * Legge GET /api/v1/health senza cache.
 * 200 e 503 con lo schema concordato diventano ok o error.
 * Timeout, rete e risposte non riconosciute diventano unreachable.
 */
export async function getBackendHealth(): Promise<BackendHealth> {
  const baseUrl = readBackendUrl();
  if (baseUrl === 'missing') {
    return { state: 'unreachable', reason: 'missing-config' };
  }
  if (baseUrl === 'invalid') {
    return { state: 'unreachable', reason: 'invalid-config' };
  }

  try {
    const response = await fetch(new URL(HEALTH_PATH, baseUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });

    if (response.status !== 200 && response.status !== 503) {
      return { state: 'unreachable', reason: 'unexpected-status' };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { state: 'unreachable', reason: 'invalid-payload' };
    }

    const health = parseHealthResponse(body);
    if (!health) {
      return { state: 'unreachable', reason: 'invalid-payload' };
    }

    return { state: health.status, health };
  } catch (error) {
    if (isTimeout(error)) {
      return { state: 'unreachable', reason: 'timeout' };
    }
    return { state: 'unreachable', reason: 'network' };
  }
}

export function parseHealthResponse(value: unknown): HealthResponse | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const checks = value.checks;
  if (!isRecord(checks)) {
    return undefined;
  }
  if (!isHealthStatus(value.status) || !isHealthStatus(checks.database)) {
    return undefined;
  }
  if (value.service !== SERVICE_NAME) {
    return undefined;
  }
  if (typeof value.version !== 'string' || value.version.trim() === '') {
    return undefined;
  }
  if (typeof value.timestamp !== 'string' || Number.isNaN(Date.parse(value.timestamp))) {
    return undefined;
  }

  return {
    status: value.status,
    service: SERVICE_NAME,
    version: value.version,
    timestamp: value.timestamp,
    checks: { database: checks.database },
  };
}

function readBackendUrl(): string | 'missing' | 'invalid' {
  const configured = process.env['BACKEND_URL']?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      return 'missing';
    }
    return DEV_BACKEND_URL;
  }

  return normalizeBackendUrl(configured) ?? 'invalid';
}

function normalizeBackendUrl(value: string): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return undefined;
  }
  if (url.username !== '' || url.password !== '') {
    return undefined;
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    return undefined;
  }
  if (url.search !== '' || url.hash !== '') {
    return undefined;
  }

  return url.origin;
}

function isTimeout(error: unknown): boolean {
  return (
    (error instanceof DOMException &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')) ||
    (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHealthStatus(value: unknown): value is HealthStatus {
  return value === 'ok' || value === 'error';
}
