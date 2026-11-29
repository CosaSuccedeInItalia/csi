export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;

export interface ComuniQuery {
  q: string;
  regione: string;
  provincia: string;
  page: number;
  pageSize: number;
  sort: 'nome' | 'provincia' | 'regione' | 'codiceIstat';
  direction: 'asc' | 'desc';
}

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseComuniQuery(raw: RawSearchParams): ComuniQuery {
  const q = first(raw.q).trim();
  const regione = digits(first(raw.regione), 2);
  const provincia = regione ? digits(first(raw.provincia), 3) : '';
  const pageSize = clampPageSize(first(raw.pageSize));
  const page = positiveInt(first(raw.page), 1);

  return {
    q,
    regione,
    provincia,
    page: Number.isSafeInteger((page - 1) * pageSize) ? page : 1,
    pageSize,
    sort: parseSort(first(raw.sort)),
    direction: first(raw.direction) === 'desc' ? 'desc' : 'asc',
  };
}

export function comuniSearchError(value: string): string | null {
  const length = [...value.trim()].length;
  if (length > 0 && length < MIN_QUERY_LENGTH) {
    return `Scrivi almeno ${MIN_QUERY_LENGTH} caratteri.`;
  }
  if (length > MAX_QUERY_LENGTH) {
    return `Usa al massimo ${MAX_QUERY_LENGTH} caratteri.`;
  }
  return null;
}

export function apiComuniQuery(query: ComuniQuery): ComuniQuery {
  return {
    ...query,
    q: comuniSearchError(query.q) ? '' : query.q.trim(),
  };
}

export function comuniHref(query: ComuniQuery): string {
  const params = new URLSearchParams();
  const q = query.q.trim();
  if (q && !comuniSearchError(q)) {
    params.set('q', q);
  }
  if (query.regione) {
    params.set('regione', query.regione);
  }
  if (query.provincia) {
    params.set('provincia', query.provincia);
  }
  if (query.page > 1) {
    params.set('page', String(query.page));
  }
  if (query.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set('pageSize', String(query.pageSize));
  }
  if (query.sort !== 'nome') params.set('sort', query.sort);
  if (query.direction !== 'asc') params.set('direction', query.direction);
  const qs = params.toString();
  return qs ? `/comuni?${qs}` : '/comuni';
}

function parseSort(value: string): ComuniQuery['sort'] {
  return value === 'provincia' || value === 'regione' || value === 'codiceIstat' ? value : 'nome';
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function digits(value: string, length: number): string {
  return new RegExp(`^\\d{${length}}$`).test(value) ? value : '';
}

function positiveInt(value: string, fallback: number): number {
  if (!/^\d+$/.test(value)) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function clampPageSize(value: string): number {
  if (!/^\d+$/.test(value)) {
    return DEFAULT_PAGE_SIZE;
  }
  const parsed = Number(value);
  if (parsed < 1) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(parsed, MAX_PAGE_SIZE);
}
