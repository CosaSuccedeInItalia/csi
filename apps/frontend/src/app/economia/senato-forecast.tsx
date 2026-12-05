import type { ReactNode } from 'react';

import { BudgetAnnualPageLayout } from './budget-annual-page-layout';
import { BudgetDocumentLinks, ForecastChapterHighlights } from './budget-comparison';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import {
  getSenatoStandardBudgetRows,
  getSenatoStandardBudgetYear,
  SenatoBudgetFlow,
} from './senato-budget-flow';
import {
  senatoCashChapterInScope,
  senatoCashChapterRow,
  senatoCashForecastItems,
} from './senato-cash-chapters';
import { StandardBudgetChapters } from './standard-budget-chapters';
import { StandardBudgetSummary } from './standard-budget';
import { SenatoForecastClosing } from './senato-closing';
import type { SenatoChapter, SenatoSnapshot } from './senato-data';
import {
  centsToEuros,
  getSenatoDocumentSpending,
  matchSenatoChapter,
  normalizeSenatoChapterCode,
  sourcePageUrl,
} from './senato-model';
import { SpendingChart, StandardBudgetChart, type SpendingItem } from './spending-chart';

const groups = [
  { id: 'spesa_corrente', name: 'Spese correnti', color: '#09b8a6' },
  { id: 'spesa_capitale', name: 'Investimenti', color: '#efac13' },
];

function chapterHref(chapter?: SenatoChapter) {
  const source = chapter?.fonte ?? chapter?.fonti_preventivo;
  return sourcePageUrl(source?.url, source?.pagina_pdf ?? source?.pagine_pdf?.[0]);
}

export function SenatoImportedForecast({
  snapshot,
  previous,
  header,
  people,
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
  header?: ReactNode;
  people?: ReactNode;
}) {
  const { payload, referenceYear: year } = snapshot;
  const prior =
    previous?.payload.tipo_documento === 'rendiconto' && previous.referenceYear === year - 1
      ? previous
      : null;
  const total = getSenatoDocumentSpending(payload).gross;
  const budgetUrl = payload.fonti?.find(({ id }) => id === 'preventivo')?.url;
  const priorUrl = prior?.payload.fonti?.find(({ id }) => id === 'rendiconto')?.url;
  function rowsFor(chapters: SenatoChapter[], references: SenatoChapter[], prefix: string) {
    return chapters.map((chapter) => {
      const { denominazione: label } = chapter;
      const reference = matchSenatoChapter(chapter, references);
      const code = normalizeSenatoChapterCode(chapter.codice);
      return {
        code,
        label,
        type: chapter.tipo,
        anchor: `senato-${year}-${prefix}-${code}`,
        before: centsToEuros(reference?.consuntivo_centesimi),
        after: centsToEuros(chapter.previsione_iniziale_centesimi),
        content: (
          <ChapterDisclosure>
            <summary className="flex cursor-pointer items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
              <span className="shrink-0 rounded border border-border px-1 font-mono text-xs">
                {code}
              </span>
              <span>{label}</span>
            </summary>
            <BudgetDocumentLinks
              sources={[
                { label: `Preventivo ${year}`, href: chapterHref(chapter) ?? budgetUrl },
                { label: `Consuntivo ${year - 1}`, href: chapterHref(reference) },
              ]}
            />
          </ChapterDisclosure>
        ),
      };
    });
  }
  const spending = rowsFor(payload.capitoli.spese, prior?.payload.capitoli.spese ?? [], 'spesa');
  const income = rowsFor(
    payload.capitoli.entrate,
    prior?.payload.capitoli.entrate ?? [],
    'entrata',
  );
  const spendingInScope = spending.filter((chapter) =>
    groups.some(({ id }) => id === chapter.type),
  );
  const chart = (kind: 'before' | 'after'): SpendingItem[] =>
    spendingInScope.flatMap((row) => {
      const value = row[kind];
      return value == null
        ? []
        : [{ code: row.code, name: row.label, title: row.type, amount: Math.round(value * 100) }];
    });
  const chartItems = chart('after');
  const cashTotal = getSenatoStandardBudgetYear(payload, year).plannedSpending.cents;
  const cashItems = senatoCashForecastItems(
    chartItems.filter(({ code }) => senatoCashChapterInScope(code, year, false)),
    cashTotal,
  );
  const spendingGroups = [
    ...groups.map(({ id, name }, index) => ({
      id,
      badge: ['I', 'II'][index],
      label: name,
      rows: spending.filter(({ type }) => type === id),
    })),
    {
      id: 'partite',
      badge: 'III',
      label: 'Partite di giro',
      rows: spending.filter(({ type }) => type === 'partita_di_giro'),
    },
  ].filter(({ rows }) => rows.length > 0);
  const primarySpending = spendingGroups
    .map(({ rows, ...group }) => ({
      ...group,
      rows: rows
        .filter(({ code }) => senatoCashChapterInScope(code, year, false))
        .map((row) => senatoCashChapterRow(row, cashItems.length ? row.after : null, null)),
    }))
    .filter(({ rows }) => rows.length > 0);
  const primaryIncome = income
    .filter(({ code }) => senatoCashChapterInScope(code, year, true))
    .map((row) => senatoCashChapterRow(row, row.after, null));
  const priorItems = chart('before');
  const comparableGroups = groups
    .filter(({ id }) => {
      const currentCount = chartItems.filter(({ title }) => title === id).length;
      return (
        currentCount === priorItems.filter(({ title }) => title === id).length &&
        currentCount === prior?.payload.capitoli.spese.filter(({ tipo }) => tipo === id).length
      );
    })
    .map(({ id }) => id);
  const title = prior
    ? `Stanziamenti ${year} e consuntivo ${year - 1} per capitolo`
    : `Stanziamenti ${year} per capitolo`;

  const chapterProps = {
    year,
    beforeLabel: `Consuntivo ${year - 1}`,
    afterLabel: `Stanziamento ${year}`,
    showComparableSubtotal: true,
    requireCompleteGroup: true,
  };
  return (
    <BudgetAnnualPageLayout
      className="senato-budget"
      header={header}
      people={people}
      flows={<SenatoBudgetFlow document={payload} />}
      summary={
        <StandardBudgetSummary
          year={year}
          rows={getSenatoStandardBudgetRows(payload, year, prior?.payload)}
        />
      }
      chart={
        <StandardBudgetChart
          items={cashItems}
          officialTotal={cashTotal}
          groups={groups}
          forecast
          year={year}
          perimeterNote="Previsione iniziale dei titoli I–II. La voce separata dei risparmi da riversare è esposta nel prospetto lordo."
        />
      }
      closing={<SenatoForecastClosing document={payload} year={year} />}
      sources={
        <BudgetDocumentLinks
          sources={[
            { label: `Preventivo ${year} (PDF)`, href: budgetUrl },
            { label: `Consuntivo ${year - 1} (PDF)`, href: priorUrl },
          ]}
        />
      }
      expenses={
        <StandardBudgetChapters
          direction="spese"
          groups={primarySpending}
          groupPrefix={`senato-${year}-cassa-spese`}
          year={year}
          note={
            !cashItems.length && (
              <p className="text-sm text-muted-foreground">
                Il preventivo disponibile attesta gli stanziamenti lordi. Il dettaglio è nel
                prospetto sottostante.
              </p>
            )
          }
        />
      }
      income={
        <StandardBudgetChapters
          direction="entrate"
          groups={
            primaryIncome.length
              ? [{ id: 'entrate', badge: 'E', label: 'Entrate', income: true, rows: primaryIncome }]
              : []
          }
          groupPrefix={`senato-${year}-cassa-entrate`}
          year={year}
        />
      }
      details={
        <details className="camera-budget-panel">
          <summary className="cursor-pointer text-sm font-semibold">
            Stanziamenti lordi{prior ? ` e confronto con il ${year - 1}` : ''}
          </summary>
          <div className="mt-4 grid gap-4">
            <SpendingChart
              officialTotal={total == null ? null : Math.round(total * 100)}
              items={chartItems}
              priorItems={priorItems}
              comparableGroups={comparableGroups}
              groups={groups}
              title="Ripartizione lorda del preventivo"
              titleId={`senato-${year}-gross-spending-chart`}
              forecast
              year={year}
              comparisonNote={
                prior
                  ? `Variazione rispetto al consuntivo ${year - 1} per capitoli con codice, denominazione e titolo corrispondenti.`
                  : undefined
              }
              perimeterNote="Preventivo iniziale dei titoli I–II. Partite di giro escluse."
            />
            <ForecastChapterHighlights chapters={spendingInScope} />
            <section className="grid gap-4" aria-labelledby="annual-forecast-chapters">
              <div>
                <h2 id="annual-forecast-chapters" className="text-lg font-semibold">
                  {title}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Gli stanziamenti sono importi previsti. Lo scostamento è disponibile quando il
                  capitolo ha codice, denominazione e titolo corrispondenti nel rendiconto
                  precedente.
                </p>
              </div>
              <ChapterGrid
                {...chapterProps}
                groups={spendingGroups}
                groupPrefix={`senato-preventivo-${year}`}
                caption={title}
              />
            </section>
            {income.length > 0 && (
              <section className="grid gap-4" aria-labelledby="annual-forecast-income">
                <h2 id="annual-forecast-income" className="text-lg font-semibold">
                  Entrate {year} per capitolo
                </h2>
                <ChapterGrid
                  {...chapterProps}
                  groups={[
                    { id: 'entrate', badge: 'E', label: 'Entrate', income: true, rows: income },
                  ]}
                  groupPrefix={`senato-preventivo-entrate-${year}`}
                  caption={`Entrate del preventivo ${year} per capitolo`}
                />
              </section>
            )}
          </div>
        </details>
      }
    />
  );
}
