import Link from 'next/link';
import type { ReactNode } from 'react';

import { AnnualVariation } from './annual-variation';
import { money } from './amounts';
import { BudgetHistoryTable } from './budget-history-table';
import { BudgetPageHeader } from './budget-comparison';
import { BudgetPeopleCard } from './camera-staff';
import { AnnualBudgetOverview, BudgetMetricCard } from './annual-summary';
import { QuirinaleChapterExplorer } from './quirinale-chapters';
import { QuirinaleGuide, QuirinaleSourceLink } from './quirinale-guide';
import { SpendingChart, type SpendingGroup, type SpendingItem } from './spending-chart';
import type { QuirinaleHistoryEntry, QuirinaleYearDetail } from './quirinale-contract';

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

function OverviewMetrics({ latest }: { latest: QuirinaleHistoryEntry }) {
  const { payload } = latest;
  return (
    <section aria-labelledby="quirinale-budget-summary" className="grid gap-3">
      <h2 id="quirinale-budget-summary" className="text-base font-semibold">
        Riepilogo del preventivo {payload.year}
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <BudgetPeopleCard title="Entrate previste · competenza">
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {euro(payload.plannedRevenueCents)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Fonte consultata il {displayDate(payload.sourceRetrievedAt)}
          </p>
          <Link
            className="mt-1 inline-block text-sm underline underline-offset-4"
            href={`/economia/quirinale/${payload.year}`}
          >
            Dettaglio annuale
          </Link>
        </BudgetPeopleCard>
        <BudgetPeopleCard title="Spese previste · competenza">
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {euro(payload.plannedExpenseCents)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Fonte consultata il {displayDate(payload.sourceRetrievedAt)}
          </p>
          <Link
            className="mt-1 inline-block text-sm underline underline-offset-4"
            href={`/economia/quirinale/${payload.year}`}
          >
            Dettaglio annuale
          </Link>
        </BudgetPeopleCard>
      </div>
    </section>
  );
}

function History({ entries }: { entries: QuirinaleHistoryEntry[] }) {
  const history = [...entries].sort((a, b) => b.referenceYear - a.referenceYear);
  return (
    <BudgetHistoryTable
      title="Bilancio anno per anno"
      description="Previsioni pubblicate per competenza e cassa. Il confronto delle spese usa solo gli importi preventivi esplicitamente confrontabili; consuntivi e pagamenti non sono disponibili."
    >
      <thead className="border-b border-border bg-muted/50 text-muted-foreground">
        <tr>
          <th scope="col" rowSpan={2} className="text-left">
            Anno
          </th>
          <th scope="col" colSpan={2} className="border-s border-border text-center">
            Previsione in competenza
          </th>
          <th scope="col" colSpan={2} className="border-s border-border text-center">
            Spesa confrontabile
          </th>
          <th scope="col" colSpan={2} className="border-s border-border text-center">
            Previsione di cassa
          </th>
          <th scope="col" rowSpan={2} className="border-s border-border text-right">
            Avanzo definitivo
          </th>
        </tr>
        <tr className="border-t border-border text-xs">
          {['Entrate', 'Spese', 'Importo', '% su anno prec.', 'Entrate', 'Spese'].map(
            (label, index) => (
              <th
                key={`${label}-${index}`}
                scope="col"
                className={`text-right ${index === 0 || index === 2 || index === 4 ? 'border-s border-border' : ''}`}
              >
                {label}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {history.map((entry) => {
          const previous = history.find(
            ({ referenceYear }) => referenceYear === entry.referenceYear - 1,
          );
          return (
            <tr key={entry.referenceYear} className="hover:bg-muted/40">
              <th scope="row" className="text-left">
                <Link
                  href={`/economia/quirinale/${entry.referenceYear}`}
                  className="inline-flex items-center gap-2 font-semibold underline decoration-border underline-offset-4 hover:decoration-current"
                  aria-label={`Apri il bilancio del Quirinale ${entry.referenceYear}`}
                >
                  {entry.referenceYear} <span aria-hidden="true">↗</span>
                </Link>
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  Fonte consultata {displayDate(entry.payload.sourceRetrievedAt)}
                </span>
              </th>
              <td className="whitespace-nowrap text-right font-medium tabular-nums">
                {euro(entry.payload.plannedRevenueCents)}
              </td>
              <td className="whitespace-nowrap text-right font-medium tabular-nums">
                {euro(entry.payload.plannedExpenseCents)}
              </td>
              <td className="whitespace-nowrap text-right font-medium tabular-nums">
                {euro(entry.payload.comparablePlannedExpenseCents)}
              </td>
              <td className="text-right">
                <AnnualVariation
                  year={entry.referenceYear}
                  label="Spesa preventivata confrontabile"
                  current={entry.payload.comparablePlannedExpenseCents}
                  previous={previous?.payload.comparablePlannedExpenseCents ?? null}
                />
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {euro(entry.payload.plannedRevenueCashCents)}
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {euro(entry.payload.plannedExpenseCashCents)}
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {euro(entry.payload.finalSurplusCents)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </BudgetHistoryTable>
  );
}

export function QuirinaleOverview({ history }: { history: QuirinaleHistoryEntry[] }) {
  const latest = [...history].sort((a, b) => b.referenceYear - a.referenceYear)[0];
  if (!latest) return <QuirinaleUnavailable />;
  return (
    <div className="camera-budget">
      <BudgetPageHeader
        title="Come spende il Quirinale"
        description="Preventivi ufficiali, fonti e dettaglio annuale disponibile."
        guide={<OverviewGuide latest={latest} />}
      />
      <OverviewMetrics latest={latest} />
      {history.length > 1 && (
        <details className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer font-semibold">Storico delle rilevazioni</summary>
          <ul className="mt-2 divide-y divide-border">
            {history.map((entry) => (
              <li
                key={`${entry.referenceYear}-${entry.importedAt}`}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
              >
                <strong className="tabular-nums">{entry.referenceYear}</strong>
                <span className="text-muted-foreground">
                  Fonte consultata {displayDate(entry.payload.sourceRetrievedAt)}
                </span>
                <span className="text-muted-foreground">
                  Importato{' '}
                  {new Intl.DateTimeFormat('it-IT', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                    timeZone: 'Europe/Rome',
                  }).format(new Date(entry.importedAt))}
                </span>
                <Link
                  className="underline underline-offset-4"
                  href={`/economia/quirinale/${entry.referenceYear}`}
                >
                  Bilancio annuale
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      <History entries={history} />
    </div>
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

function DetailMetric({
  title,
  amount,
  description,
  tone,
  icon,
  children,
}: {
  title: string;
  amount: number | null;
  description: string;
  tone: 'violet' | 'blue' | 'green';
  icon: 'budget' | 'paid' | 'change';
  children?: ReactNode;
}) {
  return (
    <BudgetMetricCard
      label={title}
      value={euro(amount)}
      tone={tone}
      icon={icon}
      trend={[]}
      ratio={null}
      caption={description}
    >
      {children}
    </BudgetMetricCard>
  );
}

export function QuirinaleAnnualDetail({ snapshot }: { snapshot: QuirinaleYearDetail }) {
  const { payload } = snapshot;
  const sources = [...payload.sources];
  if (
    payload.finalSurplusSource &&
    !sources.some(({ url }) => url === payload.finalSurplusSource?.url)
  )
    sources.push(payload.finalSurplusSource);
  const spending = payload.chapters.filter(({ direction }) => direction === 'spese');
  const outsideSpending = (payload.outsideChapterItems ?? []).filter(
    ({ direction }) => direction === 'spese',
  );
  const groupKey = (chapter: (typeof spending)[number]) =>
    chapter.titleNumber === null || chapter.categoryNumber === null
      ? 'other'
      : `title-${chapter.titleNumber}-category-${chapter.categoryNumber}`;
  const palette = ['#09b8a6', '#efac13', '#8581ff', '#64748b', '#e879a8', '#38a3e1'];
  const keyedGroups = new Map<string, SpendingGroup>();
  spending.forEach((chapter) => {
    const id = groupKey(chapter);
    if (!keyedGroups.has(id)) {
      keyedGroups.set(id, {
        id,
        name:
          id === 'other'
            ? 'Altri capitoli'
            : `Titolo ${chapter.titleNumber} · categoria ${chapter.categoryNumber}`,
        color: palette[keyedGroups.size % palette.length],
      });
    }
  });
  if (outsideSpending.length > 0) {
    keyedGroups.set('outside', {
      id: 'outside',
      name: 'Voci documentate fuori capitolo',
      color: '#64748b',
    });
  }
  const spendingGroups = [...keyedGroups.values()];
  const spendingItems: SpendingItem[] = [
    ...spending.map((chapter) => ({
      code: chapter.code,
      name: chapter.shortTitle,
      title: groupKey(chapter),
      amount: chapter.plannedAccrualCents,
    })),
    ...outsideSpending.map((item, index) => ({
      code: `outside-${index}`,
      name: item.title,
      title: 'outside',
      amount: item.amountCents,
    })),
  ];
  const representedSpendingCents = spendingItems.reduce((sum, item) => sum + item.amount, 0);
  const canRenderSpendingChart =
    spendingItems.every(({ amount }) => amount >= 0) &&
    Number.isSafeInteger(representedSpendingCents);
  return (
    <div className="camera-budget">
      <BudgetPageHeader
        title={`Bilancio ${payload.year} del Quirinale`}
        description="Previsioni di competenza, cassa e residui riportate secondo le fonti disponibili."
        context={`Fonte consultata il ${displayDate(payload.sourceRetrievedAt)} · importato ${new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' }).format(new Date(snapshot.importedAt))}`}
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
      <AnnualBudgetOverview
        summary={
          <section
            aria-label={`Riepilogo del bilancio ${payload.year}`}
            className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr"
          >
            <DetailMetric
              title="Entrate previste · competenza"
              amount={payload.plannedRevenueCents}
              description="Importo pubblicato nel preventivo."
              tone="violet"
              icon="budget"
            >
              <span className="text-xs text-muted-foreground">
                Cassa · {euro(payload.plannedRevenueCashCents)}
              </span>
            </DetailMetric>
            <DetailMetric
              title="Spese previste · competenza"
              amount={payload.plannedExpenseCents}
              description="Importo pubblicato nel preventivo."
              tone="blue"
              icon="budget"
            >
              <div className="grid gap-1 text-xs text-muted-foreground">
                <span>Cassa · {euro(payload.plannedExpenseCashCents)}</span>
                <span>Confrontabile · {euro(payload.comparablePlannedExpenseCents)}</span>
              </div>
            </DetailMetric>
            <DetailMetric
              title="Avanzo definitivo"
              amount={payload.finalSurplusCents}
              description="Misura separata, non sommata al preventivo."
              tone="green"
              icon="paid"
            >
              {payload.finalSurplusSource ? (
                <span className="text-xs">
                  <QuirinaleSourceLink source={payload.finalSurplusSource}>
                    Fonte dell’avanzo
                  </QuirinaleSourceLink>
                </span>
              ) : payload.finalSurplusCents !== null ? (
                <span className="text-xs text-muted-foreground">
                  Fonte puntuale non disponibile
                </span>
              ) : null}
            </DetailMetric>
          </section>
        }
        chart={
          canRenderSpendingChart ? (
            <SpendingChart
              items={spendingItems}
              priorItems={[]}
              forecast
              year={payload.year}
              groups={spendingGroups}
              title="Ripartizione delle spese previste"
              measureLabel="Spesa prevista per competenza"
              amountLabel="Importo"
              comparisonNote="Confronti consuntivi non disponibili"
              perimeterNote="Il grafico usa esclusivamente i capitoli e le voci fuori capitolo documentati nella tabella."
              note={`Totale rappresentato: ${euro(representedSpendingCents)}. Totale ufficiale di competenza: ${euro(payload.plannedExpenseCents)}. Eventuali differenze non sono attribuite a capitoli non documentati.`}
            />
          ) : (
            <section className="camera-budget-panel" role="status">
              <h2 className="text-base font-semibold">Ripartizione delle spese previste</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Il grafico radiale non è disponibile perché le voci documentate contengono importi
                negativi o un totale fuori intervallo. La tabella per capitolo conserva i valori
                originali.
              </p>
            </section>
          )
        }
        closing={null}
      />
      <section className="camera-budget-panel" role="note">
        <h2 className="text-base font-semibold">Disponibilità dei dati</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          I consuntivi interni, gli incassi e le somme effettivamente pagate non sono stati trovati.
          Non vengono calcolati scostamenti tra preventivo e consuntivo.
        </p>
        {payload.finalSurplusCents !== null && payload.finalSurplusSource && (
          <p className="mt-2 text-sm">
            Fonte dell’avanzo definitivo:{' '}
            <QuirinaleSourceLink source={payload.finalSurplusSource} />
          </p>
        )}
      </section>
      <QuirinaleChapterExplorer
        chapters={payload.chapters}
        outsideChapterItems={payload.outsideChapterItems}
      />
      {sources.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">Fonti del bilancio</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {sources.map((source) => (
              <li
                key={`${source.url}-${source.page ?? ''}`}
                className="camera-budget-panel text-sm"
              >
                <QuirinaleSourceLink source={source} />
                {source.page !== null && (
                  <span className="ms-2 text-muted-foreground">Pagina {source.page}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
