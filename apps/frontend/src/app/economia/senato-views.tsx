import Link from 'next/link';
import { Fragment } from 'react';
import type { ReactNode } from 'react';

import { AnnualVariation } from './annual-variation';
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
  SenatoHistoricChapter,
  SenatoAnnualSeriesRecord,
  SenatoSnapshot,
} from './senato-data';
import {
  articleAssociationLabel,
  euroDifferenceFromCents,
  euroFromCents,
  formatDate,
  formatEuroAmount,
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
    <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">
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
  return (
    <section className="grid gap-3" aria-label={`Riepilogo dell’anno ${snapshot.referenceYear}`}>
      <div className="grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]">
        <section
          className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr"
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
          >
            {totals.paidTotal != null && (
              <span className="text-xs text-muted-foreground">
                Somme erogate · quadratura generale: {euroFromCents(totals.paidTotal)}
              </span>
            )}
          </BudgetMetricCard>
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

export function SenatoDetailContent({
  snapshot,
  previous,
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
}) {
  const payload = snapshot.payload;

  return (
    <div className="grid gap-4">
      <PersonnelSeries document={payload} year={snapshot.referenceYear} />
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

export function SenatoAnnualSeriesDetail({
  year,
  document,
  record,
  previous,
  records,
  limits,
}: {
  year: number;
  document: SenatoDocument;
  record: SenatoAnnualSeriesRecord;
  previous: SenatoAnnualSeriesRecord | null;
  records: SenatoAnnualSeriesRecord[];
  limits: string[];
}) {
  const net = parseEuroAmount(record.consuntivo_spese_titoli_I_II_netto_risparmi_euro);
  const gross = parseEuroAmount(record.consuntivo_spese_titoli_I_II_lordo_risparmi_euro);
  const savings = parseEuroAmount(record.risparmi_inclusi_nel_lordo_euro);
  const priorNet = parseEuroAmount(previous?.consuntivo_spese_titoli_I_II_netto_risparmi_euro);
  const priorGross = parseEuroAmount(previous?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro);
  const priorSavings = parseEuroAmount(previous?.risparmi_inclusi_nel_lordo_euro);
  const trend = (
    field: keyof Pick<
      SenatoAnnualSeriesRecord,
      | 'consuntivo_spese_titoli_I_II_netto_risparmi_euro'
      | 'consuntivo_spese_titoli_I_II_lordo_risparmi_euro'
      | 'risparmi_inclusi_nel_lordo_euro'
    >,
  ) =>
    records
      .filter((entry) => entry.esercizio <= year)
      .flatMap((entry) => {
        const value = parseEuroAmount(entry[field]);
        return value == null ? [] : [{ year: entry.esercizio, value }];
      });
  const variation = (label: string, value: number | null, prior: number | null) =>
    previous && value != null && prior != null ? (
      <AnnualVariation
        year={year}
        label={label}
        current={Math.round(value * 100)}
        previous={Math.round(prior * 100)}
      />
    ) : null;
  const metricCards = [
    {
      label: 'Spese nette · titoli I–II',
      value: formatEuroAmount(record.consuntivo_spese_titoli_I_II_netto_risparmi_euro),
      tone: 'violet' as const,
      icon: 'budget' as const,
      values: trend('consuntivo_spese_titoli_I_II_netto_risparmi_euro'),
      caption: 'Al netto dei risparmi da versare allo Stato; al lordo degli accantonamenti.',
      comparison: variation('Spese nette', net, priorNet),
    },
    {
      label: 'Spese lorde · titoli I–II',
      value: formatEuroAmount(record.consuntivo_spese_titoli_I_II_lordo_risparmi_euro),
      tone: 'blue' as const,
      icon: 'paid' as const,
      values: trend('consuntivo_spese_titoli_I_II_lordo_risparmi_euro'),
      caption: 'Prima dei risparmi indicati; al lordo degli accantonamenti.',
      comparison: variation('Spese lorde', gross, priorGross),
    },
    {
      label: 'Risparmi inclusi nel lordo',
      value: formatEuroAmount(record.risparmi_inclusi_nel_lordo_euro),
      tone: 'green' as const,
      icon: 'change' as const,
      values: trend('risparmi_inclusi_nel_lordo_euro'),
      caption:
        'Differenza dichiarata tra spesa lorda e netta; non è lo scostamento dal preventivo.',
      comparison: variation('Risparmi inclusi nel lordo', savings, priorSavings),
    },
  ];
  const sourceHref = sourcePageUrl(record.fonte_url, record.pagina_pdf);
  const historicalChapters = document.capitoli_storici;
  const yearChapters = historicalChapters?.capitoli?.filter(
    (chapter) => chapter.esercizio === year,
  );

  return (
    <div className="grid gap-4">
      <PersonnelSeries document={document} year={year} />
      <div className="grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]">
        <section
          className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr"
          aria-label={`Riepilogo delle spese del ${year}`}
        >
          {metricCards.map((card) => (
            <BudgetMetricCard
              key={card.label}
              label={card.label}
              value={card.value}
              tone={card.tone}
              icon={card.icon}
              trend={card.values}
              ratio={null}
              caption={card.caption}
            >
              {card.comparison}
            </BudgetMetricCard>
          ))}
        </section>
        {yearChapters?.length ? (
          <SenatoHistoricalChapterGrid
            historic={historicalChapters!}
            chapters={yearChapters}
            year={year}
          />
        ) : (
          <section className="camera-budget-panel" aria-labelledby="senato-no-chapters">
            <h2 id="senato-no-chapters" className="font-semibold">
              Dettaglio per capitolo non disponibile
            </h2>
            <p className="text-sm text-muted-foreground">
              Per il {year} la serie ufficiale riporta i totali dei titoli I–II, ma non il dettaglio
              per capitolo né le somme effettivamente erogate. Questi importi non vengono dedotti
              dai totali aggregati.
            </p>
            <p className="text-sm text-muted-foreground">
              {record.nota ??
                'I valori annuali sono al lordo degli accantonamenti e non equivalgono necessariamente alle somme effettivamente erogate.'}
            </p>
          </section>
        )}
      </div>
      <section className="flex flex-wrap gap-4 text-sm" aria-label={`Fonti del bilancio ${year}`}>
        {sourceHref ? (
          <a className="underline underline-offset-4" href={sourceHref}>
            Consuntivo {year} (PDF)
          </a>
        ) : (
          <p className="text-muted-foreground">Fonte puntuale del consuntivo non disponibile.</p>
        )}
      </section>
      {limits
        .filter((note) => note.includes(String(year)))
        .map((note) => (
          <p key={note} className="text-sm text-muted-foreground">
            {note}
          </p>
        ))}
    </div>
  );
}

function SenatoHistoricalChapterGrid({
  historic,
  chapters,
  year,
}: {
  historic: NonNullable<SenatoDocument['capitoli_storici']>;
  chapters: SenatoHistoricChapter[];
  year: number;
}) {
  const exercises = historic.esercizi?.find((exercise) => exercise.esercizio === year);
  const titleName = (chapter: SenatoHistoricChapter) => {
    const direction = chapter.direzione === 'spese' ? 'Spese' : 'Entrate';
    const expenseTitle: Record<number, string> = {
      1: 'Titolo I · Spese correnti',
      2: 'Titolo II · Spese in conto capitale',
      3: 'Titolo III · Partite di giro',
    };
    return chapter.direzione === 'spese'
      ? (expenseTitle[chapter.titolo_bilancio] ??
          `${direction} · Titolo ${chapter.titolo_bilancio}`)
      : `${direction} · Titolo ${chapter.titolo_bilancio}`;
  };
  const groups = [
    ...new Set(chapters.map((chapter) => `${chapter.direzione}-${chapter.titolo_bilancio}`)),
  ].map((id) => {
    const rows = chapters.filter(
      (chapter) => `${chapter.direzione}-${chapter.titolo_bilancio}` === id,
    );
    const first = rows[0]!;
    return {
      id,
      label: titleName(first),
      rows: rows.map((chapter) => {
        const value = parseEuroAmount(chapter.consuntivo_euro);
        const verified = chapter.confronto_automatico_ammesso === true;
        const sourceHref = sourcePageUrl(chapter.fonte_url, chapter.pagina_pdf);
        const namedSources = chapter.fonti_denominazione ?? [];
        const sourceLinks = [
          ...(sourceHref ? [{ label: 'Prospetto analitico', href: sourceHref }] : []),
          ...namedSources.flatMap((source) => {
            const href = sourcePageUrl(source.url, source.pagina_pdf);
            return href
              ? [{ label: source.tipo === 'riepilogo' ? 'Riepilogo' : 'Denominazione', href }]
              : [];
          }),
        ];
        const rowNotes = [
          ...(typeof chapter.note === 'string' ? [chapter.note] : []),
          ...(Array.isArray(chapter.notes)
            ? chapter.notes
            : typeof chapter.notes === 'string'
              ? [chapter.notes]
              : []),
          ...(chapter.conflitto_fonte
            ? [
                `Conflitto documentale: analitico ${chapter.conflitto_fonte.prospetto_analitico_euro ?? 'non indicato'}; riepilogo ${chapter.conflitto_fonte.riepilogo_euro ?? 'non indicato'}; ${chapter.conflitto_fonte.risoluzione ?? 'valori conservati senza selezione'}.`,
              ]
            : []),
          ...(chapter.anomalia_denominazione
            ? [
                `Denominazioni nelle fonti: riepilogo “${chapter.anomalia_denominazione.riepilogo ?? 'non indicata'}”; analitico “${chapter.anomalia_denominazione.analitico ?? 'non indicata'}”.`,
              ]
            : []),
          ...(chapter.conflitto_codice
            ? [
                `Codici non equivalenti: prospetto ${chapter.conflitto_codice.codice_prospetto_analitico ?? 'non indicato'}; riepilogo ${chapter.conflitto_codice.codice_riepilogo ?? 'non indicato'}. ${chapter.conflitto_codice.nota ?? ''}`,
              ]
            : []),
        ].filter((note) => note.trim().length > 0);
        const rowKey = `${chapter.direzione}-${chapter.titolo_bilancio}-${chapter.codice}`;
        return {
          code: rowKey,
          anchor: `senato-${year}-${rowKey.replace(/[^a-zA-Z0-9]+/g, '-')}`,
          label: chapter.denominazione,
          before: null,
          after: verified ? value : null,
          displayAmount: value,
          singleValueStatus: verified ? undefined : 'Confronto sospeso',
          content: (
            <ChapterDisclosure>
              <summary className="cursor-pointer list-none rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span className="font-mono text-xs text-muted-foreground">{chapter.codice}</span>{' '}
                <span>{chapter.denominazione}</span>
                <span className="ms-2 text-xs text-muted-foreground">Dettagli</span>
              </summary>
            </ChapterDisclosure>
          ),
          expandedContent: (
            <div className="grid gap-3 p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {chapter.previsioni_stato_verifica ===
                'non_verificate_con_riscontro_automatico_consuntivo'
                  ? 'Le previsioni pubblicate non sono state verificate; il riscontro riguarda solo il consuntivo.'
                  : 'Le previsioni pubblicate non sono verificate.'}
              </p>
              <dl className="grid gap-2 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Previsione iniziale · non verificata
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatEuroAmount(chapter.previsione_iniziale_euro)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Previsione definitiva · non verificata
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatEuroAmount(chapter.previsione_definitiva_euro)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Consuntivo riportato nel prospetto
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatEuroAmount(chapter.consuntivo_euro)}
                  </dd>
                </div>
              </dl>
              {chapter.confronto_consuntivo_riepilogo?.esito && (
                <p className="text-xs text-muted-foreground">
                  Riscontro col riepilogo:{' '}
                  {verified
                    ? 'coincidente'
                    : `sospeso (${chapter.confronto_consuntivo_riepilogo.esito})`}
                  . Nessuna differenza viene calcolata.
                </p>
              )}
              {(chapter.economia_euro != null || chapter.prelievo_fondo_riserva_euro != null) && (
                <dl className="grid gap-2 sm:grid-cols-2">
                  {chapter.economia_euro != null && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Economia riportata</dt>
                      <dd className="font-medium tabular-nums">
                        {formatEuroAmount(chapter.economia_euro)}
                      </dd>
                    </div>
                  )}
                  {chapter.prelievo_fondo_riserva_euro != null && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Prelievo dal fondo di riserva riportato
                      </dt>
                      <dd className="font-medium tabular-nums">
                        {formatEuroAmount(chapter.prelievo_fondo_riserva_euro)}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              {chapter.colonne_malformate?.length ? (
                <p className="text-xs text-muted-foreground">
                  Testo delle colonne con anomalia di lettura conservato:{' '}
                  {chapter.colonne_malformate
                    .map((column) => column.testo_originale)
                    .filter((value): value is string => Boolean(value))
                    .join(' · ')}
                </p>
              ) : null}
              {rowNotes.length > 0 && (
                <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
                  {rowNotes.map((note, index) => (
                    <li key={`${chapter.codice}-note-${index}`}>{note}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {sourceLinks.map((source, index) => (
                  <a
                    key={`${source.href}-${index}`}
                    className="underline underline-offset-4"
                    href={source.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.label}
                  </a>
                ))}
                {!sourceLinks.length && (
                  <span className="text-muted-foreground">Fonte puntuale non disponibile.</span>
                )}
              </div>
            </div>
          ),
        };
      }),
    };
  });

  return (
    <section className="grid gap-3" aria-labelledby="senato-historic-chapters">
      <div className="camera-budget-panel grid gap-2">
        <h2 id="senato-historic-chapters" className="font-semibold">
          Capitoli di entrata e spesa · {year}
        </h2>
        <p className="text-sm text-muted-foreground">
          Importi riportati nei prospetti storici. Il riscontro automatico riguarda solo il
          consuntivo rispetto al riepilogo e non certifica ogni dato del documento.
        </p>
        <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
          Anteprima interna: i PDF storici non sono autorizzati per la pubblicazione.
        </p>
        <p className="text-xs text-muted-foreground">
          {exercises?.copertura?.confronti_automatici_ammessi ?? 0} consuntivi riscontrati ·{' '}
          {exercises?.copertura?.sospesi ?? 0} confronti sospesi. Le sottovoci candidate sono
          escluse.
        </p>
      </div>
      <ChapterGrid
        groups={groups}
        year={year}
        beforeLabel=""
        afterLabel="Consuntivo"
        singleValueLabel="Consuntivo riportato"
        caption={`Capitoli storici del Senato ${year}`}
        groupPrefix={`senato-historical-${year}`}
        requireCompleteGroup
      />
    </section>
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
      title="Spesa anno per anno"
      description="Spesa netta, spesa lorda e risparmi come riportati nelle fonti annuali. Il dettaglio per capitoli è disponibile negli esercizi acquisiti."
    >
      <caption className="sr-only">Serie annuale del bilancio del Senato dal 2015 al 2025</caption>
      <thead className="border-b border-border bg-muted/50 text-muted-foreground">
        <tr>
          <th scope="col" rowSpan={2} className="text-left">
            Anno
          </th>
          {['Spese nette', 'Spese lorde', 'Risparmi inclusi'].map((label) => (
            <th key={label} scope="col" colSpan={2} className="border-s border-border text-center">
              {label}
            </th>
          ))}
        </tr>
        <tr className="border-t border-border text-xs">
          {Array.from({ length: 3 }, (_, index) => (
            <Fragment key={index}>
              <th scope="col" className="border-s border-border text-right">
                <span className="sr-only">Gruppo {index + 1} · </span>Importo
              </th>
              <th scope="col" className="text-right">
                <span className="sr-only">Gruppo {index + 1} · </span>% su anno prec.
              </th>
            </Fragment>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {orderedRows.map((row) => {
          const detailAvailable =
            row.snapshot != null ||
            (row.annual != null && row.year >= 2015 && row.year <= 2023) ||
            (row.year === 2025 && forecastDetail != null);
          const previousRow = rows.get(row.year - 1);
          const netAnnual = row.annual
            ? parseEuroAmount(row.annual.consuntivo_spese_titoli_I_II_netto_risparmi_euro)
            : parseEuroAmount(row.forecast?.spese_nette_euro);
          const grossAnnual = row.annual
            ? parseEuroAmount(row.annual.consuntivo_spese_titoli_I_II_lordo_risparmi_euro)
            : parseEuroAmount(row.forecast?.spese_lorde_euro);
          const savings =
            row.annual?.risparmi_inclusi_nel_lordo_euro ?? row.forecast?.risparmi_previsti_euro;
          const previousNet = row.forecast
            ? null
            : parseEuroAmount(
                previousRow?.annual?.consuntivo_spese_titoli_I_II_netto_risparmi_euro,
              );
          const previousGross = row.forecast
            ? null
            : parseEuroAmount(
                previousRow?.annual?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro,
              );
          const previousSavings = row.forecast
            ? null
            : parseEuroAmount(previousRow?.annual?.risparmi_inclusi_nel_lordo_euro);
          const partiteNote = row.forecast
            ? 'Partite di giro non indicate nella serie previsionale.'
            : row.annual?.partite_di_giro_incluse == null
              ? 'Inclusione delle partite di giro non documentata per questo esercizio.'
              : `Partite di giro ${row.annual.partite_di_giro_incluse ? 'incluse' : 'escluse'} dalla serie annuale.`;
          const source =
            row.annual?.fonte_url ||
            row.forecast?.fonte_url ||
            row.snapshot?.payload.fonti?.[0]?.url;
          const page = row.annual?.pagina_pdf ?? row.forecast?.pagina_pdf;
          const sourceHref = sourcePageUrl(source, page);
          const annualVariation = (
            label: string,
            current: number | null,
            previous: number | null,
          ) => (
            <AnnualVariation
              year={row.year}
              label={label}
              current={current == null ? null : Math.round(current * 100)}
              previous={previous == null ? null : Math.round(previous * 100)}
            />
          );
          const annualAmount = (value: number | null) =>
            value == null ? (
              <span aria-label="Dato non disponibile">—</span>
            ) : (
              formatEuroAmount(String(value))
            );

          return (
            <tr key={row.year} className="hover:bg-muted/40">
              <th scope="row" className="text-left">
                {detailAvailable ? (
                  <Link
                    href={`/economia/senato/${row.year}`}
                    className="inline-flex items-center gap-2 font-semibold underline decoration-border underline-offset-4 hover:decoration-current"
                    aria-label={`Apri il bilancio del Senato ${row.year}`}
                  >
                    {row.year} <span aria-hidden="true">↗</span>
                  </Link>
                ) : (
                  <span className="font-semibold">{row.year}</span>
                )}
                {sourceHref && (
                  <a
                    className="ms-1 inline-flex rounded-sm text-xs text-muted-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                    href={sourceHref}
                    aria-label={`Fonte ufficiale del bilancio ${row.year}`}
                    title={`Fonte ufficiale del bilancio ${row.year}`}
                  >
                    PDF
                  </a>
                )}
              </th>
              <td className="border-s border-border text-right font-medium tabular-nums">
                {annualAmount(netAnnual)}
              </td>
              <td className="text-right">
                {annualVariation('Spese nette', netAnnual, previousNet)}
              </td>
              <td className="border-s border-border text-right font-medium tabular-nums">
                <span
                  title={partiteNote}
                  aria-label={`${annualAmount(grossAnnual)}. ${partiteNote}`}
                >
                  {annualAmount(grossAnnual)}
                </span>
              </td>
              <td className="text-right">
                {annualVariation('Spese lorde', grossAnnual, previousGross)}
              </td>
              <td className="border-s border-border text-right font-medium tabular-nums">
                {annualAmount(savings == null ? null : parseEuroAmount(savings))}
              </td>
              <td className="text-right">
                {annualVariation(
                  'Risparmi inclusi nel lordo',
                  savings == null ? null : parseEuroAmount(savings),
                  previousSavings,
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </BudgetHistoryTable>
  );
}
function PersonnelSeries({ document, year }: { document: SenatoDocument; year?: number }) {
  const data = document.serie_personale;
  const staff = [...(data?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestStaff = year ? staff.find((row) => row.anno === year) : staff.at(-1);
  const senatorData = document.serie_senatori;
  const senators = [...(senatorData?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestSenators = year ? senators.find((row) => row.anno === year) : senators.at(-1);
  const peopleNumber = new Intl.NumberFormat('it-IT');
  const observations = [
    ...staff.map((row) => ({
      key: `staff-${row.anno}`,
      year: row.anno,
      label: 'Personale amministrativo',
      value: row.totale_pubblicato,
      date: row.data_puntuale ? formatDate(row.data_puntuale) : String(row.anno),
      sourceUrl: data?.fonte_url,
      breakdown: [
        ['Assistenti', row.assistenti],
        ['Coadiutori', row.coadiutori],
        ['Segretari', row.segretari],
        ['Stenografi', row.stenografi],
        ['Consiglieri', row.consiglieri],
      ].filter((item): item is [string, number] => typeof item[1] === 'number'),
    })),
    ...senators.map((row) => ({
      key: `senators-${row.anno}`,
      year: row.anno,
      label: 'Senatori in carica',
      value: row.in_carica_totale,
      date: row.data ?? String(row.anno),
      sourceUrl:
        senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte)
          ? senatorData.fonte
          : undefined,
      breakdown: [
        ['Senatori a vita inclusi', row.senatori_a_vita_inclusi],
        ['Altri senatori', row.altri_senatori],
      ].filter((item): item is [string, number] => typeof item[1] === 'number'),
    })),
  ].sort((a, b) => b.year - a.year || a.label.localeCompare(b.label, 'it'));

  return (
    <section className="grid gap-3" aria-labelledby="senato-people-title">
      <h2 id="senato-people-title" className={year ? 'sr-only' : 'text-base font-semibold'}>
        Senatori e dipendenti del Senato
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <BudgetPeopleCard title="Senatori">
          {latestSenators ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {latestSenators.in_carica_totale == null
                    ? 'Non pubblicato'
                    : peopleNumber.format(latestSenators.in_carica_totale)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Senatori in carica al{' '}
                  {latestSenators.data ? formatDate(latestSenators.data) : latestSenators.anno}
                </p>
              </div>
              <div className="min-w-0 border-s border-border ps-3">
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {latestSenators.altri_senatori == null
                    ? 'Non pubblicato'
                    : peopleNumber.format(latestSenators.altri_senatori)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Altri senatori ·{' '}
                  {latestSenators.senatori_a_vita_inclusi == null
                    ? 'dato non pubblicato'
                    : `${peopleNumber.format(latestSenators.senatori_a_vita_inclusi)} a vita inclusi`}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Conteggio non disponibile{year ? ` per il ${year}` : ' in questa raccolta'}.
            </p>
          )}
          {senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte) && (
            <ExternalSource source={{ url: senatorData.fonte }}>Fonte ufficiale</ExternalSource>
          )}
        </BudgetPeopleCard>
        <BudgetPeopleCard title="Dipendenti dell’Amministrazione">
          {latestStaff ? (
            <>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {latestStaff.totale_pubblicato == null
                  ? 'Non pubblicato'
                  : peopleNumber.format(latestStaff.totale_pubblicato)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Personale dell’Amministrazione al{' '}
                {latestStaff.data_puntuale
                  ? formatDate(latestStaff.data_puntuale)
                  : latestStaff.anno}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Conteggio non disponibile{year ? ` per il ${year}` : ' in questa raccolta'}.
            </p>
          )}
          {data?.fonte_url && (
            <ExternalSource source={{ url: data.fonte_url }}>Fonte ufficiale</ExternalSource>
          )}
        </BudgetPeopleCard>
      </div>
      {observations.length > 0 && (
        <details className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer font-medium">Storico delle rilevazioni</summary>
          <ul className="mt-2 divide-y divide-border">
            {observations.map((observation) => (
              <li
                key={observation.key}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
              >
                <strong className="tabular-nums">
                  {observation.value == null
                    ? 'Non pubblicato'
                    : peopleNumber.format(observation.value)}
                </strong>
                <span className="text-muted-foreground">
                  {observation.label} · {observation.date}
                </span>
                {observation.breakdown.length > 0 && (
                  <details className="basis-full ps-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground">
                      Composizione del conteggio
                    </summary>
                    <dl className="mt-1 grid max-w-md gap-1 ps-3 text-xs">
                      {observation.breakdown.map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3">
                          <dt>{label}</dt>
                          <dd className="tabular-nums">{peopleNumber.format(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
                {observation.sourceUrl && (
                  <a href={observation.sourceUrl} className="underline underline-offset-4">
                    Fonte
                  </a>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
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
    <div className="grid gap-4">
      <PersonnelSeries document={latest.payload} />
      <SnapshotHistory latest={latest} history={history} snapshots={years} />
    </div>
  );
}

export function SenatoForecast2025Content({ snapshot }: { snapshot: SenatoSnapshot }) {
  const detail = snapshot.payload.dettaglio_preventivo_2025;
  if (!detail) return null;
  const forecastItems = (detail.totali_capitolo ?? []).flatMap((row) => {
    const amount = row.totale_euro == null ? Number.NaN : Number(row.totale_euro);
    if (row.direzione !== 'spese' || !row.capitolo || !Number.isFinite(amount)) return [];
    const title = row.capitolo.split('.')[0];
    return [
      {
        code: row.capitolo,
        name: `Capitolo ${row.capitolo}`,
        title,
        amount: Math.round(amount * 100),
      },
    ];
  });
  const forecastGroups = [...new Set(forecastItems.map(({ title }) => title))].map((id, index) => ({
    id,
    name: `Titolo ${id}`,
    color: ['#09b8a6', '#efac13', '#8581ff'][index % 3],
  }));
  return (
    <div className="grid gap-4">
      <PersonnelSeries document={snapshot.payload} year={2025} />
      {detail.controlli && (
        <section
          className="grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]"
          aria-label="Riepilogo del preventivo 2025"
        >
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr">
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
          </div>
          {forecastItems.length > 0 ? (
            <SpendingChart
              items={forecastItems}
              priorItems={[]}
              forecast
              year={2025}
              groups={forecastGroups}
              title="Ripartizione delle spese"
              titleId="senato-2025-spending-chart"
              measureLabel="Previsione iniziale"
              amountLabel="Totale per capitolo"
              comparisonNote="Confronto anno su anno non mostrato: una serie omogenea per capitolo non è disponibile."
              perimeterNote="Totali per capitolo del preventivo iniziale. Le entrate sono escluse da questa ripartizione."
            />
          ) : (
            <p className="camera-budget-panel" role="status">
              Ripartizione non disponibile: il documento non riporta totali per capitolo
              utilizzabili.
            </p>
          )}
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
  title,
  description,
  backHref,
  guide,
}: {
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
            ← Tutti gli anni
          </Link>
        )}
        <h1 className={backHref ? 'mt-2' : undefined}>{title}</h1>
        <p>{description}</p>
      </div>
      {guide}
    </header>
  );
}
