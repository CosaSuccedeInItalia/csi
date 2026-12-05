import Link from 'next/link';

import { AnnualVariation } from './annual-variation';
import { money } from './amounts';
import { BudgetClosing, BudgetClosingSection } from './budget-closing';
import { BudgetDocumentLinks, BudgetPageHeader, ForecastBudgetSummary } from './budget-comparison';
import { BudgetFlowCard } from './budget-flow-card';
import { BudgetHistoryTable } from './budget-history-table';
import { BudgetPeopleCard, BudgetPeopleSpending } from './camera-staff';
import { AnnualBudgetOverview } from './annual-summary';
import { QuirinaleChapterGrid, quirinaleChapterGroup } from './quirinale-chapters';
import { QuirinaleGuide, quirinaleSourceHref } from './quirinale-guide';
import { quirinaleStaffSpending } from './quirinale-staff';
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

function History({ entries }: { entries: QuirinaleHistoryEntry[] }) {
  const history = [...entries].sort((a, b) => b.referenceYear - a.referenceYear);
  return (
    <BudgetHistoryTable
      title="Bilancio anno per anno"
      description="Previsioni pubblicate per competenza e cassa. Il consuntivo interno, gli incassi e i pagamenti non sono disponibili; il confronto mostra soltanto il perimetro di spesa preventivato come confrontabile."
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
            Previsione di cassa
          </th>
          <th scope="col" colSpan={2} className="border-s border-border text-center">
            Spesa confrontabile
          </th>
        </tr>
        <tr className="border-t border-border text-xs">
          {['Entrate', 'Spese', 'Entrate', 'Spese', 'Importo', '% su anno prec.'].map(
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
                {euro(entry.payload.plannedRevenueCashCents)}
              </td>
              <td className="text-right">{euro(entry.payload.plannedExpenseCashCents)}</td>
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
            </tr>
          );
        })}
      </tbody>
    </BudgetHistoryTable>
  );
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
    <div className="camera-budget">
      <BudgetPageHeader
        title="Come spende il Quirinale"
        description="Preventivi ufficiali, fonti e dettaglio annuale disponibile."
        guide={<OverviewGuide latest={latest} />}
      />
      <QuirinalePeopleSection snapshot={latestDetail} year={latest.referenceYear} overview />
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
      {history.some(({ payload }) => payload.finalSurplusCents !== null) && (
        <BudgetClosingSection
          id="quirinale-history-surpluses"
          title="Avanzi definitivi citati nelle fonti"
          description="Misure riportate separatamente dalle previsioni annuali. Apri il dettaglio per consultare la fonte puntuale."
        >
          <dl className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
            {[...history]
              .sort((a, b) => b.referenceYear - a.referenceYear)
              .filter(({ payload }) => payload.finalSurplusCents !== null)
              .map((entry) => (
                <div
                  key={entry.referenceYear}
                  className="grid content-start gap-1 bg-card px-4 py-3"
                >
                  <dt className="text-sm font-medium">Avanzo definitivo · {entry.referenceYear}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {euro(entry.payload.finalSurplusCents)}
                  </dd>
                  <dd className="text-sm text-muted-foreground">
                    Valore citato; non sommato al preventivo.
                  </dd>
                  <dd>
                    <Link
                      href={`/economia/quirinale/${entry.referenceYear}`}
                      className="text-xs underline underline-offset-4"
                    >
                      Dettaglio e fonte
                    </Link>
                  </dd>
                </div>
              ))}
          </dl>
        </BudgetClosingSection>
      )}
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

function QuirinaleYearClosing({ snapshot }: { snapshot: QuirinaleYearDetail }) {
  const { payload } = snapshot;
  const outsideMetrics = (payload.outsideChapterItems ?? []).map((item) => ({
    label: `${item.direction === 'spese' ? 'Spesa' : 'Entrata'} fuori capitolo · ${item.title}`,
    cents: item.amountCents,
    status: item.amountCents === null ? 'Competenza non disponibile' : undefined,
    description: [
      'Posta documentata al di fuori della codifica per capitolo.',
      item.plannedCashCents == null ? null : `Cassa prevista ${euro(item.plannedCashCents)}.`,
      item.plannedResidualCents == null
        ? null
        : `Residui previsti ${euro(item.plannedResidualCents)}.`,
      'La competenza non viene sostituita da cassa o residui.',
    ]
      .filter(Boolean)
      .join(' '),
    source: quirinaleSourceHref(item.source),
  }));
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
            Le poste fuori capitolo restano separate e non vengono sommate una seconda volta. Se la
            competenza manca, gli importi di cassa e residui restano nelle rispettive colonne.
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
    ({ direction, amountCents }) => direction === 'spese' && amountCents !== null,
  );
  const palette = ['#09b8a6', '#efac13', '#8581ff', '#64748b', '#e879a8', '#38a3e1'];
  const keyedGroups = new Map<string, SpendingGroup>();
  spending.forEach((chapter) => {
    const { id, label } = quirinaleChapterGroup(chapter);
    if (!keyedGroups.has(id)) {
      keyedGroups.set(id, {
        id,
        name: label,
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
      title: quirinaleChapterGroup(chapter).id,
      amount: chapter.plannedAccrualCents,
    })),
    ...outsideSpending.map((item, index) => ({
      code: `outside-${index}`,
      name: item.title,
      title: 'outside',
      amount: item.amountCents!,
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
      <QuirinalePeopleSection snapshot={snapshot} year={payload.year} />
      <BudgetFlowCard
        description="Previsione di cassa. Il saldo è la differenza aritmetica tra entrate e spese previste, non un consuntivo."
        balanceLabel="Saldo di cassa previsto"
        income={{
          label: 'Entrate previste in cassa',
          cents: payload.plannedRevenueCashCents,
          source: sourceHrefFor(sources, /cassa.*entrate|entrate.*cassa/i),
        }}
        spending={{
          label: 'Pagamenti previsti',
          cents: payload.plannedExpenseCashCents,
          source: sourceHrefFor(sources, /cassa.*spese|spese.*cassa/i),
        }}
        note={
          <>
            <p>
              Previsione di competenza: entrate {euro(payload.plannedRevenueCents)} · spese{' '}
              {euro(payload.plannedExpenseCents)}.
            </p>
            <p>
              La previsione delle entrate in cassa include il fondo iniziale quando è documentato
              nella fonte.
            </p>
            <p>
              Spesa confrontabile nel perimetro indicato:{' '}
              {euro(payload.comparablePlannedExpenseCents)}. Questo importo è distinto dal totale
              generale e non è usato per calcolare uno scostamento.
            </p>
          </>
        }
      />
      <AnnualBudgetOverview
        summary={
          <ForecastBudgetSummary
            year={payload.year}
            before={null}
            after={payload.plannedExpenseCents / 100}
            reference={
              payload.comparablePlannedExpenseCents === null
                ? 'Perimetro di spesa confrontabile non disponibile.'
                : `Spesa confrontabile riportata nel preventivo: ${euro(payload.comparablePlannedExpenseCents)}.`
            }
            description="La previsione complessiva non viene confrontata con un consuntivo: i dati interni di consuntivo e pagamento non sono disponibili."
          />
        }
        chart={
          canRenderSpendingChart ? (
            <SpendingChart
              items={spendingItems}
              priorItems={[]}
              forecast
              year={payload.year}
              groups={spendingGroups}
              title="Ripartizione delle spese"
              measureLabel="Stanziamenti per le spese dell’anno"
              amountLabel="Stanziamento di competenza"
              comparisonNote="Consuntivi interni e pagamenti effettivi non disponibili"
              perimeterNote="Il grafico include i capitoli di spesa documentati e le poste fuori capitolo con competenza disponibile. Le partite di giro restano nel titolo dedicato; il perimetro confrontabile mostrato nella card è distinto dal totale del grafico."
              note={`Totale rappresentato: ${euro(representedSpendingCents)}. Totale ufficiale di competenza: ${euro(payload.plannedExpenseCents)}. Le differenze restano non attribuite.`}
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
        closing={<QuirinaleYearClosing snapshot={snapshot} />}
      />
      {sources.length > 0 && (
        <BudgetDocumentLinks
          sources={sources.map((source) => ({
            label: `${source.label}${source.page === null ? '' : ` · pagina ${source.page}`}`,
            href: quirinaleSourceHref(source),
          }))}
        />
      )}
      <QuirinaleChapterGrid
        year={payload.year}
        chapters={payload.chapters}
        outsideChapterItems={payload.outsideChapterItems}
      />
    </div>
  );
}
