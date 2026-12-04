import Link from 'next/link';
import type { ReactNode } from 'react';

import { BudgetMetricCard } from './annual-summary';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { BudgetHistoryTable } from './budget-history-table';
import { BudgetPeopleCard } from './camera-staff';
import { SpendingChart, type SpendingGroup, type SpendingItem } from './spending-chart';
import type {
  SenatoArticle,
  SenatoChapter,
  SenatoDocument,
  SenatoHistoryEntry,
  SenatoPageSource,
  SenatoSnapshot,
} from './senato-data';
import {
  articleAssociationLabel,
  euroDifferenceFromCents,
  euroFromCents,
  formatDate,
  formatEuroAmount,
  getSenatoReviewNotes,
  getSenatoYearTotals,
  isComparableWithPrevious,
  parseEuroAmount,
  percentageDifference,
  sourcePageUrl,
} from './senato-model';

export function SenatoUnavailable() {
  return (
    <section className="camera-budget-panel" role="status" aria-labelledby="senato-empty-title">
      <h1 id="senato-empty-title">Bilancio del Senato</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        I dati del Senato non sono disponibili in questa sessione. Quando una raccolta sarà attiva,
        qui troverai preventivi, consuntivi, fonti e dettaglio annuale.
      </p>
    </section>
  );
}

function ExternalSource({
  source,
  children,
}: {
  source?: SenatoPageSource | null;
  children: React.ReactNode;
}) {
  const href = sourcePageUrl(source?.url, source?.pagina_pdf);
  if (!href) return null;
  return (
    <a className="senato-source-link" href={href} target="_blank" rel="noreferrer">
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}

function SourceLinks({ chapter }: { chapter: SenatoChapter }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <ExternalSource source={chapter.fonti_preventivo}>Fonte preventivo</ExternalSource>
      <ExternalSource source={chapter.fonte}>Fonte rendiconto</ExternalSource>
    </div>
  );
}

const senatoSpendingGroups: readonly SpendingGroup[] = [
  { id: 'spesa_corrente', name: 'Spesa corrente', color: '#09b8a6' },
  { id: 'spesa_capitale', name: 'Spesa in conto capitale', color: '#efac13' },
];

function spendingItems(snapshot: SenatoSnapshot, measure: 'final' | 'actual'): SpendingItem[] {
  return snapshot.payload.capitoli.spese.flatMap((chapter) => {
    if (chapter.tipo !== 'spesa_corrente' && chapter.tipo !== 'spesa_capitale') return [];
    const cents =
      measure === 'actual' ? chapter.consuntivo_centesimi : chapter.previsione_definitiva_centesimi;
    return cents == null
      ? []
      : [{ code: chapter.codice, name: chapter.denominazione, title: chapter.tipo, amount: cents }];
  });
}

export function SenatoYearSummary({
  snapshot,
  history = [snapshot],
  previous,
}: {
  snapshot: SenatoSnapshot;
  history?: SenatoSnapshot[];
  previous?: SenatoSnapshot | null;
}) {
  const totals = getSenatoYearTotals(snapshot.payload);
  const measure = totals.actual == null ? 'final' : 'actual';
  const chartItems = spendingItems(snapshot, measure);
  const comparablePrevious =
    previous != null && isComparableWithPrevious(snapshot, previous) ? previous : null;
  const priorItems = comparablePrevious ? spendingItems(comparablePrevious, measure) : [];
  const observations = [...history]
    .filter((entry) => entry.referenceYear <= snapshot.referenceYear)
    .sort((a, b) => a.referenceYear - b.referenceYear);
  const trend = (key: 'initial' | 'final' | 'actual' | 'paidTotal') =>
    observations.flatMap((entry) => {
      const value = getSenatoYearTotals(entry.payload)[key];
      return value == null ? [] : [{ year: entry.referenceYear, value }];
    });
  const paidTone = totals.paidTotal == null ? null : 'green';

  return (
    <section className="grid gap-3" aria-labelledby="senato-year-summary">
      <div className="grid gap-1">
        <h2 id="senato-year-summary" className="text-lg font-semibold">
          Spese {snapshot.referenceYear}
        </h2>
        <p className="text-sm text-muted-foreground">
          Le tre misure coprono i capitoli di spesa corrente e in conto capitale; le partite di giro
          restano distinte.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]">
        <section
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-1 xl:auto-rows-fr"
          aria-label={`Riepilogo delle spese del ${snapshot.referenceYear}`}
        >
          <BudgetMetricCard
            label="Previsione iniziale · titoli I–II"
            value={euroFromCents(totals.initial)}
            tone="violet"
            icon="budget"
            trend={trend('initial')}
            ratio={null}
            caption="Capitoli di spesa corrente e in conto capitale."
          />
          <BudgetMetricCard
            label="Previsione definitiva · titoli I–II"
            value={euroFromCents(totals.final)}
            tone="blue"
            icon="budget"
            trend={trend('final')}
            ratio={null}
            caption="Capitoli di spesa corrente e in conto capitale."
          />
          <BudgetMetricCard
            label="Consuntivo · titoli I–II"
            value={euroFromCents(totals.actual)}
            tone="green"
            icon="paid"
            trend={trend('actual')}
            ratio={null}
            caption="Somma dei consuntivi disponibili nello stesso perimetro."
          />
          {totals.paidTotal != null && paidTone && (
            <BudgetMetricCard
              label="Somme effettivamente erogate"
              value={euroFromCents(totals.paidTotal)}
              tone={paidTone}
              icon="paid"
              trend={trend('paidTotal')}
              ratio={null}
              caption="Quadratura generale pubblicata · perimetro distinto dai titoli I–II."
            />
          )}
        </section>
        {chartItems.length ? (
          <SpendingChart
            items={chartItems}
            priorItems={priorItems}
            forecast={measure === 'final'}
            year={snapshot.referenceYear}
            groups={senatoSpendingGroups}
            title="Ripartizione per categoria di spesa"
            titleId={`senato-spending-chart-${snapshot.referenceYear}`}
            measureLabel={measure === 'actual' ? 'Consuntivo' : 'Previsione definitiva'}
            amountLabel={measure === 'actual' ? 'Importo consuntivo' : 'Previsione definitiva'}
            comparisonNote={
              comparablePrevious
                ? `Confronto con il ${comparablePrevious.referenceYear}: criteri e capitoli risultano confrontabili.`
                : 'Confronto anno su anno non mostrato: manca un anno precedente omogeneo con criteri, capitoli e importi disponibili.'
            }
            perimeterNote="Perimetro dei titoli I–II. Le partite di giro e gli importi mancanti restano fuori da questa ripartizione."
            note={
              chartItems.length ===
              snapshot.payload.capitoli.spese.filter(
                ({ tipo }) => tipo === 'spesa_corrente' || tipo === 'spesa_capitale',
              ).length
                ? undefined
                : 'Il grafico mostra solo capitoli con importo pubblicato; le misure mancanti non sono incluse.'
            }
          />
        ) : (
          <p className="camera-budget-panel" role="status">
            Ripartizione non disponibile: la raccolta non riporta importi per i capitoli di spesa.
          </p>
        )}
      </div>
    </section>
  );
}

function chapterRow(chapter: SenatoChapter, year: number) {
  return {
    code: `${chapter.tipo}-${chapter.codice}`,
    anchor: `senato-capitolo-${year}-${chapter.tipo}-${chapter.codice}`,
    label: chapter.denominazione,
    before:
      chapter.previsione_iniziale_centesimi == null
        ? null
        : chapter.previsione_iniziale_centesimi / 100,
    after:
      chapter.previsione_definitiva_centesimi == null
        ? null
        : chapter.previsione_definitiva_centesimi / 100,
    content: (
      <ChapterDisclosure>
        <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-muted-foreground group-open:rotate-90"
          >
            ›
          </span>
          <span className="shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
            {chapter.codice}
          </span>
          <span className="min-w-0">
            <span className="block wrap-break-word font-medium">{chapter.denominazione}</span>
            <span className="block text-xs text-muted-foreground">
              {chapter.tipo.replaceAll('_', ' ')}
            </span>
          </span>
        </summary>
        <div className="mt-1 grid gap-2 rounded-md border border-border bg-background/60 p-2">
          {chapter.spiegazione && (
            <p className="text-sm text-muted-foreground">{chapter.spiegazione}</p>
          )}
          <SourceLinks chapter={chapter} />
        </div>
      </ChapterDisclosure>
    ),
    expandedContent: (
      <div className="flex flex-wrap items-baseline justify-between gap-2 p-2">
        <span className="text-muted-foreground">Consuntivo del capitolo · {year}</span>
        <span className="font-semibold tabular-nums">
          {euroFromCents(chapter.consuntivo_centesimi)}
        </span>
      </div>
    ),
  };
}

function SenatoChapterGrid({ snapshot }: { snapshot: SenatoSnapshot }) {
  const { entrate, spese } = snapshot.payload.capitoli;
  const current = spese.filter((chapter) => chapter.tipo === 'spesa_corrente');
  const capital = spese.filter((chapter) => chapter.tipo === 'spesa_capitale');
  const giro = spese.filter((chapter) => chapter.tipo === 'partita_di_giro');
  const other = spese.filter(
    (chapter) =>
      chapter.tipo !== 'spesa_corrente' &&
      chapter.tipo !== 'spesa_capitale' &&
      chapter.tipo !== 'partita_di_giro',
  );
  const groups = [
    { id: 'corrente', label: 'Spese correnti', chapters: current },
    { id: 'capitale', label: 'Spese in conto capitale', chapters: capital },
    { id: 'altre-spese', label: 'Altre spese', chapters: other },
    { id: 'giro', label: 'Partite di giro', chapters: giro },
    { id: 'entrate', label: 'Entrate', chapters: entrate },
  ].filter(({ chapters }) => chapters.length > 0);

  return (
    <section className="grid gap-4" aria-labelledby="senato-expenses">
      <div className="grid gap-1">
        <h2 id="senato-expenses" className="text-lg font-semibold">
          Capitoli e sottovoci
        </h2>
        <p className="text-sm text-muted-foreground">
          Il confronto per capitolo riguarda la previsione iniziale e quella definitiva. Il
          consuntivo è mostrato separatamente nei dettagli; valori mancanti restano non disponibili.
        </p>
      </div>
      <ChapterGrid
        year={snapshot.referenceYear}
        beforeLabel="Previsione iniziale"
        afterLabel="Previsione definitiva"
        groupPrefix={`senato-${snapshot.referenceYear}`}
        caption={`Previsioni iniziale e definitiva per capitolo, Senato ${snapshot.referenceYear}`}
        requireCompleteGroup
        groups={groups.map(({ id, label, chapters }) => ({
          id,
          label,
          rows: chapters.map((chapter) => chapterRow(chapter, snapshot.referenceYear)),
        }))}
      />
    </section>
  );
}

function ArticlesSection({ payload }: { payload: SenatoDocument }) {
  const articles = payload.articoli ?? [];
  const suspended = payload.associazioni_sospese ?? [];
  const unassociated = articles.filter((article) =>
    article.associazione?.includes('non_individuata'),
  );
  const ambiguous = payload.righe_ambigue_estrazione ?? [];
  const unassociatedBudget = payload.righe_preventivo_non_associate ?? [];

  if (!articles.length && !suspended.length && !ambiguous.length && !unassociatedBudget.length) {
    return <p className="text-sm text-muted-foreground">Dettaglio per articolo non disponibile.</p>;
  }

  return (
    <div className="grid gap-3">
      {articles.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Voci del rendiconto e stato dell’associazione <span>({articles.length})</span>
          </summary>
          <div className="senato-table-wrap mt-3">
            <table className="senato-table senato-article-table">
              <thead>
                <tr>
                  <th scope="col">Voce del rendiconto</th>
                  <th scope="col">Preventivo iniziale</th>
                  <th scope="col">Previsione definitiva</th>
                  <th scope="col">Consuntivo</th>
                  <th scope="col">Confronto</th>
                  <th scope="col">Fonti</th>
                </tr>
              </thead>
              <tbody>
                {articles.map((article) => (
                  <ArticleRow
                    key={`${article.codice_rendiconto}-${article.codice_preventivo ?? 'n/a'}`}
                    article={article}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {suspended.length > 0 && (
        <details className="senato-disclosure" open>
          <summary>
            Confronti sospesi <span>({suspended.length})</span>
          </summary>
          <ul className="senato-suspended-list">
            {suspended.map((item) => (
              <li key={`${item.codice_preventivo}-${item.codice_rendiconto}`}>
                <div className="senato-suspended-title">
                  <strong>{item.codice_preventivo}</strong>
                  <span aria-hidden="true">↔</span>
                  <strong>{item.codice_rendiconto}</strong>
                </div>
                <p>
                  {item.denominazione_preventivo} · {item.denominazione_rendiconto}
                </p>
                <p className="text-sm text-muted-foreground">{item.motivo}</p>
                <div className="flex flex-wrap gap-3 text-xs">
                  <ExternalSource source={item.fonte_preventivo}>Pagina preventivo</ExternalSource>
                  <ExternalSource source={item.fonte_rendiconto}>Pagina rendiconto</ExternalSource>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {unassociated.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {unassociated.length} voci del rendiconto non hanno un’associazione verificata al
          preventivo; i relativi importi non sono usati per calcolare scostamenti.
        </p>
      )}
      {ambiguous.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Righe con estrazione ambigua <span>({ambiguous.length})</span>
          </summary>
          <ul className="grid gap-2 pt-3 text-sm">
            {ambiguous.map((row, index) => (
              <li key={`${row.codice_originale ?? 'riga'}-${index}`}>
                <strong>{row.codice_originale ?? 'Riga senza codice'}</strong>
                {row.pagina_pdf && <> · pagina {row.pagina_pdf}</>}
                {row.esito && <> · {row.esito}</>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {unassociatedBudget.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Righe di preventivo non associate <span>({unassociatedBudget.length})</span>
          </summary>
          <p className="pt-3 text-sm text-muted-foreground">
            Queste righe restano escluse dai confronti automatici.
          </p>
        </details>
      )}
    </div>
  );
}

function ArticleRow({ article }: { article: SenatoArticle }) {
  const suspended = article.associazione?.includes('sospesa') ?? false;
  const unassigned = article.associazione?.includes('non_individuata') ?? false;
  const canCompare =
    !suspended &&
    !unassigned &&
    article.previsione_definitiva_centesimi != null &&
    article.consuntivo_centesimi != null;
  const delta = canCompare
    ? article.consuntivo_centesimi! - article.previsione_definitiva_centesimi!
    : null;
  const percent = canCompare
    ? percentageDifference(article.consuntivo_centesimi!, article.previsione_definitiva_centesimi!)
    : null;
  return (
    <tr>
      <th scope="row">
        <span className="senato-code">{article.codice_rendiconto}</span>
        <span className="block">{article.denominazione}</span>
        {article.codice_preventivo && (
          <span className="senato-muted-line">Preventivo {article.codice_preventivo}</span>
        )}
      </th>
      <td>{euroFromCents(article.previsione_iniziale_centesimi)}</td>
      <td>{euroFromCents(article.previsione_definitiva_centesimi)}</td>
      <td>{euroFromCents(article.consuntivo_centesimi)}</td>
      <td>
        {canCompare ? (
          <>
            {euroDifferenceFromCents(delta!)}
            {percent ? <span className="senato-muted-line">{percent}</span> : null}
          </>
        ) : article.associazione ? (
          articleAssociationLabel(article.associazione)
        ) : (
          'Non calcolabile'
        )}
      </td>
      <td>
        <div className="grid justify-items-start gap-1">
          <ExternalSource source={article.fonte_preventivo}>Preventivo</ExternalSource>
          <ExternalSource source={article.fonte_rendiconto}>Rendiconto</ExternalSource>
        </div>
      </td>
    </tr>
  );
}

function SenatoReviewNotes({ payload }: { payload: SenatoDocument }) {
  const notes = getSenatoReviewNotes(payload);
  if (!payload.stato && notes.length === 0) return null;
  return (
    <section className="senato-review-note" aria-label="Stato e limiti della raccolta">
      {payload.stato && (
        <p>
          <strong>Stato della raccolta:</strong> {payload.stato.replaceAll('_', ' ')}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="list-disc space-y-1 ps-5">
          {notes.map((note, index) => (
            <li key={`${index}-${note}`}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SenatoDetailContent({
  snapshot,
  previous,
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
}) {
  const payload = snapshot.payload;

  return (
    <div className="grid gap-5">
      <SenatoReviewNotes payload={payload} />
      <PersonnelSeries document={payload} />
      <SenatoYearSummary
        snapshot={snapshot}
        history={[...(previous ? [previous] : []), snapshot]}
        previous={previous}
      />
      <SenatoChapterGrid snapshot={snapshot} />
      <section className="grid gap-3" aria-labelledby="senato-articles">
        <div className="grid gap-1">
          <h2 id="senato-articles" className="text-lg font-semibold">
            Rendiconto per articolo
          </h2>
          <p className="text-sm text-muted-foreground">
            Le associazioni non dimostrate sono separate; non generano differenze automatiche.
          </p>
        </div>
        <ArticlesSection payload={payload} />
      </section>
      {payload.impegni_residui_al_2023 && (
        <section className="camera-budget-panel">
          <h2 className="font-semibold">
            Impegni e residui al{' '}
            {payload.impegni_residui_al_2023.data_riferimento ?? 'riferimento pubblicato'}
          </h2>
          {payload.impegni_residui_al_2023.limite && (
            <p className="text-sm text-muted-foreground">
              {payload.impegni_residui_al_2023.limite}
            </p>
          )}
          {payload.impegni_residui_al_2023.quadratura && (
            <p className="text-sm">Quadratura: {payload.impegni_residui_al_2023.quadratura}</p>
          )}
          {payload.impegni_residui_al_2023.verifica && (
            <p className="text-sm text-muted-foreground">
              {payload.impegni_residui_al_2023.verifica}
            </p>
          )}
          <ul className="divide-y divide-border">
            {payload.impegni_residui_al_2023.voci?.map((row, index) => (
              <li
                key={`${row.codice_originale ?? 'voce'}-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span>
                  <span className="senato-code">{row.codice_originale}</span> {row.descrizione}
                </span>
                <span className="font-medium tabular-nums">
                  {euroFromCents(row.importo_centesimi)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

type AnnualSeriesData = NonNullable<SenatoDocument['serie_annuale']>;
type AnnualConsuntivo = NonNullable<AnnualSeriesData['consuntivi']>[number];
type AnnualForecast = NonNullable<AnnualSeriesData['preventivo_2025']>;

type SenatoHistoryRow = {
  year: number;
  annual?: AnnualConsuntivo;
  forecast?: AnnualForecast;
  snapshot?: SenatoSnapshot;
};

function SnapshotHistory({
  latest,
  history,
  snapshots,
}: {
  latest: SenatoSnapshot;
  history: SenatoHistoryEntry[];
  snapshots: SenatoSnapshot[];
}) {
  const rows = new Map<number, SenatoHistoryRow>();
  const series = latest.payload.serie_annuale;
  for (const row of series?.consuntivi ?? []) {
    rows.set(row.esercizio, { year: row.esercizio, annual: row });
  }
  if (series?.preventivo_2025) {
    rows.set(2025, { year: 2025, forecast: series.preventivo_2025 });
  }
  for (const snapshot of snapshots) {
    const row = rows.get(snapshot.referenceYear) ?? { year: snapshot.referenceYear };
    row.snapshot = snapshot;
    rows.set(snapshot.referenceYear, row);
  }
  for (const entry of history) {
    if (!rows.has(entry.referenceYear))
      rows.set(entry.referenceYear, { year: entry.referenceYear });
  }
  const orderedRows = [...rows.values()].sort((a, b) => b.year - a.year);
  if (!orderedRows.length) return null;

  const forecastDetail =
    snapshots.find(({ referenceYear }) => referenceYear === 2025)?.payload
      .dettaglio_preventivo_2025 ?? latest.payload.dettaglio_preventivo_2025;

  return (
    <BudgetHistoryTable
      title="Bilanci anno per anno"
      description="La serie pubblicata riporta consuntivi 2015–2024 e previsione iniziale 2025. I totali della serie e le quadrature dei capitoli restano distinti; il confronto fra anni si apre solo nelle schede con criteri e capitoli verificati."
      tableClassName="senato-table"
    >
      <caption className="sr-only">Serie annuale del bilancio del Senato dal 2015 al 2025</caption>
      <thead>
        <tr>
          <th scope="col">Esercizio</th>
          <th scope="col">Misura</th>
          <th scope="col">Spese nette · serie</th>
          <th scope="col">Spese lorde · serie</th>
          <th scope="col">Risparmi</th>
          <th scope="col">Partite di giro</th>
          <th scope="col">Previsione iniziale · I–II</th>
          <th scope="col">Previsione definitiva · I–II</th>
          <th scope="col">Consuntivo capitoli · I–II</th>
          <th scope="col">Quadratura · somme erogate</th>
          <th scope="col">Fonte</th>
        </tr>
      </thead>
      <tbody>
        {orderedRows.map((row) => {
          const totals = row.snapshot ? getSenatoYearTotals(row.snapshot.payload) : null;
          const detailAvailable = row.snapshot != null || (row.year === 2025 && forecastDetail);
          const source =
            row.annual?.fonte_url ||
            row.forecast?.fonte_url ||
            row.snapshot?.payload.fonti?.[0]?.url;
          const page = row.annual?.pagina_pdf ?? row.forecast?.pagina_pdf;
          const partite =
            row.annual?.partite_di_giro_incluse == null
              ? 'Non documentate'
              : row.annual.partite_di_giro_incluse
                ? 'Incluse'
                : 'Escluse';

          return (
            <tr key={row.year}>
              <th scope="row">
                {detailAvailable ? (
                  <Link className="senato-year-link" href={`/economia/senato/${row.year}`}>
                    {row.year} <span aria-hidden="true">↗</span>
                  </Link>
                ) : (
                  row.year
                )}
                {!detailAvailable && (
                  <span className="senato-muted-line">Dettaglio non disponibile</span>
                )}
              </th>
              <td>
                {row.forecast
                  ? 'Previsione iniziale'
                  : row.annual
                    ? 'Consuntivo'
                    : 'Bilancio acquisito'}
              </td>
              <td>
                {formatEuroAmount(
                  row.annual?.consuntivo_spese_titoli_I_II_netto_risparmi_euro ??
                    row.forecast?.spese_nette_euro,
                )}
              </td>
              <td>
                {formatEuroAmount(
                  row.annual?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro ??
                    row.forecast?.spese_lorde_euro,
                )}
              </td>
              <td>
                {formatEuroAmount(
                  row.annual?.risparmi_inclusi_nel_lordo_euro ??
                    row.forecast?.risparmi_previsti_euro,
                )}
              </td>
              <td>{row.forecast ? 'Non indicato' : row.annual ? partite : 'Non disponibile'}</td>
              <td>{euroFromCents(totals?.initial)}</td>
              <td>{euroFromCents(totals?.final)}</td>
              <td>{euroFromCents(totals?.actual)}</td>
              <td>{euroFromCents(totals?.paidTotal)}</td>
              <td>
                <ExternalSource source={source ? { url: source, pagina_pdf: page } : null}>
                  Apri fonte
                </ExternalSource>
              </td>
            </tr>
          );
        })}
      </tbody>
    </BudgetHistoryTable>
  );
}
function PersonnelSeries({ document }: { document: SenatoDocument }) {
  const data = document.serie_personale;
  const staff = [...(data?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestStaff = staff.at(-1);
  const senatorData = document.serie_senatori;
  const senators = [...(senatorData?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestSenators = senators.at(-1);
  const peopleNumber = new Intl.NumberFormat('it-IT');
  return (
    <section className="grid gap-3" aria-labelledby="senato-people-title">
      <div className="grid gap-1">
        <h2 id="senato-people-title" className="text-lg font-semibold">
          Persone e Amministrazione
        </h2>
        <p className="text-sm text-muted-foreground">
          I conteggi del personale sono separati dai dati sui senatori e mantengono le date
          pubblicate.
        </p>
      </div>
      <div className="senato-people-grid">
        <BudgetPeopleCard title="Personale amministrativo">
          {staff.length ? (
            <>
              <div>
                <p className="text-xl font-semibold tabular-nums">
                  {latestStaff?.totale_pubblicato == null
                    ? 'Non pubblicato'
                    : peopleNumber.format(latestStaff.totale_pubblicato)}
                </p>
                <p className="text-sm text-muted-foreground">
                  Totale pubblicato · riferimento{' '}
                  {latestStaff?.data_puntuale
                    ? formatDate(latestStaff.data_puntuale)
                    : latestStaff?.anno}
                </p>
              </div>
              <details className="senato-disclosure">
                <summary>Storico delle rilevazioni ({staff.length})</summary>
                <div className="senato-table-wrap mt-3">
                  <table className="senato-table">
                    <thead>
                      <tr>
                        <th scope="col">Anno</th>
                        <th scope="col">Data puntuale</th>
                        <th scope="col">Assistenti</th>
                        <th scope="col">Coadiutori</th>
                        <th scope="col">Segretari</th>
                        <th scope="col">Stenografi</th>
                        <th scope="col">Consiglieri</th>
                        <th scope="col">Totale pubblicato</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff.map((row) => (
                        <tr key={row.anno}>
                          <th scope="row">{row.anno}</th>
                          <td>
                            {row.data_puntuale ? formatDate(row.data_puntuale) : 'Non pubblicata'}
                          </td>
                          <td>{row.assistenti ?? '—'}</td>
                          <td>{row.coadiutori ?? '—'}</td>
                          <td>{row.segretari ?? '—'}</td>
                          <td>{row.stenografi ?? '—'}</td>
                          <td>{row.consiglieri ?? '—'}</td>
                          <td>{row.totale_pubblicato ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Conteggi del personale non presenti in questa raccolta.
            </p>
          )}
          {data?.nota && <p className="text-xs text-muted-foreground">{data.nota}</p>}
          {data?.consultato_il && (
            <p className="text-xs text-muted-foreground">
              Consultato il {formatDate(data.consultato_il)}.
            </p>
          )}
          {data?.fonte_url && (
            <ExternalSource source={{ url: data.fonte_url }}>Fonte del personale</ExternalSource>
          )}
        </BudgetPeopleCard>
        <BudgetPeopleCard title="Senatori">
          {senators.length ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xl font-semibold tabular-nums">
                    {latestSenators?.in_carica_totale == null
                      ? 'Non pubblicato'
                      : peopleNumber.format(latestSenators.in_carica_totale)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    In carica al {latestSenators?.data ?? latestSenators?.anno}
                  </p>
                </div>
                <div className="grid gap-1 text-sm">
                  <p className="flex justify-between gap-2">
                    <span className="text-muted-foreground">A vita inclusi</span>
                    <strong className="font-medium tabular-nums">
                      {latestSenators?.senatori_a_vita_inclusi == null
                        ? '—'
                        : peopleNumber.format(latestSenators.senatori_a_vita_inclusi)}
                    </strong>
                  </p>
                  <p className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Altri</span>
                    <strong className="font-medium tabular-nums">
                      {latestSenators?.altri_senatori == null
                        ? '—'
                        : peopleNumber.format(latestSenators.altri_senatori)}
                    </strong>
                  </p>
                </div>
              </div>
              <details className="senato-disclosure">
                <summary>Storico delle rilevazioni ({senators.length})</summary>
                <div className="senato-table-wrap mt-3">
                  <table className="senato-table">
                    <thead>
                      <tr>
                        <th scope="col">Anno</th>
                        <th scope="col">Data di riferimento</th>
                        <th scope="col">In carica</th>
                        <th scope="col">Senatori a vita inclusi</th>
                        <th scope="col">Altri senatori</th>
                      </tr>
                    </thead>
                    <tbody>
                      {senators.map((row) => (
                        <tr key={row.anno}>
                          <th scope="row">{row.anno}</th>
                          <td>{row.data ?? 'Non indicata'}</td>
                          <td>{row.in_carica_totale ?? '—'}</td>
                          <td>{row.senatori_a_vita_inclusi ?? '—'}</td>
                          <td>{row.altri_senatori ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Conteggio dei senatori non presente in questa raccolta.
            </p>
          )}
          {senatorData?.metodo && (
            <p className="text-xs text-muted-foreground">{senatorData.metodo}</p>
          )}
          {senatorData?.consultato_il && (
            <p className="text-xs text-muted-foreground">
              Consultato il {formatDate(senatorData.consultato_il)}.
            </p>
          )}
          {senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte) && (
            <ExternalSource source={{ url: senatorData.fonte }}>Fonte dei conteggi</ExternalSource>
          )}
          {senatorData?.limitazioni && (
            <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
              {senatorData.limitazioni.map((note, index) => (
                <li key={`${index}-${note}`}>{note}</li>
              ))}
            </ul>
          )}
        </BudgetPeopleCard>
      </div>
    </section>
  );
}

export function SenatoOverviewContent({
  latest,
  history,
  years,
}: {
  latest: SenatoSnapshot;
  history: SenatoHistoryEntry[];
  years: SenatoSnapshot[];
}) {
  return (
    <div className="grid gap-5">
      <PersonnelSeries document={latest.payload} />
      <SnapshotHistory latest={latest} history={history} snapshots={years} />
      <p className="text-sm text-muted-foreground">
        Gli importi mancanti non sono riportati come zero. Fonti e dettagli dei capitoli sono
        disponibili nelle schede annuali collegate.
      </p>
    </div>
  );
}

export function SenatoForecast2025Content({ snapshot }: { snapshot: SenatoSnapshot }) {
  const detail = snapshot.payload.dettaglio_preventivo_2025;
  if (!detail) return null;
  return (
    <div className="grid gap-5">
      <section className="senato-forecast-banner" aria-label="Perimetro della scheda">
        <strong>Solo previsione</strong>
        <span>
          Il documento riguarda il preventivo iniziale 2025. Consuntivo e pagamenti non sono
          disponibili in questa scheda.
        </span>
      </section>
      {detail.controlli && (
        <section className="grid gap-3 md:grid-cols-3" aria-label="Riepilogo del preventivo 2025">
          <BudgetMetricCard
            label="Spese nette previste"
            value={formatEuroAmount(detail.controlli.spese_nette_euro)}
            tone="violet"
            icon="budget"
            trend={[]}
            ratio={null}
            caption="Al netto dei risparmi indicati nel documento."
          />
          <BudgetMetricCard
            label="Spese lorde previste"
            value={formatEuroAmount(detail.controlli.spese_lorde_euro)}
            tone="blue"
            icon="budget"
            trend={[]}
            ratio={null}
            caption="Importo lordo prima dei risparmi."
          />
          <BudgetMetricCard
            label="Risparmi previsti"
            value={formatEuroAmount(detail.controlli.risparmi_euro)}
            tone="green"
            icon="change"
            trend={[]}
            ratio={null}
            caption="Voce distinta del preventivo."
          />
        </section>
      )}
      <section className="grid gap-3" aria-labelledby="senato-2025-articles">
        <div>
          <h2 id="senato-2025-articles" className="text-lg font-semibold">
            Articoli del preventivo iniziale
          </h2>
          <p className="text-sm text-muted-foreground">
            Importi in euro come riportati nel documento, con collegamento alla pagina di fonte.
          </p>
        </div>
        {(detail.articoli ?? []).length ? (
          <ChapterGrid
            year={2025}
            beforeLabel=""
            afterLabel="Previsione iniziale"
            singleValueLabel="Previsione iniziale"
            groupPrefix="senato-2025-articoli"
            caption="Articoli del preventivo iniziale 2025 del Senato"
            requireCompleteGroup
            groups={[
              {
                id: 'articoli',
                label: 'Articoli del preventivo iniziale',
                rows: (detail.articoli ?? []).map((article, index) => ({
                  code: `${article.codice}-${index}`,
                  anchor: `senato-2025-articolo-${article.codice}-${index}`,
                  label: article.denominazione,
                  before: null,
                  after: parseEuroAmount(article.previsione_iniziale_euro),
                  content: (
                    <ChapterDisclosure>
                      <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                        <span className="shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
                          {article.codice}
                        </span>
                        <span className="min-w-0 wrap-break-word font-medium">
                          {article.denominazione}
                        </span>
                      </summary>
                    </ChapterDisclosure>
                  ),
                  expandedContent: (
                    <div className="flex flex-wrap items-baseline justify-between gap-2 p-2">
                      <span className="text-muted-foreground">Fonte del documento</span>
                      <ExternalSource
                        source={{
                          url: article.fonte_url ?? detail.fonte_url ?? '',
                          pagina_pdf: article.pagina_pdf,
                        }}
                      >
                        Pagina {article.pagina_pdf ?? 'documento'}
                      </ExternalSource>
                    </div>
                  ),
                })),
              },
            ]}
          />
        ) : (
          <p className="camera-budget-panel" role="status">
            Dettaglio degli articoli del preventivo non disponibile.
          </p>
        )}
      </section>
      {detail.quadrature && (
        <details className="senato-disclosure">
          <summary>
            Quadrature dei capitoli <span>({detail.quadrature.length})</span>
          </summary>
          <div className="senato-table-wrap mt-3">
            <table className="senato-table">
              <thead>
                <tr>
                  <th scope="col">Direzione</th>
                  <th scope="col">Capitolo</th>
                  <th scope="col">Somma articoli</th>
                  <th scope="col">Totale documento</th>
                  <th scope="col">Esito</th>
                </tr>
              </thead>
              <tbody>
                {detail.quadrature.map((row, index) => (
                  <tr key={`${row.direzione}-${row.capitolo}-${index}`}>
                    <th scope="row">{row.direzione ?? '—'}</th>
                    <td>{row.capitolo ?? '—'}</td>
                    <td>{formatEuroAmount(row.somma_euro)}</td>
                    <td>{formatEuroAmount(row.totale_documento_euro)}</td>
                    <td>{row.esito ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {detail.limiti && (
        <section className="senato-review-note">
          <h2 className="font-semibold">Limiti documentati</h2>
          <ul className="list-disc space-y-1 ps-5">
            {detail.limiti.map((note, index) => (
              <li key={`${index}-${note}`}>{note}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="camera-budget-panel">
        <h2 className="font-semibold">Fonte del preventivo</h2>
        {detail.documento && <p className="text-sm">{detail.documento}</p>}
        {detail.fonte_url && (
          <ExternalSource source={{ url: detail.fonte_url }}>
            Apri documento ufficiale
          </ExternalSource>
        )}
        {detail.riuso?.stato && (
          <p className="text-sm text-muted-foreground">
            Riuso: {detail.riuso.stato.replaceAll('_', ' ')}
          </p>
        )}
        {detail.stato && (
          <p className="text-sm text-muted-foreground">
            Stato: {detail.stato.replaceAll('_', ' ')}
          </p>
        )}
      </section>
    </div>
  );
}

export function SenatoHeader({
  snapshot,
  title,
  description,
  backHref,
  guide,
}: {
  snapshot: SenatoSnapshot;
  title: string;
  description: string;
  backHref?: string;
  guide?: ReactNode;
}) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="camera-budget-heading">
        {backHref && (
          <Link href={backHref} className="text-sm underline underline-offset-4">
            ← Storico Senato
          </Link>
        )}
        <h1>{title}</h1>
        <p>{description}</p>
        <p>
          Contenuto SHA-256{' '}
          <span className="font-mono text-xs">{snapshot.contentSha256.slice(0, 12)}…</span>
        </p>
      </div>
      {guide}
    </header>
  );
}
