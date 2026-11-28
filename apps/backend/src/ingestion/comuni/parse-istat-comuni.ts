import readXlsxFile from 'read-excel-file/node';

import { normalizeName } from './normalize-name';

/**
 * Lettura dell'XLSX ufficiale «Elenco comuni italiani».
 *
 * Nella stessa cartella ISTAT esiste `Elenco-comuni-italiani.csv`, ma non è
 * lo stesso dataset: al 28/11/2026 ha Last-Modified 2024-01-26, encoding
 * Windows-1252, 26 colonne e circa 7.896 righe. L'XLSX ha Last-Modified
 * 2026-02-26, 27 colonne e 7.894 comuni (foglio `CODICI al 21_02_2026`).
 *
 * Si usa `read-excel-file` 9.3.20 (catamphetamine, aggiornato a novembre 2026).
 * `npm audit` su quell'albero non segnala advisory. Non si usa il pacchetto
 * `xlsx` di npm, fermo e con vulnerabilità note. `exceljs` 4.4.0 trascina
 * `uuid` con GHSA-w5hq-g745-h8pq.
 */

export class IstatComuniParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IstatComuniParseError';
  }
}

export type RipartizioneCode = 'nord_ovest' | 'nord_est' | 'centro' | 'sud' | 'isole';

export type UtsKindCode =
  'provincia' | 'provincia_autonoma' | 'citta_metropolitana' | 'libero_consorzio' | 'ex_provincia';

export interface ParsedRegion {
  istatCode: string;
  name: string;
  ripartizione: RipartizioneCode;
  nuts1: string;
}

export interface ParsedUts {
  istatCode: string;
  name: string;
  sigla: string;
  kind: UtsKindCode;
  regionCode: string;
  nuts3: string | null;
}

export interface ParsedComune {
  istatCode: string;
  catastaleCode: string;
  nameIt: string;
  nameOther: string | null;
  nameNormalized: string;
  utsCode: string;
  regionCode: string;
  isCapoluogo: boolean;
}

export interface ParsedIstatComuni {
  sheetName: string;
  referenceDate: string | null;
  regions: ParsedRegion[];
  uts: ParsedUts[];
  comuni: ParsedComune[];
}

const COLUMNS = {
  regionCode: 'codice regione',
  utsCode: "codice dell'unità territoriale sovracomunale (valida a fini statistici)",
  comuneCode: 'codice comune formato alfanumerico',
  nameIt: 'denominazione in italiano',
  nameOther: 'denominazione altra lingua',
  ripartizione: 'ripartizione geografica',
  regionName: 'denominazione regione',
  utsName: "denominazione dell'unità territoriale sovracomunale (valida a fini statistici)",
  utsKind: 'tipologia di unità territoriale sovracomunale',
  capoluogo: 'flag comune capoluogo di provincia/città metropolitana/libero consorzio',
  sigla: 'sigla automobilistica',
  catastale: 'codice catastale del comune',
  nuts1: 'codice nuts1 2024',
  nuts3: 'codice nuts3 2024',
} as const;

const RIPARTIZIONI: Record<string, RipartizioneCode> = {
  'Nord-ovest': 'nord_ovest',
  'Nord-est': 'nord_est',
  Centro: 'centro',
  Sud: 'sud',
  Isole: 'isole',
};

const UTS_KINDS: Record<string, UtsKindCode> = {
  '1': 'provincia',
  '2': 'provincia_autonoma',
  '3': 'citta_metropolitana',
  '4': 'libero_consorzio',
  '5': 'ex_provincia',
};

type Cell = string | number | boolean | Date | null;

export function headerKey(value: string): string {
  return value
    .replace(/\(\d+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function referenceDateFromSheetName(name: string): string | null {
  const match = /al[_\s-](\d{2})_(\d{2})_(\d{4})/i.exec(name);
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new IstatComuniParseError(`Data non valida nel nome del foglio «${name}»`);
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export async function parseIstatComuni(bytes: Buffer): Promise<ParsedIstatComuni> {
  let sheets: Array<{ sheet: string; data: Cell[][] }>;
  try {
    sheets = await readXlsxFile(bytes);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'file illeggibile';
    throw new IstatComuniParseError(`XLSX ISTAT non leggibile: ${detail}`);
  }

  const sheet = sheets.find((item) => item.sheet.trim().toUpperCase().startsWith('CODICI'));
  if (!sheet || sheet.data.length === 0) {
    const names = sheets.map((item) => item.sheet).join(', ') || 'nessuno';
    throw new IstatComuniParseError(`Foglio CODICI assente. Fogli trovati: ${names}`);
  }

  const headers = indexHeaders(sheet.data[0] ?? []);
  const column = {} as Record<keyof typeof COLUMNS, number>;
  for (const [field, key] of Object.entries(COLUMNS) as Array<[keyof typeof COLUMNS, string]>) {
    const index = headers.get(key);
    if (index === undefined) {
      throw new IstatComuniParseError(`Colonna mancante: ${key}`);
    }
    column[field] = index;
  }

  const regions = new Map<string, ParsedRegion>();
  const uts = new Map<string, ParsedUts>();
  const nuts3ByUts = new Map<string, Set<string>>();
  const comuni: ParsedComune[] = [];
  const seenComuni = new Set<string>();
  const seenCatastali = new Set<string>();

  for (let index = 1; index < sheet.data.length; index += 1) {
    const row = sheet.data[index] ?? [];
    if (isEmptyRow(row)) {
      continue;
    }
    const excelRow = index + 1;
    const regionCode = digits(cellText(row[column.regionCode]), 2, 'codice regione', excelRow);
    const utsCode = digits(cellText(row[column.utsCode]), 3, 'codice UTS', excelRow);
    const istatCode = digits(cellText(row[column.comuneCode]), 6, 'codice comune', excelRow);
    const nameIt = requiredText(
      cellText(row[column.nameIt]),
      'denominazione in italiano',
      excelRow,
    );
    const otherRaw = cellText(row[column.nameOther]);
    const nameOther = otherRaw.length > 0 ? otherRaw : null;
    const regionName = requiredText(
      cellText(row[column.regionName]),
      'denominazione regione',
      excelRow,
    );
    const utsName = requiredText(cellText(row[column.utsName]), 'denominazione UTS', excelRow);
    const ripartizione = ripartizioneCode(cellText(row[column.ripartizione]), excelRow);
    const kind = utsKind(cellText(row[column.utsKind]), excelRow);
    const sigla = automotiveCode(cellText(row[column.sigla]), excelRow);
    const catastaleCode = catastale(cellText(row[column.catastale]), excelRow);
    const nuts1 = nutsCode(cellText(row[column.nuts1]), 3, 'NUTS1 2024', excelRow);
    const nuts3 = nutsCode(cellText(row[column.nuts3]), 5, 'NUTS3 2024', excelRow);
    const isCapoluogo = capoluogoFlag(cellText(row[column.capoluogo]), excelRow);

    if (seenComuni.has(istatCode)) {
      throw new IstatComuniParseError(`Riga ${excelRow}: codice comune duplicato ${istatCode}`);
    }
    if (seenCatastali.has(catastaleCode)) {
      throw new IstatComuniParseError(
        `Riga ${excelRow}: codice catastale duplicato ${catastaleCode}`,
      );
    }
    seenComuni.add(istatCode);
    seenCatastali.add(catastaleCode);

    remember(
      regions,
      regionCode,
      { istatCode: regionCode, name: regionName, ripartizione, nuts1 },
      'regione',
      excelRow,
    );
    const nuts3Values = nuts3ByUts.get(utsCode) ?? new Set<string>();
    nuts3Values.add(nuts3);
    nuts3ByUts.set(utsCode, nuts3Values);
    remember(
      uts,
      utsCode,
      { istatCode: utsCode, name: utsName, sigla, kind, regionCode, nuts3: null },
      'unità sovracomunale',
      excelRow,
    );

    comuni.push({
      istatCode,
      catastaleCode,
      nameIt,
      nameOther,
      nameNormalized: normalizeName(nameIt),
      utsCode,
      regionCode,
      isCapoluogo,
    });
  }

  if (comuni.length === 0) {
    throw new IstatComuniParseError(`Il foglio «${sheet.sheet}» non contiene comuni`);
  }

  for (const [code, item] of uts) {
    const values = nuts3ByUts.get(code);
    item.nuts3 = values && values.size === 1 ? [...values][0] : null;
  }

  return {
    sheetName: sheet.sheet,
    referenceDate: referenceDateFromSheetName(sheet.sheet),
    regions: [...regions.values()],
    uts: [...uts.values()],
    comuni,
  };
}

function indexHeaders(header: Cell[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((cell, index) => {
    const key = headerKey(cellText(cell));
    if (key.length > 0 && !map.has(key)) {
      map.set(key, index);
    }
  });
  return map;
}

function cellText(value: Cell | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0';
  }
  return '';
}

function isEmptyRow(row: Cell[]): boolean {
  return row.every((cell) => cellText(cell).length === 0);
}

function requiredText(value: string, label: string, row: number): string {
  if (value.length === 0) {
    throw new IstatComuniParseError(`Riga ${row}: ${label} vuoto`);
  }
  return value;
}

function digits(value: string, length: number, label: string, row: number): string {
  if (!/^\d+$/.test(value)) {
    throw new IstatComuniParseError(`Riga ${row}: ${label} non numerico (${value || 'vuoto'})`);
  }
  const padded = value.padStart(length, '0');
  if (padded.length !== length) {
    throw new IstatComuniParseError(`Riga ${row}: ${label} deve avere ${length} cifre (${value})`);
  }
  return padded;
}

function ripartizioneCode(value: string, row: number): RipartizioneCode {
  const code = RIPARTIZIONI[value];
  if (!code) {
    throw new IstatComuniParseError(`Riga ${row}: ripartizione sconosciuta (${value || 'vuota'})`);
  }
  return code;
}

function utsKind(value: string, row: number): UtsKindCode {
  const kind = UTS_KINDS[value];
  if (!kind) {
    throw new IstatComuniParseError(`Riga ${row}: tipologia UTS sconosciuta (${value || 'vuota'})`);
  }
  return kind;
}

function automotiveCode(value: string, row: number): string {
  const sigla = value.toUpperCase();
  if (!/^[A-Z]{2}$/.test(sigla)) {
    throw new IstatComuniParseError(
      `Riga ${row}: sigla automobilistica non valida (${value || 'vuota'})`,
    );
  }
  return sigla;
}

function catastale(value: string, row: number): string {
  const code = value.toUpperCase();
  if (!/^[A-Z][0-9]{3}$/.test(code)) {
    throw new IstatComuniParseError(
      `Riga ${row}: codice catastale non valido (${value || 'vuoto'})`,
    );
  }
  return code;
}

function nutsCode(value: string, length: number, label: string, row: number): string {
  const code = value.toUpperCase();
  if (code.length !== length || !/^[A-Z0-9]+$/.test(code)) {
    throw new IstatComuniParseError(`Riga ${row}: ${label} non valido (${value || 'vuoto'})`);
  }
  return code;
}

function capoluogoFlag(value: string, row: number): boolean {
  if (value === '1') {
    return true;
  }
  if (value === '0') {
    return false;
  }
  throw new IstatComuniParseError(`Riga ${row}: flag capoluogo non valido (${value || 'vuoto'})`);
}

function remember<T extends object>(
  store: Map<string, T>,
  key: string,
  value: T,
  label: string,
  row: number,
): void {
  const previous = store.get(key);
  if (!previous) {
    store.set(key, value);
    return;
  }
  const fields = Object.keys(value) as Array<keyof T>;
  for (const field of fields) {
    if (previous[field] !== value[field]) {
      throw new IstatComuniParseError(
        `Riga ${row}: ${label} ${key} non coerente sul campo ${String(field)}`,
      );
    }
  }
}
