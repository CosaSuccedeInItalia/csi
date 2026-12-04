import type { SenatoDocument, SenatoSnapshot } from './senato-data';

const euroFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });

export type SenatoYearTotals = {
  initial: number | null;
  final: number | null;
  actual: number | null;
  paidTotal: number | null;
};

function cents(value: number | string | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sumCents(values: Array<number | null | undefined>): number | null {
  if (values.length === 0 || values.some((value) => cents(value) === null)) return null;
  return values.reduce<number>((total, value) => total + Number(value), 0);
}

export function getSenatoYearTotals(payload: SenatoDocument): SenatoYearTotals {
  const comparableSpending = payload.capitoli.spese.filter(
    (chapter) => chapter.tipo === 'spesa_corrente' || chapter.tipo === 'spesa_capitale',
  );
  const reportedInitial = cents(
    payload.quadrature_generali?.preventivo_iniziale_spese_titoli_1_2_centesimi,
  );
  return {
    initial:
      reportedInitial ??
      sumCents(comparableSpending.map((chapter) => chapter.previsione_iniziale_centesimi)),
    final: sumCents(comparableSpending.map((chapter) => chapter.previsione_definitiva_centesimi)),
    actual: sumCents(comparableSpending.map((chapter) => chapter.consuntivo_centesimi)),
    paidTotal: cents(payload.quadrature_generali?.somme_effettivamente_erogate_centesimi),
  };
}

export function isComparableWithPrevious(
  current: SenatoSnapshot,
  previous: SenatoSnapshot,
): boolean {
  const currentCodes = current.payload.capitoli.spese
    .filter((chapter) => chapter.tipo === 'spesa_corrente' || chapter.tipo === 'spesa_capitale')
    .map(({ codice, tipo }) => `${tipo}:${codice}`)
    .sort();
  const previousCodes = previous.payload.capitoli.spese
    .filter((chapter) => chapter.tipo === 'spesa_corrente' || chapter.tipo === 'spesa_capitale')
    .map(({ codice, tipo }) => `${tipo}:${codice}`)
    .sort();
  const currentCriteria = current.payload.definizioni?.criterio?.trim();
  const previousCriteria = previous.payload.definizioni?.criterio?.trim();
  const currentTotals = getSenatoYearTotals(current.payload);
  const previousTotals = getSenatoYearTotals(previous.payload);

  return Boolean(
    current.referenceYear === previous.referenceYear + 1 &&
    current.payload.unita === previous.payload.unita &&
    currentCriteria &&
    currentCriteria === previousCriteria &&
    currentCodes.length > 0 &&
    currentCodes.length === previousCodes.length &&
    currentCodes.every((code, index) => code === previousCodes[index]) &&
    currentTotals.final !== null &&
    currentTotals.actual !== null &&
    previousTotals.final !== null &&
    previousTotals.actual !== null,
  );
}

export function euroFromCents(value: number | null | undefined): string {
  return cents(value) === null ? 'Non disponibile' : euroFormatter.format(Number(value) / 100);
}

export function euroDifferenceFromCents(value: number): string {
  return euroFormatter.format(value / 100);
}

export function percentageDifference(current: number, previous: number): string | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  const percent = ((current - previous) / Math.abs(previous)) * 100;
  return `${percent > 0 ? '+' : ''}${numberFormatter.format(percent)}%`;
}

export function parseEuroAmount(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;
  const compact = value.trim().replace(/\s|€/g, '');
  const normalized = compact.includes(',') ? compact.replace(/\./g, '').replace(',', '.') : compact;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

export function formatEuroAmount(value: string | null | undefined): string {
  const parsed = parseEuroAmount(value);
  return parsed === null ? 'Non disponibile' : euroFormatter.format(parsed);
}

export function annualNetTotal(row: {
  consuntivo_spese_titoli_I_II_netto_risparmi_euro?: string | null;
}): number | null {
  return parseEuroAmount(row.consuntivo_spese_titoli_I_II_netto_risparmi_euro);
}

export function formatDate(value: string | null | undefined): string {
  if (!value || Number.isNaN(Date.parse(value))) return 'Data non disponibile';
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'medium',
  }).format(new Date(value));
}

export function sourcePageUrl(url: string | undefined, page: number | undefined): string | null {
  if (!url) return null;
  if (!page || !Number.isInteger(page) || page <= 0) return url;
  try {
    const source = new URL(url);
    source.hash = `page=${page}`;
    return source.toString();
  } catch {
    return url;
  }
}

export function articleAssociationLabel(value: string | null | undefined): string {
  if (!value) return 'Associazione non indicata';
  if (value.includes('sospesa')) return 'Confronto sospeso';
  if (value.includes('non_individuata')) return 'Senza associazione verificata';
  if (value.includes('riclassificazione')) return 'Riclassificazione documentata';
  return 'Associazione disponibile';
}

export function summarizeYearToYear(current: SenatoSnapshot, previous: SenatoSnapshot) {
  if (!isComparableWithPrevious(current, previous)) return null;
  const now = getSenatoYearTotals(current.payload);
  const before = getSenatoYearTotals(previous.payload);
  return {
    final: now.final! - before.final!,
    actual: now.actual! - before.actual!,
    finalPercent: percentageDifference(now.final!, before.final!),
    actualPercent: percentageDifference(now.actual!, before.actual!),
  };
}

export function getSenatoReviewNotes(payload: SenatoDocument): string[] {
  return [...(payload.limiti_fonte ?? []), ...(payload.difetti_estrazione_aperti ?? [])];
}
