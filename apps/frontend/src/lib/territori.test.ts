import type { Comune, Provenance } from '@csi/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComuniQuery } from './comuni-query';
import { getComune, listComuni, listProvince, listRegioni } from './territori';

vi.mock('server-only', () => ({}));

const provenance: Provenance = {
  source: 'ISTAT',
  dataset: 'Elenco dei comuni italiani',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.it',
  attribution: 'Fonte: ISTAT – Elenco dei comuni italiani',
  sourceUrl: 'https://www.istat.it/classificazione/elenco-dei-comuni-italiani/',
  referenceDate: '2026-01-01',
  lastAcquiredAt: '2026-11-28T20:00:00.000Z',
};

function comune(overrides: Partial<Comune> = {}): Comune {
  return {
    codiceIstat: '058091',
    nome: 'Roma',
    nomeAltraLingua: null,
    codiceCatastale: 'H501',
    capoluogoProvincia: true,
    regione: { codice: '12', nome: 'Lazio' },
    provincia: { codice: '058', nome: 'Roma', sigla: 'RM' },
    ...overrides,
  };
}

const query: ComuniQuery = {
  q: 'ro',
  regione: '12',
  provincia: '058',
  page: 2,
  pageSize: 20,
  sort: 'nome',
  direction: 'asc',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('listComuni', () => {
  it('chiede la pagina e legge risultati, meta e fonte', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    const fetchMock = vi.fn().mockResolvedValue(
      json({
        data: [comune()],
        meta: { page: 2, pageSize: 20, total: 1, totalPages: 1 },
        provenance,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(listComuni(query)).resolves.toEqual({
      ok: true,
      data: {
        items: [comune()],
        meta: { page: 2, pageSize: 20, total: 1, totalPages: 1 },
        provenance,
      },
      provenance,
    });

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.href).toBe(
      'http://backend.test/api/v1/comuni?q=ro&regione=12&provincia=058&page=2&pageSize=20',
    );
    expect(init.cache).toBe('no-store');
  });

  it('non invia una ricerca di una sola lettera', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        json({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 }, provenance }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await listComuni({ ...query, q: 'r', regione: '', provincia: '', page: 1 });
    const [url] = fetchMock.mock.calls[0] as [URL];
    expect(url.searchParams.has('q')).toBe(false);
  });

  it('invia l’ordinamento richiesto all’API', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        json({
          data: [comune()],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          provenance,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await listComuni({ ...query, sort: 'provincia', direction: 'desc', page: 1 });
    const [url] = fetchMock.mock.calls[0] as [URL];
    expect(url.searchParams.get('sort')).toBe('provincia');
    expect(url.searchParams.get('direction')).toBe('desc');
  });

  it('segnala un errore di rete', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(listComuni(query)).resolves.toEqual({
      ok: false,
      kind: 'error',
      reason: 'network',
    });
  });
});

describe('liste di supporto e dettaglio', () => {
  it('legge regioni e province', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json({
          data: [{ codice: '12', nome: 'Lazio', ripartizione: 'Centro' }],
          provenance,
        }),
      )
      .mockResolvedValueOnce(
        json({
          data: [{ codice: '058', nome: 'Roma', sigla: 'RM', regioneCodice: '12' }],
          provenance,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(listRegioni()).resolves.toMatchObject({
      ok: true,
      data: [{ codice: '12', nome: 'Lazio', ripartizione: 'Centro' }],
    });
    await expect(listProvince('12')).resolves.toMatchObject({
      ok: true,
      data: [{ codice: '058', nome: 'Roma', sigla: 'RM', regioneCodice: '12' }],
    });
  });

  it('tratta il 404 del dettaglio come comune assente', async () => {
    vi.stubEnv('BACKEND_URL', 'http://backend.test');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          json({ statusCode: 404, error: 'Not Found', message: 'Comune non trovato' }, 404),
        ),
    );

    await expect(getComune('015146')).resolves.toEqual({ ok: false, kind: 'not-found' });
    await expect(getComune('nope')).resolves.toEqual({ ok: false, kind: 'not-found' });
  });
});
