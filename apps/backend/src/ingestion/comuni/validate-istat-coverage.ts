import type { ParsedIstatComuni } from './parse-istat-comuni';

const REGION_CODES = Array.from({ length: 20 }, (_, index) => String(index + 1).padStart(2, '0'));
// Keep the first snapshot close to the 7,894 municipalities in the verified national list.
const MIN_COMUNI = 7_850;

export interface RegionCoverage {
  region_code: string;
  total: number;
}

export function validateIstatCoverage(parsed: ParsedIstatComuni, previous: RegionCoverage[]): void {
  const counts = new Map<string, number>();
  for (const comune of parsed.comuni) {
    counts.set(comune.regionCode, (counts.get(comune.regionCode) ?? 0) + 1);
  }

  if (counts.size !== REGION_CODES.length || REGION_CODES.some((code) => !counts.has(code))) {
    throw new Error('Copertura ISTAT incompleta: sono richieste tutte le 20 regioni');
  }
  if (parsed.comuni.length < MIN_COMUNI) {
    throw new Error(
      'Copertura ISTAT insufficiente: ' + parsed.comuni.length + ' comuni, minimo ' + MIN_COMUNI,
    );
  }

  const previousTotal = previous.reduce((total, region) => total + region.total, 0);
  if (previousTotal - parsed.comuni.length > Math.floor(previousTotal * 0.005)) {
    throw new Error('Calo anomalo del totale nazionale dei comuni ISTAT');
  }

  for (const { region_code: code, total } of previous) {
    const current = counts.get(code) ?? 0;
    if (total - current > Math.max(2, Math.floor(total * 0.01))) {
      throw new Error('Calo anomalo dei comuni ISTAT nella regione ' + code);
    }
  }
}
