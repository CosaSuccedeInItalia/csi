import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { isQuirinalePreviewEnabled, loadQuirinaleHistory } from './quirinale-data';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Quirinale runtime preview gate', () => {
  it('requires the runtime opt-in, a 32-character token, and a backend URL', () => {
    vi.stubEnv('CSI_QUIRINALE_PREVIEW', '1');
    vi.stubEnv('CSI_QUIRINALE_PREVIEW_TOKEN', 'short');
    vi.stubEnv('CSI_QUIRINALE_BACKEND_URL', 'http://127.0.0.1:3004');
    expect(isQuirinalePreviewEnabled()).toBe(false);

    vi.stubEnv('CSI_QUIRINALE_PREVIEW_TOKEN', 'x'.repeat(32));
    expect(isQuirinalePreviewEnabled()).toBe(true);

    vi.stubEnv('CSI_QUIRINALE_PREVIEW', '0');
    expect(isQuirinalePreviewEnabled()).toBe(false);
  });

  it('uses the Quirinale backend override and keeps the token in the server request header', async () => {
    vi.stubEnv('CSI_QUIRINALE_PREVIEW', '1');
    vi.stubEnv('CSI_QUIRINALE_PREVIEW_TOKEN', 't'.repeat(32));
    vi.stubEnv('BACKEND_URL', 'http://camera-backend:3001');
    vi.stubEnv('CSI_QUIRINALE_BACKEND_URL', 'http://quirinale-backend:3004');
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadQuirinaleHistory()).resolves.toBeNull();
    const [url, options] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe('http://quirinale-backend:3004/api/v1/bilanci/quirinale/storico');
    expect(new Headers(options.headers).get('X-CSI-Quirinale-Token')).toBe('t'.repeat(32));
    expect(await loadQuirinaleHistory()).toBeNull();
  });

  it('falls back to BACKEND_URL when the Quirinale override is unset', async () => {
    vi.stubEnv('CSI_QUIRINALE_PREVIEW', '1');
    vi.stubEnv('CSI_QUIRINALE_PREVIEW_TOKEN', 't'.repeat(32));
    vi.stubEnv('BACKEND_URL', 'http://shared-backend:3001');
    vi.stubEnv('CSI_QUIRINALE_BACKEND_URL', '');
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await loadQuirinaleHistory();
    expect(fetchMock.mock.calls[0]?.[0]?.toString()).toBe(
      'http://shared-backend:3001/api/v1/bilanci/quirinale/storico',
    );
  });
});
