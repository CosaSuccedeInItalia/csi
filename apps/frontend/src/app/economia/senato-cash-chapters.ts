import type { ComponentProps } from 'react';

import type { ChapterGrid } from './chapter-grid';
import { normalizeSenatoChapterCode } from './senato-model';
import type { SpendingItem } from './spending-chart';

type ChapterGroups = ComponentProps<typeof ChapterGrid>['groups'];
type ChapterRow = ChapterGroups[number]['rows'][number];

// Titolo I, previsione iniziale al netto del capitolo Risparmi e somme erogate pubblicate.
export const senatoCurrentCash2024 = {
  publishedBefore: 568_745_000,
  publishedAfter: 493_326_463.6,
  publishedSources: {
    before: 'https://www.senato.it/service/PDF/PDFServer/BGT/1435882.pdf#page=19',
    after: 'https://www.senato.it/service/PDF/PDFServer/BGT/1487093.pdf#page=17',
  },
};

export function senatoCashChapterInScope(code: string, year: number, income: boolean) {
  const normalized = normalizeSenatoChapterCode(code);
  const title = normalized.split('.')[0];
  return (
    (title === '1' || title === '2') &&
    (income || (normalized !== '1.0' && !(year === 2022 && normalized === '1.29')))
  );
}

export function senatoCashChapterRow(
  row: ChapterRow,
  before: number | null,
  after: number | null,
  articleBasis?: { originalForecastIsAfter?: boolean; actualVerified?: boolean },
): ChapterRow {
  const items = articleBasis
    ? row.breakdown?.items.flatMap((item) => {
        if (!('before' in item)) return [];
        const forecast = articleBasis.originalForecastIsAfter ? item.after : item.before;
        const actual = articleBasis.actualVerified ? item.after : null;
        return forecast == null && actual == null
          ? []
          : [{ ...item, before: forecast, after: actual }];
      })
    : undefined;
  return {
    code: row.code,
    label: row.label,
    anchor: `${row.anchor}-cassa`,
    before,
    after,
    content: row.content,
    breakdown: items?.length ? { label: 'Sottovoci', items } : undefined,
  };
}

export function senatoCashForecastItems(
  items: SpendingItem[],
  total: number | null,
): SpendingItem[] {
  return total != null &&
    items.every(({ amount }) => Number.isSafeInteger(amount) && amount >= 0) &&
    items.reduce((sum, { amount }) => sum + amount, 0) === total
    ? items
    : [];
}
