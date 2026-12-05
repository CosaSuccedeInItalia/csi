import { money } from './amounts';
import { AnnualBudgetOverview } from './annual-summary';
import {
  BudgetDocumentLinks,
  ForecastBudgetSummary,
  ForecastChapterHighlights,
} from './budget-comparison';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { SenatoBudgetFlow } from './senato-budget-flow';
import { SenatoForecastClosing } from './senato-closing';
import type { SenatoChapter, SenatoSnapshot } from './senato-data';
import {
  centsToEuros,
  getSenatoDocumentSpending,
  matchSenatoChapter,
  normalizeSenatoChapterCode,
  sourcePageUrl,
} from './senato-model';
import { SpendingChart, type SpendingItem } from './spending-chart';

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
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
}) {
  const { payload, referenceYear: year } = snapshot;
  const prior =
    previous?.payload.tipo_documento === 'rendiconto' && previous.referenceYear === year - 1
      ? previous
      : null;
  const priorTotal = prior ? getSenatoDocumentSpending(prior.payload).gross : null;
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

  return (
    <>
      <SenatoBudgetFlow document={payload} />
      <AnnualBudgetOverview
        summary={
          <ForecastBudgetSummary
            year={year}
            before={priorTotal}
            after={total}
            reference={
              priorTotal == null ? (
                `Consuntivo ${year - 1} non disponibile per il confronto.`
              ) : (
                <>
                  Spesa a rendiconto {year - 1} dei titoli I–II · {money(priorTotal)}.
                </>
              )
            }
            description="Importi di previsione. Il totale dei titoli I–II esclude le partite di giro."
          />
        }
        chart={
          <SpendingChart
            officialTotal={total == null ? null : Math.round(total * 100)}
            items={chartItems}
            priorItems={priorItems}
            comparableGroups={comparableGroups}
            groups={groups}
            forecast
            year={year}
            comparisonNote={
              prior
                ? `Variazione rispetto al consuntivo ${year - 1} per capitoli con codice, denominazione e titolo corrispondenti.`
                : undefined
            }
            perimeterNote="Preventivo iniziale dei titoli I–II. Partite di giro escluse."
          />
        }
        closing={<SenatoForecastClosing document={payload} year={year} />}
      />
      <BudgetDocumentLinks
        sources={[
          { label: `Preventivo ${year} (PDF)`, href: budgetUrl },
          { label: `Consuntivo ${year - 1} (PDF)`, href: priorUrl },
        ]}
      />
      <section className="grid gap-4" aria-labelledby="annual-forecast-chapters">
        <div>
          <h2 id="annual-forecast-chapters" className="text-lg font-semibold">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">
            Gli stanziamenti sono importi previsti. Lo scostamento è disponibile quando il capitolo
            ha codice, denominazione e titolo corrispondenti nel rendiconto precedente.
          </p>
        </div>
        <ForecastChapterHighlights chapters={spendingInScope} />
        <ChapterGrid
          year={year}
          groups={[
            ...groups.map(({ id, name }, index) => ({
              id,
              badge: String(index + 1),
              label: name,
              rows: spending.filter(({ type }) => type === id),
            })),
            {
              id: 'partite',
              badge: 'III',
              label: 'Partite di giro',
              rows: spending.filter(({ type }) => type === 'partita_di_giro'),
            },
            { id: 'entrate', badge: 'E', label: 'Entrate', income: true, rows: income },
          ].filter(({ rows }) => rows.length > 0)}
          beforeLabel={`Consuntivo ${year - 1}`}
          afterLabel={`Stanziamento ${year}`}
          groupPrefix={`senato-preventivo-${year}`}
          caption={title}
          showComparableSubtotal
          requireCompleteGroup
        />
      </section>
    </>
  );
}
