import type { Prisma } from '@prisma/client';

type TitleAmounts = { I: number; II: number };
type Direction = 'entrate' | 'spese';
type CashTable = {
  url: string;
  pages: Record<Direction, number>;
  audited?: Record<Direction, TitleAmounts>;
  documentUrl?: string;
};

const archive = 'https://www.quirinale.it/allegati_statici/bilancio_archivio/';
const ordinaryPages = { entrate: 5, spese: 12 };

// Subtotali della colonna «Cassa» dei quadri riassuntivi dei preventivi annuali.
// Gli importi documentati coprono gli anni in cui lo snapshot conserva solo la competenza dei capitoli.
const cashTables: Partial<Record<number, CashTable>> = {
  2016: {
    url: `${archive}Bilancio_2016.pdf`,
    pages: { entrate: 4, spese: 10 },
    audited: {
      entrate: { I: 22_447_500_000, II: 1_154_094_000 },
      spese: { I: 23_859_589_296, II: 700_343_425 },
    },
  },
  2017: { url: `${archive}bilancio_di_previsione_2017.pdf`, pages: ordinaryPages },
  2018: {
    url: `${archive}bilancio_2018.pdf`,
    pages: ordinaryPages,
    audited: {
      entrate: { I: 22_447_500_000, II: 1_051_140_000 },
      spese: { I: 24_763_335_446, II: 667_703_358 },
    },
  },
  2019: {
    url: `${archive}bilancio_2019.pdf`,
    pages: ordinaryPages,
    audited: {
      entrate: { I: 22_447_500_000, II: 1_097_500_000 },
      spese: { I: 25_100_124_500, II: 737_095_200 },
    },
  },
  2020: { url: `${archive}bilancio_2020.pdf`, pages: ordinaryPages },
  2021: {
    url: `${archive}bilancio_2021.pdf`,
    pages: ordinaryPages,
    audited: {
      entrate: { I: 22_447_500_000, II: 1_056_950_000 },
      spese: { I: 27_101_964_700, II: 668_070_900 },
    },
  },
  2022: {
    url: `${archive}bilancio_2022.pdf`,
    documentUrl: 'https://www.quirinale.it/allegati_statici/bilancio_2022/bilancio_2022.pdf',
    pages: ordinaryPages,
    audited: {
      entrate: { I: 22_447_500_000, II: 1_044_460_000 },
      spese: { I: 27_892_558_610, II: 844_805_700 },
    },
  },
  2023: {
    url: `${archive}bilancio_2023.pdf`,
    pages: ordinaryPages,
    audited: {
      entrate: { I: 22_447_500_000, II: 1_471_030_000 },
      spese: { I: 28_739_780_060, II: 810_245_666 },
    },
  },
  2024: { url: `${archive}bilancio_2024.pdf`, pages: ordinaryPages },
  2025: { url: 'https://www.quirinale.it/ApiRed/api/media/static/400131', pages: ordinaryPages },
  2026: { url: 'https://www.quirinale.it/APIRed/api/media/static/400142', pages: ordinaryPages },
};

const isObject = (value: Prisma.JsonValue): value is Prisma.JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isCash = (value: Prisma.JsonValue | undefined): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function operatingCashTitles(detail: Prisma.JsonValue, direction: Direction): TitleAmounts | null {
  if (!isObject(detail)) return null;
  const { chapters, outsideChapterItems } = detail;
  const official =
    direction === 'entrate' ? detail.plannedRevenueCashCents : detail.plannedExpenseCashCents;
  if (!isCash(official) || !Array.isArray(chapters) || !Array.isArray(outsideChapterItems)) {
    return null;
  }

  const amounts = { I: 0, II: 0 };
  let gross = 0;
  const titles = new Set<number>();
  for (const chapter of chapters) {
    if (!isObject(chapter) || chapter.direction !== direction) continue;
    const { titleNumber, plannedCashCents } = chapter;
    if (
      !isCash(plannedCashCents) ||
      typeof titleNumber !== 'number' ||
      ![1, 2, 3, 4].includes(titleNumber)
    ) {
      return null;
    }
    titles.add(titleNumber);
    gross += plannedCashCents;
    if (titleNumber === 1) amounts.I += plannedCashCents;
    if (titleNumber === 2) amounts.II += plannedCashCents;
  }

  // Le poste esterne servono soltanto a quadrare il totale di cassa pubblicato.
  // Se una posta è esposta solo in competenza, la sua cassa resta assente.
  for (const item of outsideChapterItems) {
    if (!isObject(item) || item.direction !== direction || item.plannedCashCents == null) continue;
    if (!isCash(item.plannedCashCents)) return null;
    gross += item.plannedCashCents;
  }
  return titles.has(1) && titles.has(2) && gross === official ? amounts : null;
}

function relatedCashTable(detail: Prisma.JsonValue): CashTable | null {
  if (!isObject(detail) || typeof detail.year !== 'number' || !Array.isArray(detail.sources))
    return null;
  const table = cashTables[detail.year];
  if (
    table &&
    detail.sources.some((source) => {
      if (!isObject(source) || typeof source.url !== 'string') return false;
      const url = source.url.split('#')[0];
      return url === table.url || url === table.documentUrl;
    })
  ) {
    return table;
  }
  return null;
}

const cashSource = (table: CashTable, direction: Direction) => ({
  label: `Quadro riassuntivo di cassa · ${direction}`,
  url: table.documentUrl ?? table.url,
  page: table.pages[direction],
});

export function getQuirinaleOperatingCash(detail: Prisma.JsonValue) {
  const table = relatedCashTable(detail);
  const revenue = operatingCashTitles(detail, 'entrate') ?? table?.audited?.entrate;
  const expense = operatingCashTitles(detail, 'spese') ?? table?.audited?.spese;
  return {
    operatingCashRevenueCents: revenue ? revenue.I + revenue.II : null,
    operatingCashExpenseCents: expense ? expense.I + expense.II : null,
    ...(table && revenue ? { operatingCashRevenueSource: cashSource(table, 'entrate') } : {}),
    ...(table && expense ? { operatingCashExpenseSource: cashSource(table, 'spese') } : {}),
    ...(revenue ? { operatingCashRevenueTitles: revenue } : {}),
    ...(expense ? { operatingCashSpendingTitles: expense } : {}),
  };
}
