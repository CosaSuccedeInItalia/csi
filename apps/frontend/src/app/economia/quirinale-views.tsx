import { money } from './amounts';
import { BudgetClosing } from './budget-closing';
import {
  BudgetAnnualPageLayout,
  BudgetInstitutionOverviewLayout,
} from './budget-annual-page-layout';
import { BudgetDocumentLinks, BudgetPageHeader } from './budget-comparison';
import { BudgetFlowCard } from './budget-flow-card';
import { BudgetPeopleCard, BudgetPeopleSpending } from './camera-staff';
import { QuirinaleChapterGrid, quirinaleChapterGroup } from './quirinale-chapters';
import { QuirinaleGuide, quirinaleSourceHref } from './quirinale-guide';
import { quirinaleStaffSpending } from './quirinale-staff';
import { StandardBudgetChart, type SpendingGroup, type SpendingItem } from './spending-chart';
import type {
  QuirinaleHistoryEntry,
  QuirinaleYearDetail,
  QuirinaleYearSummary,
} from './quirinale-contract';
import { StandardBudgetHistory, StandardBudgetSummary, undisclosed } from './standard-budget';

const dateOnly = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'UTC' });
const euro = (cents: number | null) => money(cents === null ? null : cents / 100);

function displayDate(value: string) {
  return dateOnly.format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

function OverviewGuide({ latest }: { latest: QuirinaleHistoryEntry }) {
  return (
    <QuirinaleGuide
      importedAt={latest.importedAt}
      sources={[
        {
          label: 'Archivio ufficiale dei bilanci del Quirinale',
          url: 'https://www.quirinale.it/it/pagine/archivio-bilanci-10',
          page: null,
        },
      ]}
      evidence={`Fonte consultata il ${displayDate(latest.payload.sourceRetrievedAt)}.`}
    />
  );
}

function QuirinalePeopleSection({
  snapshot,
  year,
  overview = false,
}: {
  snapshot: QuirinaleYearDetail | null;
  year: number;
  overview?: boolean;
}) {
  const { personnel, pensions } = quirinaleStaffSpending(snapshot);
  return (
    <section aria-labelledby="quirinale-people-title" className="grid gap-3">
      <h2 id="quirinale-people-title" className={overview ? 'text-base font-semibold' : 'sr-only'}>
        Spese per il personale e trattamenti di quiescenza
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <BudgetPeopleCard title="Personale">
          <BudgetPeopleSpending
            label={`Stanziamenti di competenza · ${year}`}
            rows={personnel}
            separated={false}
          />
        </BudgetPeopleCard>
        <BudgetPeopleCard title="Trattamenti di quiescenza">
          <BudgetPeopleSpending
            label={`Stanziamento di competenza · ${year}`}
            rows={pensions}
            separated={false}
          />
        </BudgetPeopleCard>
      </div>
    </section>
  );
}

function standardYear(payload: QuirinaleYearSummary) {
  return {
    year: payload.year,
    href: `/economia/quirinale/${payload.year}`,
    plannedSpending: {
      cents: payload.operatingCashExpenseCents ?? null,
      source:
        payload.operatingCashExpenseSource &&
        quirinaleSourceHref(payload.operatingCashExpenseSource),
    },
    paid: undisclosed,
  };
}

export function QuirinaleOverview({
  history,
  latestDetail,
}: {
  history: QuirinaleHistoryEntry[];
  latestDetail: QuirinaleYearDetail | null;
}) {
  const latest = [...history].sort((a, b) => b.referenceYear - a.referenceYear)[0];
  if (!latest) return <QuirinaleUnavailable />;
  return (
    <BudgetInstitutionOverviewLayout
      header={
        <BudgetPageHeader
          title="Come spende il Quirinale"
          description="Spesa prevista, pagamenti effettivi e fonti ufficiali."
          guide={<OverviewGuide latest={latest} />}
        />
      }
      people={
        <QuirinalePeopleSection snapshot={latestDetail} year={latest.referenceYear} overview />
      }
      table={<StandardBudgetHistory rows={history.map(({ payload }) => standardYear(payload))} />}
    />
  );
}

export function QuirinaleUnavailable() {
  return (
    <section className="camera-budget-panel" role="status" aria-labelledby="quirinale-empty-title">
      <h1 id="quirinale-empty-title">Bilancio del Quirinale</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        I dati non sono disponibili in questa sessione di anteprima.
      </p>
    </section>
  );
}

function QuirinaleYearClosing({ snapshot }: { snapshot: QuirinaleYearDetail }) {
  const { payload } = snapshot;
  const outsideMetrics = (payload.outsideChapterItems ?? []).map((item) => {
    const isOpeningCash =
      item.direction === 'entrate' && /fondo iniziale|liquidità all’inizio/i.test(item.title);
    return {
      label: `${item.direction === 'spese' ? 'Spesa' : 'Entrata'} fuori capitolo · ${item.title}`,
      cents: isOpeningCash ? item.plannedCashCents : item.amountCents,
      status: isOpeningCash
        ? 'Fondo iniziale di cassa'
        : item.amountCents === null
          ? 'Competenza non disponibile'
          : 'Previsione di competenza',
      description: [
        'Posta documentata al di fuori della codifica per capitolo.',
        isOpeningCash || item.plannedCashCents == null
          ? null
          : `Cassa prevista ${euro(item.plannedCashCents)}.`,
        item.plannedResidualCents == null
          ? null
          : `Residui previsti ${euro(item.plannedResidualCents)}.`,
      ]
        .filter(Boolean)
        .join(' '),
      source: quirinaleSourceHref(item.source),
    };
  });
  const metrics = [
    {
      label: 'Avanzo definitivo citato',
      cents: payload.finalSurplusCents,
      status:
        payload.finalSurplusCents === null
          ? 'Dato non disponibile nelle fonti acquisite'
          : undefined,
      description: 'Misura definitiva citata separatamente dal preventivo dell’esercizio.',
      source: payload.finalSurplusSource
        ? quirinaleSourceHref(payload.finalSurplusSource)
        : undefined,
    },
    ...outsideMetrics,
  ];

  return (
    <BudgetClosing
      title={`Quadro del preventivo ${payload.year}`}
      description="Risorse riportate e altre poste che il preventivo espone fuori capitolo."
      metrics={metrics}
      note={
        <>
          <p>
            Totali generali di competenza del preventivo: {euro(payload.plannedRevenueCents)} in
            entrata e {euro(payload.plannedExpenseCents)} in spesa. Comprendono anche le risorse
            riportate e le poste contabili escluse dal saldo di cassa dell’anno.
          </p>
          <p>
            Consuntivo interno, incassi e pagamenti effettivi non sono disponibili; non viene
            calcolato uno scostamento dal consuntivo.
          </p>
        </>
      }
    />
  );
}

function sourceHrefFor(sources: QuirinaleYearDetail['payload']['sources'], pattern: RegExp) {
  const source = sources.find(({ label }) => pattern.test(label));
  return source ? quirinaleSourceHref(source) : null;
}

export function QuirinaleAnnualDetail({
  snapshot,
  history,
}: {
  snapshot: QuirinaleYearDetail;
  history: QuirinaleHistoryEntry[];
}) {
  const { payload } = snapshot;
  const { year } = payload;
  const sources = [...payload.sources];
  if (
    payload.finalSurplusSource &&
    !sources.some(({ url }) => url === payload.finalSurplusSource?.url)
  )
    sources.push(payload.finalSurplusSource);
  const documents = sources.filter(({ label }) => /^Bilancio di previsione$/.test(label));
  const standard = standardYear(payload);
  const rows = [
    ...history
      .filter(({ referenceYear }) => referenceYear !== year)
      .map(({ payload }) => standardYear(payload)),
    standard,
  ];
  const expenseSource =
    standard.plannedSpending.source ??
    sourceHrefFor(sources, /cassa.*spese|spese.*cassa/i) ??
    sourceHrefFor(sources, /^Bilancio di previsione$/);
  const revenueSource =
    (payload.operatingCashRevenueSource &&
      quirinaleSourceHref(payload.operatingCashRevenueSource)) ??
    sourceHrefFor(sources, /cassa.*entrate|entrate.*cassa/i) ??
    sourceHrefFor(sources, /^Bilancio di previsione$/);
  const groups = new Map<string, SpendingGroup>();
  const items = payload.chapters.flatMap((chapter): SpendingItem[] => {
    if (
      chapter.direction !== 'spese' ||
      (chapter.titleNumber !== 1 && chapter.titleNumber !== 2) ||
      chapter.plannedCashCents == null
    )
      return [];
    const { id, label } = quirinaleChapterGroup(chapter);
    groups.set(id, { id, name: label, color: chapter.titleNumber === 1 ? '#09b8a6' : '#efac13' });
    return [
      { code: chapter.code, name: chapter.shortTitle, title: id, amount: chapter.plannedCashCents },
    ];
  });
  const categoryOnly =
    items.reduce((sum, item) => sum + item.amount, 0) !== standard.plannedSpending.cents &&
    payload.operatingCashSpendingTitles != null;
  const officialGroups = [
    { id: 'I', name: 'Spese correnti', color: '#09b8a6' },
    { id: 'II', name: 'Spese in conto capitale', color: '#efac13' },
  ] as const;
  const chartItems =
    categoryOnly && payload.operatingCashSpendingTitles
      ? officialGroups.map(({ id }) => ({
          code: id,
          name: 'Totale del titolo',
          title: id,
          amount: payload.operatingCashSpendingTitles![id],
        }))
      : items;

  return (
    <BudgetAnnualPageLayout
      header={
        <BudgetPageHeader
          title={`Bilancio ${year} del Quirinale`}
          description={`Preventivo ${year} · Il consuntivo non è disponibile.`}
          backHref="/economia/quirinale"
          guide={
            <QuirinaleGuide
              importedAt={snapshot.importedAt}
              sources={sources}
              evidence={payload.evidence}
              notes={payload.notes}
              limits={payload.limits}
            />
          }
        />
      }
      people={<QuirinalePeopleSection snapshot={snapshot} year={year} />}
      flows={
        <BudgetFlowCard
          forecast={{
            income: { cents: payload.operatingCashRevenueCents ?? null, source: revenueSource },
            spending: { ...standard.plannedSpending, source: expenseSource },
          }}
          actual={{ income: undisclosed, spending: undisclosed }}
          note={
            <a className="underline underline-offset-4" href="#chiusura-anno">
              Risorse di partenza e quadro del preventivo
            </a>
          }
        />
      }
      summary={<StandardBudgetSummary year={year} rows={rows} />}
      chart={
        <StandardBudgetChart
          year={year}
          forecast
          officialTotal={standard.plannedSpending.cents}
          items={chartItems}
          groups={categoryOnly ? officialGroups : [...groups.values()]}
          categoryOnly={categoryOnly}
          perimeterNote="Previsione iniziale di cassa dei titoli I–II. Partite di giro, anticipazioni e quote rinviate escluse."
        />
      }
      closing={<QuirinaleYearClosing snapshot={snapshot} />}
      sources={
        <BudgetDocumentLinks
          sources={documents.map((source) => ({
            label: `Preventivo ${year} (PDF)`,
            href: quirinaleSourceHref(source),
          }))}
        />
      }
      expenses={
        <QuirinaleChapterGrid
          direction="spese"
          year={year}
          chapters={payload.chapters}
          outsideChapterItems={payload.outsideChapterItems}
          publishedTitles={payload.operatingCashSpendingTitles}
        />
      }
      income={
        <QuirinaleChapterGrid
          direction="entrate"
          year={year}
          chapters={payload.chapters}
          outsideChapterItems={payload.outsideChapterItems}
          publishedTitles={payload.operatingCashRevenueTitles}
        />
      }
    />
  );
}
