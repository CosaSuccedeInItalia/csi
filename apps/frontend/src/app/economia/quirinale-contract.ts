export type QuirinaleSource = {
  label: string;
  url: string;
  page: number | null;
};

export type QuirinaleYearSummary = {
  year: number;
  context: 'internal_preview';
  sourceRetrievedAt: string;
  plannedRevenueCents: number;
  plannedExpenseCents: number;
  comparablePlannedExpenseCents: number | null;
  plannedRevenueCashCents: number | null;
  plannedExpenseCashCents: number | null;
  operatingCashRevenueCents?: number | null;
  operatingCashExpenseCents?: number | null;
  operatingCashRevenueSource?: QuirinaleSource;
  operatingCashExpenseSource?: QuirinaleSource;
  operatingCashRevenueTitles?: { I: number; II: number };
  operatingCashSpendingTitles?: { I: number; II: number };
  finalSurplusCents: number | null;
};

export type QuirinaleHistoryEntry = {
  referenceYear: number;
  importedAt: string;
  payload: QuirinaleYearSummary;
};

export type QuirinaleSubitem = {
  title: string;
  evidence?: string;
  plannedAccrualCents: number | null;
  plannedCashCents: number | null;
  plannedResidualCents: number | null;
  source: QuirinaleSource;
  cashSource?: QuirinaleSource;
};

export type QuirinaleChapter = {
  direction: 'entrate' | 'spese';
  code: string;
  title: string;
  shortTitle: string;
  description: string;
  titleNumber: number | null;
  categoryNumber: number | null;
  plannedAccrualCents: number;
  plannedCashCents: number | null;
  plannedResidualCents: number | null;
  consuntivoCents: null;
  paidCents: null;
  source: QuirinaleSource;
  cashSource?: QuirinaleSource;
  subitems: QuirinaleSubitem[];
};

export type QuirinaleOutsideChapterItem = {
  direction: 'entrate' | 'spese';
  title: string;
  amountCents: number | null;
  plannedCashCents?: number | null;
  plannedResidualCents?: number | null;
  source: QuirinaleSource;
};

export type QuirinaleDetailPayload = QuirinaleYearSummary & {
  sources: QuirinaleSource[];
  chapters: QuirinaleChapter[];
  evidence: string;
  finalSurplusSource: QuirinaleSource | null;
  consuntivoCents: null;
  paidCents: null;
  receivedCents: null;
  notes?: string[];
  limits?: string[];
  outsideChapterItems?: QuirinaleOutsideChapterItem[];
};

export type QuirinaleYearDetail = {
  referenceYear: number;
  importedAt: string;
  payload: QuirinaleDetailPayload;
};

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} non valido`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} non valido`);
  return value;
}

function amount(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value))
    throw new Error(`${label} deve essere un importo intero in centesimi`);
  return value as number;
}

function nullableAmount(value: unknown, label: string): number | null {
  return value === null ? null : amount(value, label);
}

function date(value: unknown, label: string, allowDateOnly = false): string {
  const parsed = text(value, label);
  const pattern = allowDateOnly
    ? /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  if (!pattern.test(parsed) || Number.isNaN(Date.parse(parsed))) {
    throw new Error(`${label} deve essere una data ISO valida`);
  }
  return parsed;
}

function source(value: unknown, label: string): QuirinaleSource {
  const item = record(value, label);
  const url = text(item.url, `${label}.url`);
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`${label}.url non valido`);
  }
  if (parsedUrl.protocol !== 'https:') throw new Error(`${label}.url deve usare HTTPS`);
  const page = item.page === null ? null : amount(item.page, `${label}.page`);
  if (page !== null && page < 1) throw new Error(`${label}.page deve essere positivo o null`);
  return { label: text(item.label, `${label}.label`), url, page };
}

function yearSummary(value: unknown): QuirinaleYearSummary {
  const item = record(value, 'payload del Quirinale');
  const year = amount(item.year, 'payload.year');
  if (year < 2016 || year > 2026) throw new Error('Anno Quirinale fuori dall’intervallo 2016–2026');
  if (item.context !== 'internal_preview') throw new Error('Contesto Quirinale non autorizzato');
  const spendingTitles =
    item.operatingCashSpendingTitles == null
      ? null
      : record(item.operatingCashSpendingTitles, 'payload.operatingCashSpendingTitles');
  const revenueTitles =
    item.operatingCashRevenueTitles == null
      ? null
      : record(item.operatingCashRevenueTitles, 'payload.operatingCashRevenueTitles');
  return {
    year,
    context: 'internal_preview',
    sourceRetrievedAt: date(item.sourceRetrievedAt, 'payload.sourceRetrievedAt', true),
    plannedRevenueCents: amount(item.plannedRevenueCents, 'payload.plannedRevenueCents'),
    plannedExpenseCents: amount(item.plannedExpenseCents, 'payload.plannedExpenseCents'),
    comparablePlannedExpenseCents: nullableAmount(
      item.comparablePlannedExpenseCents,
      'payload.comparablePlannedExpenseCents',
    ),
    plannedRevenueCashCents: nullableAmount(
      item.plannedRevenueCashCents,
      'payload.plannedRevenueCashCents',
    ),
    plannedExpenseCashCents: nullableAmount(
      item.plannedExpenseCashCents,
      'payload.plannedExpenseCashCents',
    ),
    ...(item.operatingCashRevenueCents !== undefined && {
      operatingCashRevenueCents: nullableAmount(
        item.operatingCashRevenueCents,
        'payload.operatingCashRevenueCents',
      ),
    }),
    ...(item.operatingCashExpenseCents !== undefined && {
      operatingCashExpenseCents: nullableAmount(
        item.operatingCashExpenseCents,
        'payload.operatingCashExpenseCents',
      ),
    }),
    ...(item.operatingCashRevenueSource != null && {
      operatingCashRevenueSource: source(
        item.operatingCashRevenueSource,
        'payload.operatingCashRevenueSource',
      ),
    }),
    ...(item.operatingCashExpenseSource != null && {
      operatingCashExpenseSource: source(
        item.operatingCashExpenseSource,
        'payload.operatingCashExpenseSource',
      ),
    }),
    ...(spendingTitles && {
      operatingCashSpendingTitles: {
        I: amount(spendingTitles.I, 'operatingCashSpendingTitles.I'),
        II: amount(spendingTitles.II, 'operatingCashSpendingTitles.II'),
      },
    }),
    ...(revenueTitles && {
      operatingCashRevenueTitles: {
        I: amount(revenueTitles.I, 'operatingCashRevenueTitles.I'),
        II: amount(revenueTitles.II, 'operatingCashRevenueTitles.II'),
      },
    }),
    finalSurplusCents: nullableAmount(item.finalSurplusCents, 'payload.finalSurplusCents'),
  };
}

function parseMetadata(value: unknown) {
  const item = record(value, 'raccolta del Quirinale');
  const referenceYear = amount(item.referenceYear, 'referenceYear');
  if (referenceYear < 2016 || referenceYear > 2026)
    throw new Error('Anno Quirinale fuori intervallo');
  return {
    referenceYear,
    importedAt: date(item.importedAt, 'importedAt'),
  };
}

export function parseQuirinaleHistory(value: unknown): QuirinaleHistoryEntry[] {
  if (!Array.isArray(value)) throw new Error('Lo storico Quirinale non è un elenco');
  const entries = value.map((raw) => {
    const item = record(raw, 'riga storico Quirinale');
    const metadata = parseMetadata(item);
    const payload = yearSummary(item.payload);
    if (metadata.referenceYear !== payload.year)
      throw new Error('Anno e payload Quirinale non corrispondono');
    return { ...metadata, payload };
  });
  const years = entries.map(({ referenceYear }) => referenceYear);
  if (new Set(years).size !== years.length)
    throw new Error('Lo storico Quirinale contiene anni duplicati');
  return entries.sort((a, b) => a.referenceYear - b.referenceYear);
}

function subitem(value: unknown, label: string): QuirinaleSubitem {
  const item = record(value, label);
  if (typeof item.title !== 'string') throw new Error(`${label}.title non valido`);
  if (item.evidence !== undefined && typeof item.evidence !== 'string') {
    throw new Error(`${label}.evidence non valido`);
  }
  return {
    title: item.title,
    ...(typeof item.evidence === 'string' ? { evidence: item.evidence } : {}),
    plannedAccrualCents: nullableAmount(item.plannedAccrualCents, `${label}.plannedAccrualCents`),
    plannedCashCents: nullableAmount(item.plannedCashCents, `${label}.plannedCashCents`),
    plannedResidualCents: nullableAmount(
      item.plannedResidualCents,
      `${label}.plannedResidualCents`,
    ),
    source: source(item.source, `${label}.source`),
    ...(item.cashSource != null && { cashSource: source(item.cashSource, `${label}.cashSource`) }),
  };
}

function chapter(value: unknown, index: number): QuirinaleChapter {
  const label = `chapters[${index}]`;
  const item = record(value, label);
  if (item.direction !== 'entrate' && item.direction !== 'spese') {
    throw new Error(`${label}.direction non valido`);
  }
  const nullableIndex = (key: 'titleNumber' | 'categoryNumber') => {
    const current = item[key];
    return current === null ? null : amount(current, `${label}.${key}`);
  };
  if (!Array.isArray(item.subitems)) throw new Error(`${label}.subitems non valido`);
  if (item.consuntivoCents !== null || item.paidCents !== null) {
    throw new Error(`${label} non può contenere consuntivi o pagamenti`);
  }
  const direction = item.direction as QuirinaleChapter['direction'];
  return {
    direction,
    code: text(item.code, `${label}.code`),
    title: text(item.title, `${label}.title`),
    shortTitle: text(item.shortTitle, `${label}.shortTitle`),
    description: text(item.description, `${label}.description`),
    titleNumber: nullableIndex('titleNumber'),
    categoryNumber: nullableIndex('categoryNumber'),
    plannedAccrualCents: amount(item.plannedAccrualCents, `${label}.plannedAccrualCents`),
    plannedCashCents: nullableAmount(item.plannedCashCents, `${label}.plannedCashCents`),
    plannedResidualCents: nullableAmount(
      item.plannedResidualCents,
      `${label}.plannedResidualCents`,
    ),
    consuntivoCents: null,
    paidCents: null,
    source: source(item.source, `${label}.source`),
    ...(item.cashSource != null && { cashSource: source(item.cashSource, `${label}.cashSource`) }),
    subitems: item.subitems.map((entry, subIndex) =>
      subitem(entry, `${label}.subitems[${subIndex}]`),
    ),
  };
}

function outsideItem(value: unknown, index: number): QuirinaleOutsideChapterItem {
  const label = `outsideChapterItems[${index}]`;
  const item = record(value, label);
  if (item.direction !== 'entrate' && item.direction !== 'spese') {
    throw new Error(`${label}.direction non valido`);
  }
  const direction = item.direction as QuirinaleOutsideChapterItem['direction'];
  return {
    direction,
    title: text(item.title, `${label}.title`),
    amountCents: nullableAmount(item.amountCents, `${label}.amountCents`),
    ...(item.plannedCashCents !== undefined
      ? { plannedCashCents: nullableAmount(item.plannedCashCents, `${label}.plannedCashCents`) }
      : {}),
    ...(item.plannedResidualCents !== undefined
      ? {
          plannedResidualCents: nullableAmount(
            item.plannedResidualCents,
            `${label}.plannedResidualCents`,
          ),
        }
      : {}),
    source: source(item.source, `${label}.source`),
  };
}

export function parseQuirinaleDetail(value: unknown, requestedYear: number): QuirinaleYearDetail {
  const item = record(value, 'dettaglio Quirinale');
  const metadata = parseMetadata(item);
  if (metadata.referenceYear !== requestedYear)
    throw new Error('L’API ha restituito un anno Quirinale diverso da quello richiesto');
  const rawPayload = record(item.payload, 'payload del dettaglio Quirinale');
  const summary = yearSummary(rawPayload);
  if (summary.year !== requestedYear) throw new Error('Anno e payload Quirinale non corrispondono');
  if (!Array.isArray(rawPayload.sources) || !Array.isArray(rawPayload.chapters)) {
    throw new Error('Fonti o capitoli Quirinale non validi');
  }
  if (
    rawPayload.consuntivoCents !== null ||
    rawPayload.paidCents !== null ||
    rawPayload.receivedCents !== null
  ) {
    throw new Error('Il contratto Quirinale prevede consuntivi e pagamenti assenti');
  }
  for (const key of ['notes', 'limits'] as const) {
    const values = rawPayload[key];
    if (
      values !== undefined &&
      (!Array.isArray(values) || values.some((note) => typeof note !== 'string'))
    ) {
      throw new Error(`payload.${key} non valido`);
    }
  }
  if (
    rawPayload.outsideChapterItems !== undefined &&
    !Array.isArray(rawPayload.outsideChapterItems)
  ) {
    throw new Error('payload.outsideChapterItems non valido');
  }
  const payload: QuirinaleDetailPayload = {
    ...summary,
    sources: rawPayload.sources.map((entry, index) => source(entry, `sources[${index}]`)),
    chapters: rawPayload.chapters.map(chapter),
    evidence: text(rawPayload.evidence, 'payload.evidence'),
    finalSurplusSource:
      rawPayload.finalSurplusSource === null
        ? null
        : source(rawPayload.finalSurplusSource, 'payload.finalSurplusSource'),
    consuntivoCents: null,
    paidCents: null,
    receivedCents: null,
    ...(rawPayload.notes !== undefined ? { notes: rawPayload.notes as string[] } : {}),
    ...(rawPayload.limits !== undefined ? { limits: rawPayload.limits as string[] } : {}),
    ...(rawPayload.outsideChapterItems !== undefined
      ? { outsideChapterItems: rawPayload.outsideChapterItems.map(outsideItem) }
      : {}),
  };
  return { ...metadata, payload };
}
