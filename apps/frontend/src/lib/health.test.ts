import { SERVICE_NAME, type HealthResponse } from '@csi/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEV_BACKEND_URL, getBackendHealth, parseHealthResponse } from './health';

vi.mock('server-only', () => ({}));

function healthBody(overrides: Partial<HealthResponse> = {}): HealthResponse {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: '0.1.0',
    timestamp: '2026-11-28T20:00:00.000Z',
    checks: { database: 'ok' },
    ...overrides,
  };
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('parseHealthResponse', () => {
  it('accetta il contratto ok', () => {
    expect(parseHealthResponse(healthBody())).toEqual(healthBody());
  });

  it('rifiuta un corpo che non rispetta lo schema', () => {
    expect(parseHealthResponse({ status: 'ok', service: 'altro' })).toBeUndefined();
    expect(parseHealthResponse(null)).toBeUndefined();
    expect(parseHealthResponse({ ...healthBody(), timestamp: 'non-una-data' })).toBeUndefined();
  });
});

describe('getBackendHealth', () => {
  it('segnala ok quando il backend risponde 200', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(healthBody(), 200)));

    await expect(getBackendHealth()).resolves.toEqual({ state: 'ok', health: healthBody() });
  });

  it('segnala error quando il backend risponde 503 con lo schema di errore', async () => {
    const body = healthBody({ status: 'error', checks: { database: 'error' } });
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body, 503)));

    await expect(getBackendHealth()).resolves.toEqual({ state: 'error', health: body });
  });

  it('in sviluppo usa localhost se BACKEND_URL manca', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('BACKEND_URL', '');
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(healthBody(), 200));
    vi.stubGlobal('fetch', fetchMock);

    await getBackendHealth();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.href).toBe(`${DEV_BACKEND_URL}/api/v1/health`);
    expect(init.cache).toBe('no-store');
  });

  it('in produzione, senza BACKEND_URL, non chiama la rete', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BACKEND_URL', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getBackendHealth()).resolves.toEqual({
      state: 'unreachable',
      reason: 'missing-config',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tratta un indirizzo non valido come irraggiungibile', async () => {
    vi.stubEnv('BACKEND_URL', 'ftp://backend.test/api');

    await expect(getBackendHealth()).resolves.toEqual({
      state: 'unreachable',
      reason: 'invalid-config',
    });
  });

  it('tratta timeout, rete, stato inatteso e corpo illeggibile come irraggiungibile', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('scaduto', 'TimeoutError')));
    await expect(getBackendHealth()).resolves.toMatchObject({ reason: 'timeout' });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(getBackendHealth()).resolves.toMatchObject({ reason: 'network' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 500 })));
    await expect(getBackendHealth()).resolves.toMatchObject({ reason: 'unexpected-status' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('non-json', { status: 200 })));
    await expect(getBackendHealth()).resolves.toMatchObject({ reason: 'invalid-payload' });
  });
});
