export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MIN_QUERY_LENGTH = 2;

export interface ComuniQuery {
  q: string;
  regione: string;
  provincia: string;
  page: number;
  pageSize: number;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseComuniQuery(raw: RawSearchParams): ComuniQuery {
  const q = first(raw.q).trim();
  const regione = digits(first(raw.regione), 2);
  const provincia = regione ? digits(first(raw.provincia), 3) : '';

  return {
    q,
    regione,
    provincia,
    page: positiveInt(first(raw.page), 1),
    pageSize: clampPageSize(first(raw.pageSize)),
  };
}

/** Query inviata all'API: il nome parte solo da 2 caratteri. */
export function apiComuniQuery(query: ComuniQuery): ComuniQuery {
  return {
    ...query,
    q: query.q.trim().length >= MIN_QUERY_LENGTH ? query.q.trim() : '',
  };
}

export function comuniHref(query: ComuniQuery): string {
  const params = new URLSearchParams();
  const q = query.q.trim();
  if (q.length >= MIN_QUERY_LENGTH) {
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
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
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
  return parsed >= 1 ? parsed : fallback;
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
