import type {
  SenatoAnnualSeriesRecord,
  SenatoChapter,
  SenatoDocument,
  SenatoSnapshot,
} from './senato-data';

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
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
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
    actual:
      cents(payload.quadrature_generali?.consuntivo_spese_titoli_1_2_centesimi) ??
      cents(payload.quadrature_generali?.spese_effettive_con_accantonamenti_centesimi) ??
      sumCents(comparableSpending.map((chapter) => chapter.consuntivo_centesimi)),
    paidTotal: cents(payload.quadrature_generali?.somme_effettivamente_erogate_centesimi),
  };
}

export function getSenatoActualIncome(payload: SenatoDocument, year: number) {
  const audit = payload.capitoli_storici?.esercizi?.find(
    ({ esercizio }) => esercizio === year,
  )?.quadratura_entrate;
  const reported = audit?.totale_entrate_effettive_documento_euro;
  // The official 2020 summary and both title subtotals agree; the analytical table differs.
  if (
    year === 2020 &&
    reported === '521884971.10' &&
    audit?.somma_capitoli_entrata_titoli_I_II_euro === '521844971.10'
  ) {
    return {
      amount: 52_184_497_110,
      source: 'https://www.senato.it/service/PDF/PDFServer/BGT/1329492.pdf#page=23',
      note: 'Entrate riconciliate con il riepilogo ufficiale. Il prospetto analitico riporta un totale superiore di 40.000 €.',
    };
  }
  const historical = typeof reported === 'string' ? parseEuroAmount(reported) : null;
  if (historical != null && audit?.esito === 'quadrato') {
    return {
      amount: Math.round(historical * 100),
      source: typeof audit.fonte_url === 'string' ? audit.fonte_url : null,
    };
  }
  const actual = payload.esercizio === year && payload.tipo_documento !== 'preventivo';
  const source = actual ? payload.fonti?.find(({ id }) => id === 'rendiconto')?.url : null;
  return {
    amount: actual ? cents(payload.quadrature_generali?.entrate_effettive_centesimi) : null,
    source: sourcePageUrl(source ?? undefined, year === 2024 ? 8 : undefined),
  };
}

export function getSenatoOrdinaryEndowment(payload: SenatoDocument, year: number) {
  const isEndowment = ({
    codice,
    denominazione,
  }: Pick<SenatoChapter, 'codice' | 'denominazione'>) =>
    normalizeSenatoChapterCode(codice) === '1.1' &&
    normalizeSenatoChapterTitle(denominazione) === 'dotazione ordinaria';

  if (payload.esercizio === year && payload.tipo_documento !== 'preventivo') {
    const chapter = payload.capitoli.entrate.find(isEndowment);
    const reported = cents(payload.quadrature_generali?.dotazione_annuale_centesimi);
    const amount = reported ?? cents(chapter?.consuntivo_centesimi);
    if (amount != null) {
      const source =
        reported == null
          ? chapter?.fonte
          : (payload.fonti_quadrature?.dotazione_annuale_centesimi ??
            (amount === chapter?.consuntivo_centesimi ? chapter.fonte : null));
      return {
        amount,
        source: sourcePageUrl(
          source?.url ?? payload.fonti?.find(({ id }) => id === 'rendiconto')?.url,
          source?.pagina_pdf ?? source?.pagine_pdf?.[0],
        ),
      };
    }
  }

  const historical = payload.capitoli_storici?.capitoli?.find(
    (row) =>
      row.esercizio === year &&
      row.direzione === 'entrate' &&
      row.titolo_bilancio === 1 &&
      row.confronto_automatico_ammesso &&
      isEndowment(row),
  );
  const amount = parseEuroAmount(historical?.consuntivo_euro);
  return {
    amount: amount == null ? null : Math.round(amount * 100),
    source: amount == null ? null : sourcePageUrl(historical?.fonte_url, historical?.pagina_pdf),
  };
}

export const centsToEuros = (value: number | null | undefined) =>
  value == null ? null : value / 100;

export function getSenatoDocumentSpending(payload: SenatoDocument) {
  const totals = getSenatoYearTotals(payload);
  const isForecast = payload.tipo_documento === 'preventivo';
  const gross = isForecast ? totals.initial : totals.actual;
  const net = cents(
    isForecast
      ? payload.quadrature_generali?.preventivo_netto_spese_titoli_1_2_centesimi
      : payload.quadrature_generali?.spese_nette_risparmi_centesimi,
  );
  const savings = cents(payload.quadrature_generali?.risparmi_centesimi);
  return {
    gross: centsToEuros(gross),
    net: centsToEuros(net ?? (gross == null || savings == null ? null : gross - savings)),
    savings: centsToEuros(savings),
    paid: centsToEuros(totals.paidTotal),
    reserved: centsToEuros(cents(payload.quadrature_generali?.accantonamenti_centesimi)),
  };
}

export function senatoImportedActual(payload?: SenatoDocument): SenatoAnnualSeriesRecord | null {
  if (payload?.tipo_documento !== 'rendiconto') return null;
  const values = getSenatoDocumentSpending(payload);
  return {
    esercizio: payload.esercizio,
    consuntivo_spese_titoli_I_II_lordo_risparmi_euro: values.gross?.toString(),
    consuntivo_spese_titoli_I_II_netto_risparmi_euro: values.net?.toString(),
    risparmi_inclusi_nel_lordo_euro: values.savings?.toString(),
    effettivamente_erogato_euro: values.paid?.toString(),
    accantonamenti_euro: values.reserved?.toString(),
    fonte_url: payload.fonti?.find(({ id }) => id === 'rendiconto')?.url,
    partite_di_giro_incluse: false,
  };
}

export const normalizeSenatoChapterCode = (code: string) => code.split('.').map(Number).join('.');

const normalizeSenatoChapterTitle = (label: string) =>
  label
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function matchSenatoChapter(
  chapter: Pick<SenatoChapter, 'codice' | 'denominazione' | 'tipo'>,
  previous: SenatoChapter[],
) {
  const matches = previous.filter(
    (candidate) =>
      chapter.tipo === candidate.tipo &&
      normalizeSenatoChapterCode(chapter.codice) === normalizeSenatoChapterCode(candidate.codice) &&
      normalizeSenatoChapterTitle(chapter.denominazione) ===
        normalizeSenatoChapterTitle(candidate.denominazione),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function formatSenatoImportDate(value: string) {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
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
