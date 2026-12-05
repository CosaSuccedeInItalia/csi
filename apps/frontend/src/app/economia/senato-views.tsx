import Link from 'next/link';
import { Fragment } from 'react';
import type { ReactNode } from 'react';

export { BudgetPageHeader as SenatoHeader } from './budget-comparison';

import { Difference } from './amounts';
import { AnnualVariation, BudgetGapVariation } from './annual-variation';
import { AnnualBudgetOverview, BudgetMetricCard } from './annual-summary';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { BudgetHistoryTable } from './budget-history-table';
import {
  BudgetDocumentLinks,
  ForecastBudgetSummary,
  ForecastChapterHighlights,
} from './budget-comparison';
import { BudgetPeopleCard, BudgetPeopleSpending } from './camera-staff';
import { senatoAnnualBudgets } from './senato-annual-budgets';
import { SenatoBudgetFlow } from './senato-budget-flow';
import { SenatoForecastClosing, SenatoYearClosing } from './senato-closing';
import chapterAudit from './senato-chapter-audit.json';
import { getSenatoPaymentSources, getSenatoPaymentSplit, SenatoPayments } from './senato-payments';
import { SenatoClosedBudget } from './senato-closed-budget';
import { ExplanationTooltip } from './explanation-tooltip';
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
  centsToEuros,
  euroFromCents,
  formatDate,
  formatEuroAmount,
  formatSenatoImportDate,
  getSenatoDocumentSpending,
  getSenatoYearTotals,
  isComparableWithPrevious,
  matchSenatoChapter,
  normalizeSenatoChapterCode,
  parseEuroAmount,
  senatoImportedActual,
  sourcePageUrl,
} from './senato-model';

type ChapterAudit = {
  motivo: string;
  preventivo: string;
  rendiconto: string;
  riepilogo?: string;
  verifica_addizionale?: string;
  confronto?: number[];
  base?: string;
  riconciliato_da_sottovoci?: boolean;
};

const auditByYear: Record<string, Record<string, ChapterAudit>> = chapterAudit;

function ChapterAuditDetail({ audit }: { audit: ChapterAudit }) {
  return (
    <div className="grid gap-1 text-xs text-muted-foreground">
      <p>{audit.motivo}</p>
      <div className="flex flex-wrap gap-3">
        <ExternalSource source={{ url: audit.preventivo }}>Preventivo originale</ExternalSource>
        <ExternalSource source={{ url: audit.rendiconto }}>Prospetto del rendiconto</ExternalSource>
        {audit.riepilogo && (
          <ExternalSource source={{ url: audit.riepilogo }}>
            Riepilogo del rendiconto
          </ExternalSource>
        )}
        {audit.verifica_addizionale && (
          <ExternalSource source={{ url: audit.verifica_addizionale }}>
            Relazione al rendiconto
          </ExternalSource>
        )}
      </div>
    </div>
  );
}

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

const senatoChartGroups: SpendingGroup[] = [
  { id: 'I', name: 'Funzionamento', color: '#09b8a6' },
  { id: 'II', name: 'Investimenti', color: '#efac13' },
  { id: 'III', name: 'Previdenza', color: '#8581ff' },
  { id: 'R', name: 'Risparmi da riversare', color: '#64748b' },
];

function senatoChartCategory(year: number, code: string, capital: boolean) {
  if (capital) return 'II';
  if (chapterCode(code) === '1.0') return 'R';

  // The Senato renumbered its pension chapters in 2021 and again in 2023.
  const chapter = Number(code.split('.')[1]);
  const pensionChapters = year <= 2020 ? [26, 27, 28] : year <= 2022 ? [26, 27] : [19, 20];
  return pensionChapters.includes(chapter) ? 'III' : 'I';
}

function senatoChartName(name: string) {
  return name
    .replaceAll('�', '’')
    .replaceAll('a`', 'à')
    .replaceAll('previdenzale', 'previdenziale')
    .replaceAll('Amminitrazione', 'Amministrazione');
}

function spendingItems(snapshot: SenatoSnapshot, measure: 'final' | 'actual'): SpendingItem[] {
  return snapshot.payload.capitoli.spese.flatMap((chapter) => {
    if (chapter.tipo !== 'spesa_corrente' && chapter.tipo !== 'spesa_capitale') return [];
    const cents =
      measure === 'actual' ? chapter.consuntivo_centesimi : chapter.previsione_definitiva_centesimi;
    return cents == null
      ? []
      : [
          {
            code: chapter.codice,
            name: senatoChartName(chapter.denominazione),
            title: senatoChartCategory(
              snapshot.referenceYear,
              chapter.codice,
              chapter.tipo === 'spesa_capitale',
            ),
            amount: cents,
          },
        ];
  });
}

function SenatoYearSummary({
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
  const isImportedActual = snapshot.payload.tipo_documento === 'rendiconto';
  const previousChapters = previous?.payload.capitoli.spese ?? [];
  const priorItems = isImportedActual
    ? chartItems.flatMap((item) => {
        const chapter = snapshot.payload.capitoli.spese.find(({ codice }) => codice === item.code);
        const reference = chapter && matchSenatoChapter(chapter, previousChapters);
        const amount = reference?.consuntivo_centesimi;
        return amount == null ? [] : [{ ...item, amount }];
      })
    : comparablePrevious
      ? spendingItems(comparablePrevious, measure)
      : [];
  const comparableGroups = isImportedActual ? [] : undefined;
  const observations = [...history]
    .filter((entry) => entry.referenceYear <= snapshot.referenceYear)
    .sort((a, b) => a.referenceYear - b.referenceYear);
  const trend = (key: 'initial' | 'final' | 'actual' | 'paidTotal') =>
    observations.flatMap((entry) => {
      const value = getSenatoYearTotals(entry.payload)[key];
      return value == null ? [] : [{ year: entry.referenceYear, value }];
    });
  return (
    <>
      <SenatoBudgetFlow document={snapshot.payload} />
      <AnnualBudgetOverview
        summary={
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
        }
        chart={
          chartItems.length ? (
            <SpendingChart
              items={chartItems}
              priorItems={priorItems}
              groups={senatoChartGroups}
              officialTotal={measure === 'actual' ? totals.actual : totals.final}
              comparableGroups={comparableGroups}
              forecast={measure === 'final'}
              year={snapshot.referenceYear}
              titleId={`senato-spending-chart-${snapshot.referenceYear}`}
              measureLabel={measure === 'actual' ? 'Consuntivo' : 'Previsione definitiva'}
              amountLabel={measure === 'actual' ? 'Importo consuntivo' : 'Previsione definitiva'}
              comparisonNote={
                isImportedActual && priorItems.length
                  ? `Variazione rispetto al ${snapshot.referenceYear - 1} per i capitoli corrispondenti.`
                  : comparablePrevious
                    ? `Confronto con il ${comparablePrevious.referenceYear}: criteri e capitoli risultano confrontabili.`
                    : 'Confronto anno su anno non mostrato: manca un anno precedente omogeneo con criteri, capitoli e importi disponibili.'
              }
              perimeterNote="Totale lordo dei titoli I–II. Risparmi da riversare separati, se presenti; partite di giro escluse."
            />
          ) : (
            <p className="camera-budget-panel" role="status">
              Ripartizione non disponibile: la raccolta non riporta importi per i capitoli di spesa.
            </p>
          )
        }
        closing={
          <SenatoYearClosing
            document={snapshot.payload}
            record={
              senatoImportedActual(snapshot.payload) ??
              snapshot.payload.serie_annuale?.consuntivi?.find(
                ({ esercizio }) => esercizio === snapshot.referenceYear,
              )
            }
            year={snapshot.referenceYear}
          />
        }
      />
    </>
  );
}

function SenatoChapterLabel({
  code,
  name,
  subtitle,
}: {
  code: string;
  name: string;
  subtitle?: string;
}) {
  return (
    <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <span
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-muted-foreground group-open:rotate-90"
      >
        ›
      </span>
      <span className="mt-0.5 shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
        {code}
      </span>
      <span className="min-w-0">
        <span className="block wrap-break-word font-medium">{name}</span>
        {subtitle && <span className="block text-xs text-muted-foreground">{subtitle}</span>}
      </span>
    </summary>
  );
}

function chapterCode(code: string) {
  return code.split('.').map(Number).join('.');
}

function chapterRow(
  chapter: SenatoChapter,
  year: number,
  direction: 'entrate' | 'spese',
  articles: SenatoArticle[],
) {
  const audit = auditByYear[year]?.[`${direction}/${chapter.codice}`];
  const useFinal =
    year > 2024 &&
    chapter.previsione_iniziale_centesimi == null &&
    chapter.previsione_definitiva_centesimi != null;
  return {
    code: `${chapter.tipo}-${chapter.codice}`,
    anchor: `senato-capitolo-${year}-${chapter.tipo}-${chapter.codice}`,
    label: chapter.denominazione,
    before:
      audit?.confronto?.[0] ??
      (audit || chapter.previsione_iniziale_centesimi == null
        ? useFinal
          ? chapter.previsione_definitiva_centesimi! / 100
          : null
        : chapter.previsione_iniziale_centesimi / 100),
    after:
      audit?.confronto?.[1] ??
      (chapter.consuntivo_centesimi == null ? null : chapter.consuntivo_centesimi / 100),
    referenceLabel: audit?.base === 'definitiva' || useFinal ? 'Definitiva' : undefined,
    groupReference:
      chapter.previsione_definitiva_centesimi == null
        ? undefined
        : {
            amount: chapter.previsione_definitiva_centesimi / 100,
            label: 'Definitiva',
          },
    breakdown: {
      label: String(year),
      items: [
        ...(chapter.previsione_definitiva_centesimi == null
          ? []
          : [
              {
                name: 'Previsione definitiva del capitolo',
                amount: chapter.previsione_definitiva_centesimi / 100,
              },
            ]),
        ...(articles.length ? [{ heading: 'Sottovoci del capitolo' }] : []),
        ...articles.map((article) => ({
          name: article.codice_rendiconto,
          before:
            article.previsione_iniziale_centesimi == null
              ? null
              : article.previsione_iniziale_centesimi / 100,
          after: article.consuntivo_centesimi == null ? null : article.consuntivo_centesimi / 100,
          description: (
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-mono text-muted-foreground">{article.codice_rendiconto}</span>
              <span>{senatoChartName(article.denominazione)}</span>
              {article.previsione_definitiva_centesimi != null && (
                <span className="text-muted-foreground">
                  Definitiva · {euroFromCents(article.previsione_definitiva_centesimi)}
                </span>
              )}
              <ExternalSource source={article.fonte_preventivo}>Preventivo</ExternalSource>
              <ExternalSource source={article.fonte_rendiconto}>Rendiconto</ExternalSource>
            </span>
          ),
        })),
      ],
    },
    content: (
      <div className="flex items-start gap-1">
        <ChapterDisclosure>
          <SenatoChapterLabel
            code={chapter.codice}
            name={senatoChartName(chapter.denominazione)}
            subtitle={
              chapter.nota_perimetro_preventivo ?? audit?.motivo ?? chapter.spiegazione ?? undefined
            }
          />
          <div className="mt-1 grid gap-2 rounded-md border border-border bg-background/60 p-2">
            {chapter.spiegazione && (
              <p className="text-sm text-muted-foreground">{chapter.spiegazione}</p>
            )}
            <SourceLinks chapter={chapter} />
            {audit && <ChapterAuditDetail audit={audit} />}
          </div>
        </ChapterDisclosure>
        {(chapter.nota_perimetro_preventivo || audit?.motivo || chapter.spiegazione) && (
          <ExplanationTooltip
            label={chapter.denominazione}
            text={chapter.nota_perimetro_preventivo ?? audit?.motivo ?? chapter.spiegazione ?? ''}
          />
        )}
      </div>
    ),
  };
}

function SenatoChapterGrid({ snapshot }: { snapshot: SenatoSnapshot }) {
  const { entrate, spese } = snapshot.payload.capitoli;
  const articlesByChapter = new Map<string, SenatoArticle[]>();
  for (const article of snapshot.payload.articoli ?? []) {
    const [direction, title, chapter] = article.codice_rendiconto.split('.');
    const key = `${direction}.${chapterCode(`${title}.${chapter}`)}`;
    const list = articlesByChapter.get(key) ?? [];
    list.push(article);
    articlesByChapter.set(key, list);
  }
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
    { id: 'corrente', badge: 'I', label: 'Spese correnti', chapters: current },
    { id: 'capitale', badge: 'II', label: 'Spese in conto capitale', chapters: capital },
    { id: 'altre-spese', badge: '—', label: 'Altre spese', chapters: other },
    { id: 'giro', badge: 'III', label: 'Partite di giro', chapters: giro },
    { id: 'entrate', badge: 'E', label: 'Entrate', chapters: entrate },
  ].filter(({ chapters }) => chapters.length > 0);

  return (
    <section className="grid gap-4" aria-labelledby="senato-expenses">
      <div className="grid gap-1">
        <h2 id="senato-expenses" className="text-lg font-semibold">
          Preventivo e consuntivo {snapshot.referenceYear} per capitolo
        </h2>
        <p className="text-sm text-muted-foreground">
          La tabella confronta la previsione con il consuntivo. La previsione definitiva, quando
          usata come riferimento, è indicata nella riga. Apri un capitolo per vedere le fonti.
        </p>
      </div>
      <ChapterGrid
        year={snapshot.referenceYear}
        beforeLabel="Previsione"
        afterLabel="Consuntivo"
        showComparableSubtotal
        groupPrefix={`senato-${snapshot.referenceYear}`}
        caption={`Previsione e consuntivo per capitolo, Senato ${snapshot.referenceYear}`}
        requireCompleteGroup
        groups={groups.map(({ id, label, badge, chapters }) => ({
          id,
          badge,
          label,
          income: id === 'entrate',
          rows: chapters.map((chapter) =>
            chapterRow(
              chapter,
              snapshot.referenceYear,
              id === 'entrate' ? 'entrate' : 'spese',
              articlesByChapter.get(
                `${id === 'entrate' ? 'E' : 'S'}.${chapterCode(chapter.codice)}`,
              ) ?? [],
            ),
          ),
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

  if (
    !unassociated.length &&
    !suspended.length &&
    !ambiguous.length &&
    !unassociatedBudget.length
  ) {
    return <p className="text-sm text-muted-foreground">Dettaglio per articolo non disponibile.</p>;
  }

  return (
    <div className="grid gap-3">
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

export function SenatoDetailContent({
  snapshot,
  previous,
  archive,
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
  archive?: SenatoDocument;
}) {
  const payload = snapshot.payload;
  const year = snapshot.referenceYear;

  return (
    <div className="grid gap-4">
      <PersonnelSeries document={archive ?? payload} year={year} />
      <SenatoYearSummary
        snapshot={snapshot}
        history={[...(previous ? [previous] : []), snapshot]}
        previous={previous}
      />
      <BudgetDocumentLinks
        sources={[
          {
            label: `Preventivo ${year} (PDF)`,
            href:
              payload.fonti?.find(({ id }) => id === 'preventivo')?.url ??
              (year === 2025 ? archive?.dettaglio_preventivo_2025?.fonte_url : null),
          },
          {
            label: `Consuntivo ${year} (PDF)`,
            href: payload.fonti?.find(({ id }) => id === 'rendiconto')?.url,
          },
        ]}
      />
      <SettlementLink year={year} />
      <SenatoClosedBudget
        year={year}
        document={payload}
        archive={archive}
        annual={<SenatoChapterGrid snapshot={snapshot} />}
      />
      <details className="camera-budget-panel">
        <summary className="cursor-pointer text-sm font-semibold">
          Pagamenti, accantonamenti e verifiche documentali
        </summary>
        <div className="mt-4 grid gap-4">
          <SenatoPayments document={payload} year={year} />
          <section className="grid gap-3" aria-labelledby="senato-articles">
            <div className="grid gap-1">
              <h2 id="senato-articles" className="text-lg font-semibold">
                Verifiche sulle sottovoci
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
      </details>
      {senatoAnnualBudgets[year] && (
        <details className="camera-budget-panel">
          <summary className="cursor-pointer text-sm font-semibold">
            Quadro del preventivo iniziale
          </summary>
          <div className="mt-4">
            <SenatoForecastClosing document={archive ?? payload} year={year} />
          </div>
        </details>
      )}
    </div>
  );
}

function SettlementLink({ year }: { year: number }) {
  return (
    <a className="w-fit text-sm underline underline-offset-4" href="#confronto-consuntivi">
      Confronto {year - 1}–{year} per capitolo
    </a>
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

  const chartItems = (yearChapters ?? []).flatMap((chapter): SpendingItem[] => {
    const audit = auditByYear[year]?.[`${chapter.direzione}/${chapter.codice}`];
    const value = audit
      ? audit.confronto?.[1]
      : chapter.confronto_automatico_ammesso
        ? parseEuroAmount(chapter.consuntivo_euro)
        : null;
    if (
      chapter.direzione !== 'spese' ||
      (chapter.titolo_bilancio !== 1 && chapter.titolo_bilancio !== 2) ||
      value == null ||
      value <= 0
    )
      return [];
    return [
      {
        code: chapter.codice,
        name: senatoChartName(chapter.denominazione),
        title: senatoChartCategory(year, chapter.codice, chapter.titolo_bilancio === 2),
        amount: Math.round(value * 100),
      },
    ];
  });

  return (
    <div className="grid gap-4">
      <PersonnelSeries document={document} year={year} />
      <SenatoBudgetFlow document={document} historical={record} />
      <AnnualBudgetOverview
        summary={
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
        }
        chart={
          chartItems.length ? (
            <SpendingChart
              items={chartItems}
              priorItems={[]}
              groups={senatoChartGroups}
              officialTotal={gross == null ? null : Math.round(gross * 100)}
              forecast={false}
              year={year}
              measureLabel="Consuntivo"
              amountLabel="Importo consuntivo"
              comparisonNote="Confronto per capitolo non disponibile."
              perimeterNote="Totale lordo dei titoli I–II. Risparmi da riversare separati, se presenti; partite di giro escluse."
            />
          ) : (
            <p className="camera-budget-panel" role="status">
              Ripartizione non disponibile per il {year}.
            </p>
          )
        }
        closing={<SenatoYearClosing document={document} record={record} year={year} />}
      />
      <BudgetDocumentLinks sources={[{ label: `Consuntivo ${year} (PDF)`, href: sourceHref }]} />
      {year > 2015 && <SettlementLink year={year} />}
      <SenatoClosedBudget
        year={year}
        document={document}
        annual={
          historicalChapters && yearChapters?.length ? (
            <SenatoHistoricalChapterGrid chapters={yearChapters} year={year} />
          ) : (
            <section className="camera-budget-panel" aria-labelledby="senato-no-chapters">
              <h2 id="senato-no-chapters" className="font-semibold">
                Dettaglio per capitolo non disponibile
              </h2>
              <p className="text-sm text-muted-foreground">
                La serie ufficiale del {year} riporta i totali dei titoli I–II.
              </p>
            </section>
          )
        }
      />
      <details className="camera-budget-panel">
        <summary className="cursor-pointer text-sm font-semibold">
          Pagamenti effettivi e accantonamenti
        </summary>
        <div className="mt-4">
          <SenatoPayments document={document} year={year} />
        </div>
      </details>
      {limits
        .filter((note) => note.includes(String(year)))
        .map((note) => (
          <p key={note} className="text-sm text-muted-foreground">
            {note}
          </p>
        ))}
      <details className="camera-budget-panel">
        <summary className="cursor-pointer text-sm font-semibold">
          Quadro del preventivo iniziale
        </summary>
        <div className="mt-4">
          <SenatoForecastClosing document={document} year={year} />
        </div>
      </details>
    </div>
  );
}

function SenatoHistoricalChapterGrid({
  chapters,
  year,
}: {
  chapters: SenatoHistoricChapter[];
  year: number;
}) {
  const findings = chapters.flatMap((chapter) => {
    const finding = auditByYear[year]?.[`${chapter.direzione}/${chapter.codice}`];
    return finding ? [finding] : [];
  });
  const recovered = findings.filter(({ confronto }) => confronto != null).length;
  const suspended = findings.length - recovered;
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
    const roman = ['I', 'II', 'III'][first.titolo_bilancio - 1] ?? String(first.titolo_bilancio);
    return {
      id,
      badge: first.direzione === 'entrate' ? `E-${roman}` : roman,
      label: titleName(first),
      income: first.direzione === 'entrate',
      rows: rows.map((chapter) => {
        const value = parseEuroAmount(chapter.consuntivo_euro);
        const verified = chapter.confronto_automatico_ammesso === true;
        const initial = parseEuroAmount(chapter.previsione_iniziale_euro);
        const summaryColumns = chapter.confronto_consuntivo_riepilogo?.colonne_testuali;
        const summaryInitial = summaryColumns?.length === 5 ? summaryColumns[0] : undefined;
        const readSummaryAmount = (amount: string | undefined) =>
          amount && /^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}$/.test(amount)
            ? parseEuroAmount(amount.replaceAll('.', '').replace(',', '.'))
            : null;
        const confirmedInitial = verified ? readSummaryAmount(summaryInitial) : null;
        const comparable = initial != null && initial === confirmedInitial && value != null;
        const audit = auditByYear[year]?.[`${chapter.direzione}/${chapter.codice}`];
        const auditedComparison = audit?.confronto;
        const reconciled = audit?.riconciliato_da_sottovoci === true && auditedComparison != null;
        const definitive = parseEuroAmount(chapter.previsione_definitiva_euro);
        const definitiveReference =
          audit?.base === 'definitiva'
            ? auditedComparison?.[0]
            : (!audit || auditedComparison) &&
                (verified || auditedComparison) &&
                definitive != null &&
                definitive === readSummaryAmount(summaryColumns?.[1])
              ? definitive
              : undefined;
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
          ...(chapter.conflitto_fonte && !reconciled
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
        const accountingRows = [
          { name: 'Previsione iniziale riportata', value: initial },
          {
            name:
              definitiveReference == null
                ? 'Previsione definitiva · non verificata'
                : 'Previsione definitiva riportata',
            value: definitive,
          },
          { name: 'Consuntivo riconciliato', value: reconciled ? auditedComparison[1] : null },
          {
            name: 'Consuntivo riportato nel prospetto',
            value: reconciled && auditedComparison[1] === value ? null : value,
          },
          { name: 'Economia riportata', value: parseEuroAmount(chapter.economia_euro) },
          {
            name: 'Prelievo dal fondo di riserva riportato',
            value: parseEuroAmount(chapter.prelievo_fondo_riserva_euro),
          },
        ].flatMap(({ name, value }) => (value == null ? [] : [{ name, amount: value }]));
        const historicalSubtitle = audit
          ? auditedComparison
            ? reconciled
              ? 'Importo riconciliato'
              : audit.motivo
            : `Confronto sospeso · ${audit.motivo}`
          : !comparable
            ? 'Confronto sospeso'
            : undefined;
        return {
          code: rowKey,
          anchor: `senato-${year}-${rowKey.replace(/[^a-zA-Z0-9]+/g, '-')}`,
          label: chapter.denominazione,
          before: auditedComparison?.[0] ?? (!audit && comparable ? initial : null),
          after: auditedComparison?.[1] ?? (verified ? value : null),
          referenceLabel: audit?.base === 'definitiva' ? 'Definitiva' : undefined,
          groupReference:
            definitiveReference == null
              ? undefined
              : { amount: definitiveReference, label: 'Definitiva' },
          breakdown: accountingRows.length
            ? {
                label: String(year),
                items: [{ heading: 'Dati contabili del capitolo' }, ...accountingRows],
              }
            : undefined,
          content: (
            <div className="flex items-start gap-1">
              <ChapterDisclosure>
                <SenatoChapterLabel
                  code={chapter.codice}
                  name={senatoChartName(chapter.denominazione)}
                  subtitle={historicalSubtitle}
                />
                {sourceLinks.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-3 rounded-md border border-border bg-background/60 p-2 text-xs">
                    {sourceLinks.map(({ href, label }) => (
                      <ExternalSource key={`${href}-${label}`} source={{ url: href }}>
                        {label}
                      </ExternalSource>
                    ))}
                  </div>
                )}
              </ChapterDisclosure>
              <ExplanationTooltip
                label={senatoChartName(chapter.denominazione)}
                text={
                  audit?.motivo ??
                  'Importi riportati nel capitolo del rendiconto. Apri la riga per consultare i dati contabili e le fonti.'
                }
              />
            </div>
          ),
          expandedContent: (
            <div className="grid gap-3 p-3 text-sm">
              {audit ? (
                <ChapterAuditDetail audit={audit} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {comparable
                    ? 'Previsione iniziale e consuntivo coincidono tra prospetto analitico e riepilogo. La previsione definitiva resta da verificare.'
                    : 'Previsione iniziale o consuntivo senza doppio riscontro: scostamento sospeso.'}
                </p>
              )}
              {!reconciled && chapter.confronto_consuntivo_riepilogo?.esito && (
                <p className="text-xs text-muted-foreground">
                  Riscontro col riepilogo:{' '}
                  {verified
                    ? 'coincidente'
                    : `sospeso (${chapter.confronto_consuntivo_riepilogo.esito})`}
                  .
                </p>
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
            </div>
          ),
        };
      }),
    };
  });

  return (
    <section className="grid gap-3" aria-labelledby="senato-historic-chapters">
      <div className="grid gap-1">
        <h2 id="senato-historic-chapters" className="text-lg font-semibold">
          Preventivo e consuntivo {year} per capitolo
        </h2>
        <p className="text-sm text-muted-foreground">
          Lo scostamento confronta la previsione con il consuntivo dello stesso anno quando gli
          importi sono verificati. Se si usa la previsione definitiva, la riga lo indica.
        </p>
        <p className="text-xs text-muted-foreground">
          Verifica dei documenti originali · {recovered} recuperati · {suspended} sospesi. Le
          sottovoci candidate sono escluse.
        </p>
      </div>
      <ChapterGrid
        groups={groups}
        year={year}
        beforeLabel="Previsione"
        afterLabel="Consuntivo"
        showComparableSubtotal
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

function savingsBudget(row: SenatoHistoryRow, historical: SenatoDocument) {
  const document = row.snapshot?.payload ?? historical;
  const chapter =
    document.esercizio === row.year
      ? document.capitoli.spese.find(
          ({ codice, denominazione }) =>
            normalizeSenatoChapterCode(codice) === '1.0' &&
            denominazione.trim().toLowerCase() === 'risparmi',
        )
      : undefined;
  if (chapter) {
    const source = chapter.fonte;
    const forecast = chapter.fonti_preventivo;
    const actualHref = sourcePageUrl(source?.url, source?.pagina_pdf ?? source?.pagine_pdf?.[0]);
    return {
      amount:
        centsToEuros(chapter.previsione_iniziale_centesimi) ??
        parseEuroAmount(row.forecast?.risparmi_previsti_euro),
      plannedHref:
        sourcePageUrl(forecast?.url, forecast?.pagina_pdf ?? forecast?.pagine_pdf?.[0]) ??
        sourcePageUrl(row.forecast?.fonte_url, row.forecast?.pagina_pdf),
      actualHref,
    };
  }
  const historicalChapter = historical.capitoli_storici?.capitoli?.find(
    ({ esercizio, direzione, codice, denominazione }) =>
      esercizio === row.year &&
      direzione === 'spese' &&
      normalizeSenatoChapterCode(codice) === '1.0' &&
      denominazione.trim().toLowerCase() === 'risparmi',
  );
  if (historicalChapter?.confronto_automatico_ammesso) {
    const summary = historicalChapter.fonti_denominazione?.find(({ tipo }) => tipo === 'riepilogo');
    const audit = auditByYear[row.year]?.[`spese/${historicalChapter.codice}`];
    const href = sourcePageUrl(summary?.url, summary?.pagina_pdf);
    return {
      amount:
        parseEuroAmount(historicalChapter.previsione_iniziale_euro) ??
        (audit?.base !== 'definitiva' ? (audit?.confronto?.[0] ?? null) : null),
      plannedHref: href,
      actualHref: href,
    };
  }
  // The analytical series omits chapter 1.00 for 2022. The official summary reports both values as zero.
  if (row.year === 2022 && parseEuroAmount(row.annual?.risparmi_inclusi_nel_lordo_euro) === 0) {
    const href = sourcePageUrl(row.annual?.fonte_url, 27);
    return { amount: 0, plannedHref: href, actualHref: href };
  }
  return {
    amount: parseEuroAmount(row.forecast?.risparmi_previsti_euro),
    plannedHref: sourcePageUrl(row.forecast?.fonte_url, row.forecast?.pagina_pdf),
    actualHref: sourcePageUrl(row.annual?.fonte_url, row.annual?.pagina_pdf),
  };
}

function SnapshotHistory({
  historical,
  history,
  snapshots,
}: {
  historical: SenatoSnapshot;
  history: SenatoHistoryEntry[];
  snapshots: SenatoSnapshot[];
}) {
  const rows = new Map<number, SenatoHistoryRow>();
  const series = historical.payload.serie_annuale;
  for (const row of series?.consuntivi ?? []) {
    rows.set(row.esercizio, { year: row.esercizio, annual: row });
  }
  if (series?.preventivo_2025) {
    const row = rows.get(2025) ?? { year: 2025 };
    rows.set(2025, { ...row, forecast: series.preventivo_2025 });
  }
  for (const snapshot of snapshots) {
    const row = rows.get(snapshot.referenceYear) ?? { year: snapshot.referenceYear };
    row.snapshot = snapshot;
    const actual = senatoImportedActual(snapshot.payload);
    if (actual) row.annual = actual;
    if (snapshot.payload.tipo_documento === 'preventivo') {
      const { net, gross, savings } = getSenatoDocumentSpending(snapshot.payload);
      row.forecast = {
        spese_nette_euro: net?.toString(),
        spese_lorde_euro: gross?.toString(),
        risparmi_previsti_euro: savings?.toString(),
        fonte_url: snapshot.payload.fonti?.find(({ id }) => id === 'preventivo')?.url,
      };
    }
    rows.set(snapshot.referenceYear, row);
  }
  for (const entry of history) {
    if (!rows.has(entry.referenceYear))
      rows.set(entry.referenceYear, { year: entry.referenceYear });
  }
  const orderedRows = [...rows.values()].sort((a, b) => b.year - a.year);
  if (!orderedRows.length) return null;
  const firstYear = orderedRows[orderedRows.length - 1]!.year;
  const lastYear = orderedRows[0]!.year;

  const forecastDetail =
    snapshots.find(({ referenceYear }) => referenceYear === 2025)?.payload
      .dettaglio_preventivo_2025 ?? historical.payload.dettaglio_preventivo_2025;

  const spend = orderedRows.map((row) => {
    const budget = senatoAnnualBudgets[row.year];
    const planned = parseEuroAmount(row.forecast?.spese_lorde_euro) ?? budget?.gross ?? null;
    const plannedNet = parseEuroAmount(row.forecast?.spese_nette_euro) ?? budget?.net ?? null;
    const actual = parseEuroAmount(row.annual?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro);
    const actualNet = parseEuroAmount(row.annual?.consuntivo_spese_titoli_I_II_netto_risparmi_euro);
    const split = getSenatoPaymentSplit(row.year, row.annual);
    const paid = centsToEuros(split?.paid);
    const actualHref = sourcePageUrl(row.annual?.fonte_url, row.annual?.pagina_pdf);
    return {
      row,
      planned,
      plannedNet,
      actual,
      actualNet,
      paid: paid != null && (actualNet == null || paid <= actualNet) ? paid : null,
      paidHref: split?.source ?? actualHref,
      paidComputed: split?.paidComputed,
      paidSources: split?.paidComputed ? getSenatoPaymentSources(split) : [],
      difference:
        planned == null || actual == null
          ? null
          : Math.round(actual * 100) - Math.round(planned * 100),
      plannedHref:
        sourcePageUrl(row.forecast?.fonte_url, row.forecast?.pagina_pdf) ??
        (budget
          ? `https://www.senato.it/service/PDF/PDFServer/BGT/${budget.pdf}.pdf#page=${budget.grossPage ?? budget.page}`
          : null),
      actualHref,
    };
  });
  const previousByYear = new Map(spend.map((entry) => [entry.row.year, entry]));
  const labels = ['Preventivo iniziale', 'Spesa a rendiconto', 'Scostamento dal preventivo'];

  function amount(value: number | null, href: string | null, label: string) {
    if (value == null) return <span aria-label="Dato non disponibile">N/D</span>;
    const formatted = formatEuroAmount(String(value));
    return href ? (
      <a
        href={href}
        className="underline decoration-border underline-offset-4 hover:decoration-current"
        aria-label={`${label}, ${formatted}. Fonte ufficiale`}
      >
        {formatted}
      </a>
    ) : (
      formatted
    );
  }

  return (
    <>
      <BudgetHistoryTable
        title="Spesa anno per anno"
        description="Valori lordi dei titoli I–II. I pagamenti effettivi e i valori netti sono indicati a parte. Lo scostamento confronta preventivo e rendiconto dello stesso anno. Il divario confronta la distanza dal preventivo fra due anni, sia sopra sia sotto."
      >
        <caption className="sr-only">
          Serie annuale del bilancio del Senato dal {firstYear} al {lastYear}
        </caption>
        <thead className="border-b border-border bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" rowSpan={2} className="text-left">
              Anno
            </th>
            {labels.map((label) => (
              <th
                key={label}
                scope="colgroup"
                colSpan={2}
                className="border-s border-border text-center"
              >
                {label}
              </th>
            ))}
          </tr>
          <tr className="border-t border-border text-xs">
            {labels.map((label, index) => (
              <Fragment key={label}>
                <th scope="col" className="border-s border-border text-right">
                  <span className="sr-only">{label} · </span>Importo
                </th>
                <th scope="col" className="text-right">
                  <span className="sr-only">{label} · </span>
                  {index === 2 ? 'Divario vs anno prec.' : '% su anno prec.'}
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {spend.map(
            ({
              row,
              planned,
              plannedNet,
              actual,
              actualNet,
              paid,
              paidComputed,
              paidSources,
              difference,
              plannedHref,
              actualHref,
              paidHref,
            }) => {
              const { year } = row;
              const prior = previousByYear.get(year - 1);
              const detailAvailable =
                row.snapshot != null ||
                (row.annual != null && year >= 2015 && year <= 2023) ||
                (year === 2025 && forecastDetail != null);
              const toCents = (value: number | null | undefined) =>
                value == null ? null : Math.round(value * 100);
              const previousYear = year - 1;
              return (
                <tr key={year} className="hover:bg-muted/40">
                  <th scope="row" className="text-left">
                    {detailAvailable ? (
                      <Link
                        href={`/economia/senato/${year}`}
                        className="inline-flex items-center gap-2 font-semibold underline decoration-border underline-offset-4 hover:decoration-current"
                        aria-label={`Apri il bilancio del Senato ${year}`}
                      >
                        {year} <span aria-hidden="true">↗</span>
                      </Link>
                    ) : (
                      <span className="font-semibold">{year}</span>
                    )}
                    {!row.annual && row.forecast && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Preventivo
                      </span>
                    )}
                    {row.snapshot?.payload.tipo_documento && (
                      <time
                        className="block text-xs font-normal text-muted-foreground"
                        dateTime={row.snapshot.importedAt}
                      >
                        Importato il {formatSenatoImportDate(row.snapshot.importedAt)}
                      </time>
                    )}
                  </th>
                  <td className="border-s border-border text-right font-medium tabular-nums">
                    {amount(planned, plannedHref, `Preventivo ${year}`)}
                    {plannedNet != null && plannedNet !== planned && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {year === 2022
                          ? 'Al netto dei fondi già contabilizzati'
                          : 'Al netto dei risparmi'}{' '}
                        {formatEuroAmount(String(plannedNet))}
                      </span>
                    )}
                  </td>
                  <td className="text-right">
                    <AnnualVariation
                      year={year}
                      label="Preventivo"
                      current={toCents(planned)}
                      previous={toCents(prior?.planned)}
                      previousLabel={`Preventivo ${previousYear}`}
                      currentLabel={`Preventivo ${year}`}
                    />
                  </td>
                  <td className="border-s border-border text-right font-semibold tabular-nums">
                    {!row.annual && row.forecast ? (
                      <span className="text-xs font-normal text-muted-foreground">
                        Rendiconto atteso
                      </span>
                    ) : (
                      amount(actual, actualHref, `Rendiconto ${year}`)
                    )}
                    {actualNet != null && actualNet !== actual && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Al netto dei risparmi {formatEuroAmount(String(actualNet))}
                      </span>
                    )}
                    {paid != null && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {paidComputed ? 'Pagato (ricostruito)' : 'Pagato'}{' '}
                        {amount(
                          paid,
                          paidComputed ? null : paidHref,
                          `Pagamenti effettivi ${year}`,
                        )}
                        {paidSources.map(
                          ({ href, label }) =>
                            href && (
                              <a
                                key={href}
                                href={href}
                                className="block underline decoration-border underline-offset-4 hover:decoration-current"
                              >
                                {label}
                              </a>
                            ),
                        )}
                      </span>
                    )}
                    {row.annual && paid == null && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Pagato non separato
                      </span>
                    )}
                  </td>
                  <td className="text-right">
                    <AnnualVariation
                      year={year}
                      label="Spesa a rendiconto"
                      current={toCents(actual)}
                      previous={toCents(prior?.actual)}
                      previousLabel={`Rendiconto ${previousYear}`}
                      currentLabel={`Rendiconto ${year}`}
                    />
                    {paid != null && (
                      <div className="mt-1 flex justify-end gap-1">
                        <span className="text-xs text-muted-foreground">Pagato</span>
                        <AnnualVariation
                          year={year}
                          label="Pagamenti effettivi"
                          current={toCents(paid)}
                          previous={toCents(prior?.paid)}
                          previousLabel={`Pagato ${previousYear}`}
                          currentLabel={`Pagato ${year}`}
                        />
                      </div>
                    )}
                  </td>
                  <td className="border-s border-border text-right">
                    {difference == null ? (
                      <span aria-label="Dato non disponibile">N/D</span>
                    ) : (
                      <Difference before={planned} after={actual} budget />
                    )}
                  </td>
                  <td className="text-right">
                    <BudgetGapVariation
                      year={year}
                      current={difference}
                      previous={prior?.difference ?? null}
                    />
                  </td>
                </tr>
              );
            },
          )}
        </tbody>
      </BudgetHistoryTable>
      <details className="camera-budget-panel">
        <summary className="cursor-pointer text-sm font-semibold">
          Risparmi da riversare allo Stato
        </summary>
        <div className="mt-4">
          <BudgetHistoryTable
            title="Voce «Risparmi»"
            description="Stanziamento iniziale e importo a rendiconto della voce da riversare allo Stato, con rimando alle pagine ufficiali."
            compact
          >
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="text-left">
                  Anno
                </th>
                <th scope="col" className="text-right">
                  Stanziamento iniziale
                </th>
                <th scope="col" className="text-right">
                  A consuntivo
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orderedRows.map((row) => {
                const {
                  amount: forecast,
                  plannedHref,
                  actualHref,
                } = savingsBudget(row, historical.payload);
                const actual = parseEuroAmount(row.annual?.risparmi_inclusi_nel_lordo_euro);
                return (
                  <tr key={row.year}>
                    <th scope="row" className="text-left">
                      {row.year}
                    </th>
                    <td className="text-right tabular-nums">
                      {amount(forecast, plannedHref, `Stanziamento iniziale risparmi ${row.year}`)}
                    </td>
                    <td className="text-right tabular-nums">
                      {amount(actual, actualHref, `Risparmi a consuntivo ${row.year}`)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </BudgetHistoryTable>
        </div>
      </details>
    </>
  );
}
function PersonnelSeries({ document, year }: { document: SenatoDocument; year?: number }) {
  const forecast = year === 2025 ? document.dettaglio_preventivo_2025 : undefined;
  const forecastArticles = new Map(forecast?.articoli?.map((row) => [row.codice, row]) ?? []);
  function spendingRows(items: readonly (readonly [string, string])[]) {
    return items.map(([suffix, label]) => {
      const code = `S.01.01.${suffix}`;
      const item = forecastArticles.get(code);
      const value = parseEuroAmount(item?.previsione_iniziale_euro);
      return {
        code,
        label,
        amount: value == null ? null : Math.round(value * 100),
        href: sourcePageUrl(item?.fonte_url ?? forecast?.fonte_url, item?.pagina_pdf),
      };
    });
  }
  const data = document.serie_personale;
  const staff = [...(data?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestStaff = year ? staff.find((row) => row.anno === year) : staff.at(-1);
  const senatorData = document.serie_senatori;
  const senators = [...(senatorData?.serie ?? [])].sort((a, b) => a.anno - b.anno);
  const latestSenators = year ? senators.find((row) => row.anno === year) : senators.at(-1);
  // Dati Senato, interrogazioni 16 e 15 al 31 dicembre 2025. I 5 senatori a vita sono inclusi nei 205.
  const forecastSenators = latestSenators?.in_carica_totale ?? 205;
  const forecastSenatorsDate = latestSenators?.data ?? '2025-12-31';
  const senatorSource =
    senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte)
      ? senatorData.fonte
      : 'https://dati.senato.it/DatiSenato/browse/6?legislatura=19&testo_generico=11';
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
          {forecast ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <p className="mt-1 text-xl font-semibold tabular-nums">200</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Seggi elettivi previsti dalla Costituzione
                </p>
                <a
                  className="mt-1 inline-block text-sm underline underline-offset-4"
                  href="https://www.senato.it/istituzione/la-costituzione/parte-ii/titolo-i/sezione-i/articolo-57"
                >
                  Fonte ufficiale
                </a>
              </div>
              <div className="min-w-0 border-s border-border ps-3">
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {peopleNumber.format(forecastSenators)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Senatori in carica al {formatDate(forecastSenatorsDate)} ·{' '}
                  {latestSenators?.senatori_a_vita_inclusi ?? 5} a vita inclusi
                </p>
                <a
                  className="mt-1 inline-block text-sm underline underline-offset-4"
                  href={senatorSource}
                >
                  Fonte ufficiale · Mandati parlamentari
                </a>
              </div>
            </div>
          ) : latestSenators ? (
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
          {!forecast && senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte) && (
            <ExternalSource source={{ url: senatorData.fonte }}>Fonte ufficiale</ExternalSource>
          )}
          {forecast && (
            <BudgetPeopleSpending
              label="Spesa prevista · 2025"
              rows={spendingRows([
                ['01', 'Indennità parlamentare'],
                ['02', 'Indennità di ufficio'],
                ['03', 'Altre indennità'],
                ['04', 'Diaria'],
                ['05', 'Rimborso forfetario'],
                ['06', 'Dotazione informatica'],
                ['07', 'Rimborsi del mandato'],
                ['08', 'Rimborsi di servizio'],
              ])}
            />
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
          {forecast && (
            <BudgetPeopleSpending
              label="Spesa prevista · 2025"
              rows={spendingRows([
                ['09', 'Stipendi, indennità e nuove assunzioni'],
                ['13', 'Personale dell’Amministrazione non di ruolo'],
                ['15', 'Assunzioni programmate'],
              ])}
            />
          )}
        </BudgetPeopleCard>
      </div>
      {!forecast && observations.length > 0 && (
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
  const historical = years.find(({ referenceYear }) => referenceYear === 2024) ?? latest;
  const actual = years.find(
    ({ payload, referenceYear }) =>
      referenceYear === 2025 && payload.tipo_documento === 'rendiconto',
  );
  const forecast = years.find(
    ({ payload, referenceYear }) =>
      referenceYear === 2026 && payload.tipo_documento === 'preventivo',
  );
  const awaiting =
    !actual && !forecast
      ? 'Bilancio interno 2026 e rendiconto 2025'
      : !actual
        ? 'Rendiconto 2025'
        : !forecast
          ? 'Bilancio interno 2026'
          : null;
  return (
    <div className="grid gap-4">
      <PersonnelSeries document={historical.payload} />
      {awaiting && (
        <p className="text-sm text-muted-foreground">
          {awaiting} in attesa dei documenti ufficiali.{' '}
          <a
            className="underline underline-offset-4"
            href="https://www.senato.it/leggi-e-documenti/attivita-non-legislative/documenti-non-legislativi?flagNumerato=1&tipoDoc=2633&sottoTipoDoc=0"
          >
            Catalogo del Senato
          </a>
        </p>
      )}
      <SnapshotHistory historical={historical} history={history} snapshots={years} />
      <SenatoPayments document={historical.payload} latestActual={actual?.payload} />
    </div>
  );
}

// Denominazioni del Doc. VIII n. 6, prospetto delle spese, pp. 13–18.
const forecastChapterNames: Record<string, string> = {
  '1.1': 'Emolumenti',
  '1.2': 'Spese per il semestre italiano di Presidenza dell’Unione Europea',
  '1.3': 'Attività delle Commissioni e Trasferimento ai Gruppi parlamentari',
  '1.4': 'Cerimoniale e rappresentanza',
  '1.5': 'Ricerche, documentazione e informazione',
  '1.6': 'Comunicazione istituzionale',
  '1.7': 'Servizi informatici',
  '1.8': 'Servizi assicurativi',
  '1.9': 'Servizi di ristorazione',
  '1.10': 'Servizi di mobilità, trasporto e spedizione',
  '1.11': 'Servizi di supporto funzionale',
  '1.12': 'Locazioni e utenze',
  '1.13': 'Servizi logistici',
  '1.14': 'Manutenzione ordinaria',
  '1.15': 'Beni e materiali di consumo',
  '1.16': 'Contributi e sussidi',
  '1.17': 'Oneri non ripartibili',
  '1.18': 'Fondo di riserva di parte corrente',
  '1.19': 'Spese previdenziali',
  '2.22': 'Beni immobiliari',
  '2.23': 'Acquisto di beni mobili inventariati',
  '2.24': 'Opere di manutenzione straordinaria',
  '2.25': 'Patrimonio della Biblioteca e dell’Archivio storico del Senato',
  '2.26': 'Fondo di riserva in conto capitale',
};

const forecastRevenueNames: Record<string, string> = {
  '1.1': 'Dotazione ordinaria',
  '1.2': 'Altri trasferimenti',
  '2.3': 'Rimborsi da Istituzioni e Enti',
  '2.4': 'Ritenute e contributi relativi al trattamento previdenziale dei Senatori',
  '2.5': 'Ritenute e contributi relativi al trattamento previdenziale del personale di ruolo',
  '2.6': 'Interessi attivi',
  '2.7': 'Cessione di beni dell’Amministrazione',
  '2.8': 'Entrate diverse',
};

export function SenatoForecast2025Content({
  snapshot,
  previous,
  header,
}: {
  snapshot: SenatoSnapshot;
  previous?: SenatoSnapshot | null;
  header: ReactNode;
}) {
  const detail = snapshot.payload.dettaglio_preventivo_2025;
  if (!detail) return null;
  const savingsArticle = detail.articoli?.find(({ codice }) => codice === 'S.01.01.00');
  const savings = parseEuroAmount(savingsArticle?.previsione_iniziale_euro);
  const splitSavings =
    savingsArticle != null &&
    savings != null &&
    savings === parseEuroAmount(detail.controlli?.risparmi_euro);
  const totals = [
    ...(detail.totali_capitolo ?? []),
    ...(splitSavings
      ? [
          {
            direzione: 'spese',
            capitolo: '1.00',
            totale_euro: savingsArticle.previsione_iniziale_euro,
            fonte_url: savingsArticle.fonte_url,
            pagina_pdf: savingsArticle.pagina_pdf,
          },
        ]
      : []),
  ];
  const reference =
    previous?.referenceYear === 2024
      ? previous.payload
      : snapshot.referenceYear === 2024
        ? snapshot.payload
        : null;
  const referenceRecord = reference?.serie_annuale?.consuntivi?.find(
    ({ esercizio }) => esercizio === 2024,
  );
  const referenceUrl =
    sourcePageUrl(referenceRecord?.fonte_url, referenceRecord?.pagina_pdf) ??
    reference?.fonti?.find(({ id }) => id === 'rendiconto')?.url;
  const forecastUrl = sourcePageUrl(
    detail.fonte_url,
    detail.totali_capitolo?.find(({ direzione }) => direzione === 'spese')?.pagina_pdf,
  );
  const nameKey = (name: string) =>
    senatoChartName(name)
      .toLocaleLowerCase('it-IT')
      .replaceAll(/\bAll\b/gi, '')
      .replaceAll(/[^\p{L}\p{N}]/gu, '')
      .trim();
  const priorChapters = new Map<string, SenatoChapter>(
    (['entrate', 'spese'] as const).flatMap((direction) =>
      (reference?.capitoli[direction] ?? []).map(
        (chapter) => [`${direction}/${chapterCode(chapter.codice)}`, chapter] as const,
      ),
    ),
  );
  const priorArticles = new Map<string, SenatoArticle>(
    (reference?.articoli ?? []).map((article) => {
      const [direction, ...parts] = article.codice_rendiconto.split('.');
      return [`${direction}.${chapterCode(parts.join('.'))}`, article] as const;
    }),
  );
  const equivalentHeadings = new Set(['spese/1.4', 'spese/2.25', 'entrate/2.3', 'entrate/2.5']);
  // The three 2024 articles in 1.20 appear under 1.19 in the 2025 proposal.
  const pensionMoves = new Map([
    ['S.1.19.9', 'S.1.20.1'],
    ['S.1.19.10', 'S.1.20.2'],
    ['S.1.19.11', 'S.1.20.3'],
  ]);
  const pensionPrior = priorChapters.get('spese/1.20');
  const pensionMoveVerified =
    [...pensionMoves].every(([newCode, oldCode]) => {
      const now = detail.articoli?.find(({ codice }) => {
        const [direction, ...parts] = codice.split('.');
        return `${direction}.${chapterCode(parts.join('.'))}` === newCode;
      });
      const old = priorArticles.get(oldCode);
      return (
        now &&
        old?.consuntivo_centesimi != null &&
        nameKey(now.denominazione) === nameKey(old.denominazione)
      );
    }) &&
    [...pensionMoves.values()].reduce(
      (sum, code) => sum + (priorArticles.get(code)?.consuntivo_centesimi ?? 0),
      0,
    ) === pensionPrior?.consuntivo_centesimi;

  const forecastGroups = [
    { id: 'I', label: 'Spese correnti', direction: 'spese', prefix: 'S', title: '1' },
    { id: 'II', label: 'Spese in conto capitale', direction: 'spese', prefix: 'S', title: '2' },
    {
      id: 'E-I',
      label: 'Entrate da trasferimenti dello Stato',
      direction: 'entrate',
      prefix: 'E',
      title: '1',
    },
    { id: 'E-II', label: 'Altre entrate', direction: 'entrate', prefix: 'E', title: '2' },
  ].map((group) => ({
    ...group,
    income: group.direction === 'entrate',
    rows: totals
      .filter(
        (chapter) =>
          chapter.direzione === group.direction && chapter.capitolo?.startsWith(`${group.title}.`),
      )
      .map((chapter) => {
        const code = chapterCode(chapter.capitolo!);
        const names = group.direction === 'spese' ? forecastChapterNames : forecastRevenueNames;
        const label =
          group.prefix === 'S' && code === '1.0' ? 'Risparmi' : (names[code] ?? `Capitolo ${code}`);
        const key = `${group.direction}/${code}`;
        const prior = priorChapters.get(key);
        const pension = key === 'spese/1.19';
        const emoluments = key === 'spese/1.1';
        const comparable =
          prior != null &&
          (nameKey(prior.denominazione) === nameKey(label) || equivalentHeadings.has(key)) &&
          (!emoluments || splitSavings) &&
          (!pension || pensionMoveVerified);
        const subtitle =
          comparable && emoluments
            ? 'Risparmi 2025 separati per confrontare lo stesso perimetro.'
            : comparable && pension
              ? 'La base 2024 somma i capitoli 1.19 e 1.20, riuniti nel preventivo 2025.'
              : key === 'spese/1.3'
                ? 'Perimetro cambiato: il preventivo 2025 introduce gli oneri di gestione dei dipendenti della delibera 59/1993.'
                : comparable
                  ? (prior.spiegazione ?? undefined)
                  : 'Confronto 2024 non disponibile per questo capitolo';
        const articles = (detail.articoli ?? []).filter((article) => {
          if (splitSavings && article === savingsArticle)
            return group.prefix === 'S' && code === '1.0';
          const [direction, title, chapterNumber] = article.codice.split('.');
          return direction === group.prefix && chapterCode(`${title}.${chapterNumber}`) === code;
        });
        const publishedAmount = parseEuroAmount(chapter.totale_euro);
        const scopeChanged =
          key === 'spese/1.3' || (pension && !pensionMoveVerified) || (emoluments && !splitSavings);
        return {
          code: `${group.prefix}.${code}`,
          anchor: `senato-2025-${group.prefix}-${code}`,
          label,
          before:
            (comparable || scopeChanged) && prior?.consuntivo_centesimi != null
              ? (prior.consuntivo_centesimi +
                  (pension && pensionMoveVerified
                    ? (pensionPrior?.consuntivo_centesimi ?? 0)
                    : 0)) /
                100
              : null,
          comparisonUnavailable: scopeChanged ? 'Perimetro diverso' : undefined,
          after:
            emoluments && splitSavings && publishedAmount != null
              ? publishedAmount - savings
              : publishedAmount,
          content: (
            <div className="flex items-start gap-1">
              <ChapterDisclosure>
                <SenatoChapterLabel code={code} name={label} subtitle={subtitle} />
                <div className="mt-1 flex flex-wrap gap-3 rounded-md border border-border bg-background/60 p-2 text-xs">
                  <ExternalSource
                    source={{
                      url: chapter.fonte_url ?? detail.fonte_url ?? '',
                      pagina_pdf: chapter.pagina_pdf,
                    }}
                  >
                    Preventivo
                  </ExternalSource>
                  {prior && <ExternalSource source={prior.fonte}>Consuntivo 2024</ExternalSource>}
                  {comparable && pension && (
                    <ExternalSource source={pensionPrior?.fonte}>
                      Consuntivo 2024 · capitolo 1.20
                    </ExternalSource>
                  )}
                </div>
              </ChapterDisclosure>
              {subtitle && <ExplanationTooltip label={label} text={subtitle} />}
            </div>
          ),
          breakdown: {
            label: 'Previsione iniziale',
            items: articles.flatMap((article) => {
              const [direction, ...parts] = article.codice.split('.');
              const articleCode = `${direction}.${chapterCode(parts.join('.'))}`;
              const actual = priorArticles.get(
                pensionMoves.get(articleCode) ??
                  (splitSavings && article === savingsArticle ? 'S.1.0.1' : articleCode),
              );
              const sameArticle =
                actual != null && nameKey(actual.denominazione) === nameKey(article.denominazione);
              return [
                {
                  name: article.codice,
                  before:
                    sameArticle && actual.consuntivo_centesimi != null
                      ? actual.consuntivo_centesimi / 100
                      : null,
                  after: parseEuroAmount(article.previsione_iniziale_euro),
                  description: (
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-muted-foreground">{article.codice}</span>
                      <span>{article.denominazione}</span>
                      <ExternalSource
                        source={{
                          url: article.fonte_url ?? detail.fonte_url ?? '',
                          pagina_pdf: article.pagina_pdf,
                        }}
                      >
                        Preventivo
                      </ExternalSource>
                      {sameArticle && (
                        <ExternalSource source={actual.fonte_rendiconto}>
                          Consuntivo 2024
                        </ExternalSource>
                      )}
                    </span>
                  ),
                },
              ];
            }),
          },
        };
      }),
  }));

  const spendingRows = forecastGroups
    .filter(({ direction }) => direction === 'spese')
    .flatMap(({ rows }) => rows);
  const comparableRows = spendingRows.filter(
    ({ code, comparisonUnavailable }) => code !== 'S.1.0' && !comparisonUnavailable,
  );
  const forecastItems = spendingRows.flatMap((row) => {
    if (row.after == null) return [];
    const code = row.code.slice(2);
    return [
      {
        code,
        name: row.label,
        amount: Math.round(row.after * 100),
        title: senatoChartCategory(2025, code, code.startsWith('2.')),
      },
    ];
  });
  const referenceRows = new Map(
    spendingRows.flatMap((row) =>
      row.before == null || row.comparisonUnavailable
        ? []
        : [[row.code.slice(2), row.before] as const],
    ),
  );
  const priorItems = forecastItems.flatMap((item) => {
    const amount = referenceRows.get(item.code);
    return amount == null ? [] : [{ ...item, amount: Math.round(amount * 100) }];
  });
  const comparableGroups = senatoChartGroups
    .map(({ id }) => id)
    .filter((group) => {
      const currentCodes = forecastItems
        .filter(({ title }) => title === group)
        .map(({ code }) => code);
      const priorCodes = (reference?.capitoli.spese ?? []).flatMap((chapter) => {
        if (chapter.tipo !== 'spesa_corrente' && chapter.tipo !== 'spesa_capitale') return [];
        if (chapter.consuntivo_centesimi === 0) return [];
        if (senatoChartCategory(2024, chapter.codice, chapter.tipo === 'spesa_capitale') !== group)
          return [];
        const code = chapterCode(chapter.codice);
        return [pensionMoveVerified && code === '1.20' ? '1.19' : code];
      });
      return (
        currentCodes.every((code) => referenceRows.has(code)) &&
        priorCodes.every((code) => currentCodes.includes(code))
      );
    });
  const forecastTotal = parseEuroAmount(detail.controlli?.spese_lorde_euro);
  const previousTotal = parseEuroAmount(
    referenceRecord?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro,
  );

  return (
    <>
      <div className="grid gap-2">
        {header}
        <PersonnelSeries document={snapshot.payload} year={2025} />
      </div>
      <SenatoBudgetFlow document={snapshot.payload} archivedForecast />
      <AnnualBudgetOverview
        summary={
          <ForecastBudgetSummary
            year={2025}
            before={previousTotal}
            after={forecastTotal}
            reference={
              previousTotal == null
                ? 'Il consuntivo 2024 dei titoli I–II non è disponibile nella raccolta.'
                : `Spesa nel consuntivo 2024 ${euroFromCents(Math.round(previousTotal * 100))}. Entrambi i totali coprono i titoli I–II.`
            }
            description={`Il preventivo include ${formatEuroAmount(detail.controlli?.risparmi_euro)} di risparmi da riversare allo Stato. Le spese nette previste sono ${formatEuroAmount(detail.controlli?.spese_nette_euro)}.`}
          />
        }
        chart={
          forecastItems.length > 0 ? (
            <SpendingChart
              items={forecastItems}
              priorItems={priorItems}
              groups={senatoChartGroups}
              officialTotal={forecastTotal == null ? null : Math.round(forecastTotal * 100)}
              comparableGroups={comparableGroups}
              forecast
              year={2025}
              title="Ripartizione delle spese"
              titleId="senato-2025-spending-chart"
              comparisonNote="Variazione rispetto al consuntivo 2024 per i capitoli e le categorie confrontabili."
              perimeterNote="Totale iniziale lordo dei titoli I–II. Risparmi da riversare separati dagli emolumenti; la previdenza è mostrata a parte."
            />
          ) : (
            <p className="camera-budget-panel" role="status">
              Ripartizione non disponibile: il documento non riporta totali per capitolo
              utilizzabili.
            </p>
          )
        }
        closing={<SenatoForecastClosing document={snapshot.payload} year={2025} />}
      />
      <BudgetDocumentLinks
        id="senato-2025-fonti"
        sources={[
          { label: 'Preventivo 2025 (PDF)', href: forecastUrl },
          { label: 'Consuntivo 2024 (PDF)', href: referenceUrl },
        ]}
      />
      <section className="grid gap-4" aria-labelledby="senato-2025-articles">
        <div>
          <h2 id="senato-2025-articles" className="text-lg font-semibold">
            Stanziamenti 2025 e consuntivo 2024 per capitolo
          </h2>
          <p className="text-sm text-muted-foreground">
            La differenza indica quanto il preventivo 2025 si discosta dal consuntivo 2024 per i
            capitoli confrontabili.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Il preventivo stima le entrate e le spese. Il consuntivo del Senato può includere somme
            accantonate, cioè messe da parte per spese future.
          </p>
        </div>
        <ForecastChapterHighlights chapters={comparableRows} />
        <ChapterGrid
          year={2025}
          beforeLabel="Consuntivo 2024"
          afterLabel="Stanziamento 2025"
          showComparableSubtotal
          groupPrefix="senato-2025-capitoli"
          caption="Capitoli e sottovoci del preventivo iniziale 2025 del Senato"
          requireCompleteGroup
          groups={forecastGroups}
        />
      </section>
    </>
  );
}
