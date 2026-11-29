import 'server-only';

import type { Comune, Provincia, Provenance, Regione } from '@csi/shared';
import { cache } from 'react';

import { apiComuniQuery, type ComuniQuery } from '@/lib/comuni-query';
import { DEV_BACKEND_URL } from '@/lib/health';

const TIMEOUT_MS = 8_000;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ComuniPage {
  items: Comune[];
  meta: PageMeta;
  provenance: Provenance;
}

export type ApiFailure =
  | { ok: false; kind: 'not-found' }
  | {
      ok: false;
      kind: 'error';
      reason:
        | 'missing-config'
        | 'invalid-config'
        | 'timeout'
        | 'network'
        | 'unexpected-status'
        | 'invalid-payload';
    };

export type ApiSuccess<T> = { ok: true; data: T; provenance: Provenance };

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export async function listComuni(query: ComuniQuery): Promise<ApiResult<ComuniPage>> {
  const sent = apiComuniQuery(query);
  const params = new URLSearchParams();
  if (sent.q) {
    params.set('q', sent.q);
  }
  if (sent.regione) {
    params.set('regione', sent.regione);
  }
  if (sent.provincia) {
    params.set('provincia', sent.provincia);
  }
  params.set('page', String(sent.page));
  params.set('pageSize', String(sent.pageSize));
  if (sent.sort !== 'nome') params.set('sort', sent.sort);
  if (sent.direction !== 'asc') params.set('direction', sent.direction);

  const result = await getJson(`/api/v1/comuni?${params.toString()}`);
  if (!result.ok) {
    return result;
  }
  const page = parseComuniPage(result.body);
  if (!page) {
    return { ok: false, kind: 'error', reason: 'invalid-payload' };
  }
  return { ok: true, data: page, provenance: page.provenance };
}

export async function listRegioni(): Promise<ApiResult<Regione[]>> {
  const result = await getJson('/api/v1/regioni');
  if (!result.ok) {
    return result;
  }
  const parsed = parseNamedList(result.body, parseRegione);
  if (!parsed) {
    return { ok: false, kind: 'error', reason: 'invalid-payload' };
  }
  return parsed;
}

export async function listProvince(regione?: string): Promise<ApiResult<Provincia[]>> {
  const params = regione ? `?${new URLSearchParams({ regione })}` : '';
  const result = await getJson(`/api/v1/province${params}`);
  if (!result.ok) {
    return result;
  }
  const parsed = parseNamedList(result.body, parseProvincia);
  if (!parsed) {
    return { ok: false, kind: 'error', reason: 'invalid-payload' };
  }
  return parsed;
}

export const getComune = cache(async (codiceIstat: string): Promise<ApiResult<Comune>> => {
  if (!/^\d{6}$/.test(codiceIstat)) {
    return { ok: false, kind: 'not-found' };
  }
  const result = await getJson(`/api/v1/comuni/${codiceIstat}`);
  if (!result.ok) {
    return result;
  }
  if (!isRecord(result.body) || !isRecord(result.body.data)) {
    return { ok: false, kind: 'error', reason: 'invalid-payload' };
  }
  const comune = parseComune(result.body.data);
  const provenance = parseProvenance(result.body.provenance);
  if (!comune || !provenance) {
    return { ok: false, kind: 'error', reason: 'invalid-payload' };
  }
  return { ok: true, data: comune, provenance };
});

async function getJson(path: string): Promise<{ ok: true; body: unknown } | ApiFailure> {
  const baseUrl = readBackendUrl();
  if (baseUrl === 'missing') {
    return { ok: false, kind: 'error', reason: 'missing-config' };
  }
  if (baseUrl === 'invalid') {
    return { ok: false, kind: 'error', reason: 'invalid-config' };
  }

  try {
    const response = await fetch(new URL(path, baseUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (response.status === 404) {
      return { ok: false, kind: 'not-found' };
    }
    if (!response.ok) {
      return { ok: false, kind: 'error', reason: 'unexpected-status' };
    }
    try {
      return { ok: true, body: await response.json() };
    } catch {
      return { ok: false, kind: 'error', reason: 'invalid-payload' };
    }
  } catch (error) {
    if (isTimeout(error)) {
      return { ok: false, kind: 'error', reason: 'timeout' };
    }
    return { ok: false, kind: 'error', reason: 'network' };
  }
}

function parseComuniPage(value: unknown): ComuniPage | undefined {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.meta)) {
    return undefined;
  }
  const provenance = parseProvenance(value.provenance);
  const meta = parseMeta(value.meta);
  if (!provenance || !meta) {
    return undefined;
  }
  const items: Comune[] = [];
  for (const item of value.data) {
    const comune = parseComune(item);
    if (!comune) {
      return undefined;
    }
    items.push(comune);
  }
  return { items, meta, provenance };
}

function parseNamedList<T>(
  value: unknown,
  parseItem: (item: unknown) => T | undefined,
): ApiSuccess<T[]> | undefined {
  if (!isRecord(value) || !Array.isArray(value.data)) {
    return undefined;
  }
  const provenance = parseProvenance(value.provenance);
  if (!provenance) {
    return undefined;
  }
  const data: T[] = [];
  for (const item of value.data) {
    const parsed = parseItem(item);
    if (!parsed) {
      return undefined;
    }
    data.push(parsed);
  }
  return { ok: true, data, provenance };
}

function parseMeta(value: Record<string, unknown>): PageMeta | undefined {
  if (
    !isNonNegativeInt(value.page) ||
    !isNonNegativeInt(value.pageSize) ||
    !isNonNegativeInt(value.total) ||
    !isNonNegativeInt(value.totalPages)
  ) {
    return undefined;
  }
  return {
    page: value.page,
    pageSize: value.pageSize,
    total: value.total,
    totalPages: value.totalPages,
  };
}

function parseComune(value: unknown): Comune | undefined {
  if (!isRecord(value) || !isRecord(value.regione) || !isRecord(value.provincia)) {
    return undefined;
  }
  if (
    typeof value.codiceIstat !== 'string' ||
    typeof value.nome !== 'string' ||
    value.nome.trim() === '' ||
    (value.nomeAltraLingua !== null && typeof value.nomeAltraLingua !== 'string') ||
    typeof value.codiceCatastale !== 'string' ||
    typeof value.capoluogoProvincia !== 'boolean' ||
    typeof value.regione.codice !== 'string' ||
    typeof value.regione.nome !== 'string' ||
    typeof value.provincia.codice !== 'string' ||
    typeof value.provincia.nome !== 'string' ||
    typeof value.provincia.sigla !== 'string'
  ) {
    return undefined;
  }
  return {
    codiceIstat: value.codiceIstat,
    nome: value.nome,
    nomeAltraLingua: value.nomeAltraLingua,
    codiceCatastale: value.codiceCatastale,
    capoluogoProvincia: value.capoluogoProvincia,
    regione: { codice: value.regione.codice, nome: value.regione.nome },
    provincia: {
      codice: value.provincia.codice,
      nome: value.provincia.nome,
      sigla: value.provincia.sigla,
    },
  };
}

function parseRegione(value: unknown): Regione | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (
    typeof value.codice !== 'string' ||
    typeof value.nome !== 'string' ||
    typeof value.ripartizione !== 'string'
  ) {
    return undefined;
  }
  return { codice: value.codice, nome: value.nome, ripartizione: value.ripartizione };
}

function parseProvincia(value: unknown): Provincia | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (
    typeof value.codice !== 'string' ||
    typeof value.nome !== 'string' ||
    typeof value.sigla !== 'string' ||
    typeof value.regioneCodice !== 'string'
  ) {
    return undefined;
  }
  return {
    codice: value.codice,
    nome: value.nome,
    sigla: value.sigla,
    regioneCodice: value.regioneCodice,
  };
}

function parseProvenance(value: unknown): Provenance | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (
    value.source !== 'ISTAT' ||
    typeof value.dataset !== 'string' ||
    value.dataset.trim() === '' ||
    typeof value.license !== 'string' ||
    !isHttpUrl(value.licenseUrl) ||
    typeof value.attribution !== 'string' ||
    value.attribution.trim() === '' ||
    !isHttpUrl(value.sourceUrl) ||
    !isNullableString(value.referenceDate) ||
    !isNullableString(value.lastAcquiredAt)
  ) {
    return undefined;
  }
  return {
    source: 'ISTAT',
    dataset: value.dataset,
    license: value.license,
    licenseUrl: value.licenseUrl,
    attribution: value.attribution,
    sourceUrl: value.sourceUrl,
    referenceDate: value.referenceDate,
    lastAcquiredAt: value.lastAcquiredAt,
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
  try {
    const url = new URL(configured);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return 'invalid';
    }
    if (url.username || url.password || url.search || url.hash) {
      return 'invalid';
    }
    if (url.pathname !== '/' && url.pathname !== '') {
      return 'invalid';
    }
    return url.origin;
  } catch {
    return 'invalid';
  }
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

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
