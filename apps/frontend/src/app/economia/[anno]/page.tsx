import { CameraStaff } from '../camera-staff';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { money } from '../amounts';
import { BudgetAnnualPageLayout } from '../budget-annual-page-layout';
import { CameraClosing } from '../camera-closing';
import { BudgetGuide } from '../budget-guide';
import {
  BudgetDocumentLinks,
  BudgetPageHeader,
  ForecastChapterHighlights,
} from '../budget-comparison';
import { BudgetFlowCard } from '../budget-flow-card';
import {
  getCameraIncomeTotal,
  getCameraStateFunding,
  getCameraStandardBudgetYear,
  loadCameraSnapshot,
  type BudgetYear,
  type CameraSnapshot,
} from '../camera-data';
import { CameraFunctionalSpendingTable } from '../camera-functional-spending';
import { CameraIncome } from '../camera-income';
import explanations from '../camera-spiegazioni.json';
import { ChapterDisclosure, ChapterGrid } from '../chapter-grid';
import { CameraClosedBudget } from '../consuntivo-2025';
import { ExplanationTooltip } from '../explanation-tooltip';
import { StandardBudgetChart, type SpendingItem } from '../spending-chart';
import { StandardBudgetSummary } from '../standard-budget';
import { StandardBudgetChapters } from '../standard-budget-chapters';

type Props = { params: Promise<{ anno: string }> };
const titles = ['I', 'II', 'III', 'IV'] as const;
const copy: Record<string, { breve: string }> = explanations;
const inEuros = (cents?: number | null) => (cents == null ? null : cents / 100);

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { anno } = await params;
  return { title: `Bilancio ${anno} della Camera dei deputati` };
}

function Sources({ entry, previous }: { entry: BudgetYear; previous?: BudgetYear }) {
  const actual = previous ?? entry;
  return (
    <BudgetDocumentLinks
      sources={[
        {
          label: `Preventivo ${entry.anno} (PDF)`,
          href: `${entry.fontePreventivo}#page=${entry.preventivo.pagina}`,
        },
        {
          label: `Consuntivo ${actual.anno} (PDF)`,
          href:
            actual.fonteConsuntivo && actual.consuntivo
              ? `${actual.fonteConsuntivo}#page=${actual.consuntivo.pagina}`
              : null,
        },
      ]}
    />
  );
}

function Chapters({
  entry,
  previous,
  data,
}: {
  entry: BudgetYear;
  previous?: BudgetYear;
  data: CameraSnapshot['comparison'];
}) {
  const knownChapters = new Map(data.capitoli.map((chapter) => [chapter.codice, chapter]));
  const detailYear = entry.anno === 2024 ? '2024' : entry.anno === 2025 ? '2025' : null;
  const actual = previous ?? entry;
  const codes = [
    ...new Set([...Object.keys(entry.capitoli), ...Object.keys(actual.capitoli)]),
  ].sort();
  const chapters = codes
    .map((code) => {
      const forecast = entry.capitoli[code]?.preventivo;
      const result = actual.capitoli[code]?.consuntivo;
      if (!forecast && !result) return null;
      const record = forecast ?? result!;
      return {
        code,
        forecast,
        result,
        record,
        before: inEuros(previous ? result?.impegni : forecast?.cassa),
        after: inEuros(previous ? forecast?.competenza : result?.pagato),
      };
    })
    .filter((chapter) => chapter !== null);
  const groups = titles.map((title) => ({
    id: title,
    label: data.titoli[title],
    rows: chapters
      .filter(({ record }) => record.titolo === title)
      .map(({ code, record, before, after, forecast, result }) => {
        const known = knownChapters.get(code);
        const label = known && (previous || record.nome.endsWith('-')) ? known.nome : record.nome;
        const subitems = detailYear
          ? (known?.sottovoci.flatMap((item) => {
              const amount = item[detailYear]?.impegni;
              return amount == null ? [] : [{ name: item.nome, amount }];
            }) ?? [])
          : [];
        const ledger = detailYear ? known?.[detailYear] : null;
        const reportedBalanceDiffers =
          ledger?.impegni_da_pagare != null &&
          Math.round(ledger.impegni * 100) - Math.round(ledger.impegni_da_pagare * 100) !==
            Math.round(ledger.pagamenti_competenza * 100);
        const paymentItems =
          ledger?.impegni_da_pagare != null &&
          result?.pagato === Math.round(ledger.pagamenti_totali * 100)
            ? [
                { heading: 'Come si passa dagli impegni al totale pagato' },
                {
                  name: 'Impegni dell’anno · obblighi di spesa registrati',
                  amount: ledger.impegni,
                },
                {
                  name: reportedBalanceDiffers
                    ? 'Impegni dell’anno ancora da pagare · importo da consuntivo'
                    : 'Da sottrarre · impegni dell’anno ancora da pagare a fine anno',
                  amount: reportedBalanceDiffers
                    ? ledger.impegni_da_pagare
                    : -ledger.impegni_da_pagare,
                },
                ...(reportedBalanceDiffers
                  ? [
                      {
                        heading: 'Il residuo pubblicato differisce dagli impegni meno i pagamenti.',
                      },
                    ]
                  : []),
                {
                  name: 'Pagato per impegni dell’anno',
                  amount: ledger.pagamenti_competenza,
                },
                {
                  name: 'Da aggiungere · pagato per impegni degli anni precedenti',
                  amount: ledger.pagamenti_residui,
                },
                {
                  name: 'Totale pagato nell’anno',
                  amount: ledger.pagamenti_totali,
                },
              ]
            : [];
        const details = [
          ...(subitems.length
            ? [
                {
                  heading: 'Sottovoci degli impegni · obblighi di spesa registrati nell’anno',
                },
                ...subitems,
              ]
            : []),
          ...paymentItems,
        ];
        return {
          code,
          label,
          before,
          after,
          anchor: previous ? `capitolo-${code}` : `annuale-capitolo-${code}`,
          breakdown: details.length ? { label: String(detailYear), items: details } : undefined,
          content: (
            <div className="flex items-start gap-1">
              <ChapterDisclosure>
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
                    <span className="block wrap-break-word font-medium">{label}</span>
                    {copy[code] && (
                      <span className="block text-xs text-muted-foreground">
                        {copy[code].breve}
                      </span>
                    )}
                  </span>
                  <span className="sr-only">{subitems.length ? 'Fonti e sottovoci' : 'Fonti'}</span>
                </summary>
                <div className="mt-1 grid gap-2 rounded-md border border-border bg-background/60 p-2">
                  <div className="flex flex-wrap gap-3 text-xs">
                    {forecast && (
                      <a
                        className="underline"
                        href={`${entry.fontePreventivo}#page=${forecast.pagina}`}
                      >
                        Preventivo
                      </a>
                    )}
                    {result && actual.fonteConsuntivo && (
                      <a
                        className="underline"
                        href={`${actual.fonteConsuntivo}#page=${result.pagina}`}
                      >
                        Consuntivo
                      </a>
                    )}
                  </div>
                </div>
              </ChapterDisclosure>
              {known && <ExplanationTooltip label={label} text={known.spiegazione} />}
            </div>
          ),
        };
      }),
  }));
  if (!previous)
    return (
      <StandardBudgetChapters
        direction="spese"
        year={entry.anno}
        groups={groups}
        groupPrefix={`camera-spese-${entry.anno}`}
      />
    );
  return (
    <section aria-labelledby="annual-chapters" className="grid gap-4">
      <div>
        <h2 id="annual-chapters" className="text-lg font-semibold">
          {previous
            ? `Stanziamenti ${entry.anno} e impegni ${previous.anno} per capitolo`
            : 'Capitoli di spesa'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {previous
            ? `La differenza indica quanto il preventivo ${entry.anno} si discosta dagli impegni ${previous.anno}.`
            : 'Il confronto usa la previsione iniziale di cassa e i pagamenti dello stesso anno. La parte rimasta sotto la previsione può comprendere importi ancora da pagare.'}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Il preventivo indica quanto si prevede di spendere. Un impegno registra un obbligo di
          spesa, per esempio per un contratto. Il pagamento indica quando i soldi escono.
        </p>
      </div>
      {previous && (
        <ForecastChapterHighlights
          chapters={chapters
            .filter(({ record }) => record.titolo !== 'IV')
            .map(({ code, record, before, after }) => ({
              anchor: `capitolo-${code}`,
              label: knownChapters.get(code)?.nome ?? record.nome,
              before,
              after,
            }))}
        />
      )}
      <ChapterGrid
        year={entry.anno}
        beforeLabel={previous ? `Impegni ${previous.anno}` : 'Previsione iniziale di cassa'}
        afterLabel={previous ? `Stanziamento ${entry.anno}` : 'Pagamenti effettivi'}
        requireCompleteGroup
        showComparableSubtotal
        groups={groups}
      />
    </section>
  );
}

export default async function AnnualBudgetPage({ params }: Props) {
  const { anno } = await params;
  const snapshot = await loadCameraSnapshot();
  const { history: storico, comparison } = snapshot;
  const knownChapters = new Map(comparison.capitoli.map((chapter) => [chapter.codice, chapter]));
  const entry = storico.find((item) => String(item.anno) === anno);
  if (!entry) notFound();

  const priorYear = storico.find((item) => item.anno === entry.anno - 1);
  const previous = entry.consuntivo === null ? priorYear : undefined;
  const forecast = entry.consuntivo === null;
  const unpaid = entry.consuntivo?.impegniDaPagare;
  const funding = getCameraStateFunding(entry);
  const incomeDocument = forecast ? entry.fontePreventivo : entry.fonteConsuntivo;
  const priorItems = Object.entries(priorYear?.capitoli ?? {}).flatMap(
    ([code, chapter]): SpendingItem[] => {
      const record = forecast ? chapter?.preventivo : chapter?.consuntivo;
      if (!record || record.titolo === 'IV') return [];
      return [
        {
          code,
          name: record.nome,
          title: record.titolo,
          amount: 'pagato' in record ? record.pagato : record.cassa,
        },
      ];
    },
  );
  const spendingItems = Object.entries(entry.capitoli).flatMap(
    ([code, chapter]): SpendingItem[] => {
      const record = forecast ? chapter?.preventivo : chapter?.consuntivo;
      if (!record || record.titolo === 'IV') return [];
      return [
        {
          code,
          name: (forecast ? knownChapters.get(code)?.nome : null) ?? record.nome,
          title: record.titolo,
          amount: 'pagato' in record ? record.pagato : record.cassa,
        },
      ];
    },
  );

  const rows = storico.map(getCameraStandardBudgetYear);
  const standard = getCameraStandardBudgetYear(entry);
  return (
    <BudgetAnnualPageLayout
      header={
        <BudgetPageHeader
          backHref="/economia"
          title={`Bilancio ${entry.anno} della Camera dei deputati`}
          description={
            forecast
              ? `Preventivo ${entry.anno} · Spese previste. Il consuntivo ${entry.anno} non è ancora disponibile.`
              : `Preventivo e consuntivo ${entry.anno} · Funzionamento, investimenti e previdenza nei totali.`
          }
          context="Spese dirette per il mandato parlamentare e per il personale dell’Amministrazione. Le pensioni, i vitalizi e il personale esterno sono contabilizzati separatamente."
          guide={<BudgetGuide snapshot={snapshot} year={entry.anno} />}
        />
      }
      people={<CameraStaff entry={entry} />}
      flows={
        <BudgetFlowCard
          forecast={{
            income: {
              cents: getCameraIncomeTotal(entry, 'forecast'),
              source: entry.fontePreventivo,
            },
            spending: standard.plannedSpending,
          }}
          actual={{
            income: { cents: getCameraIncomeTotal(entry, 'actual'), source: entry.fonteConsuntivo },
            spending: standard.paid,
          }}
          note={
            <>
              {funding && (
                <p>
                  <strong className="text-foreground">{money(funding.cents / 100)}</strong>{' '}
                  {forecast
                    ? 'di finanziamento ordinario previsto dallo Stato.'
                    : 'di finanziamento ordinario incassato dallo Stato.'}{' '}
                  {incomeDocument && (
                    <a
                      className="underline underline-offset-4"
                      href={`${incomeDocument}#page=${funding.page}`}
                    >
                      Fonte PDF
                    </a>
                  )}
                </p>
              )}
              <p>
                <a className="underline underline-offset-4" href="#chiusura-anno">
                  {forecast ? 'Risorse di partenza' : 'Vedi come si è chiuso l’anno'}
                </a>
              </p>
              {unpaid != null && (
                <p>
                  <strong className="text-foreground">
                    {money(unpaid / 100)} di impegni dell’anno ancora da pagare a fine {entry.anno}.
                  </strong>{' '}
                  Comprende funzionamento, investimenti e previdenza. Il totale che include le
                  partite di giro è nel quadro di chiusura.
                </p>
              )}
            </>
          }
        />
      }
      summary={<StandardBudgetSummary year={entry.anno} rows={rows} />}
      chart={
        <StandardBudgetChart
          items={spendingItems}
          priorItems={priorItems}
          officialTotal={forecast ? standard.plannedSpending.cents : standard.paid.cents}
          forecast={forecast}
          year={entry.anno}
          comparisonNote={
            forecast
              ? 'Confronto con la previsione iniziale di cassa dell’anno precedente.'
              : undefined
          }
        />
      }
      closing={<CameraClosing entry={entry} />}
      sources={<Sources entry={entry} previous={previous} />}
      comparisons={
        (entry.entrate || entry.riclassificazioneFunzionale) && (
          <nav aria-label="Altri prospetti" className="flex flex-wrap gap-4 text-sm">
            {entry.entrate && (
              <a
                className="underline underline-offset-4"
                href={`#camera-entrate-${entry.anno}-heading`}
              >
                Entrate per capitolo
              </a>
            )}
            {entry.riclassificazioneFunzionale && (
              <a className="underline underline-offset-4" href="#camera-attivita">
                Spesa per attività
              </a>
            )}
          </nav>
        )
      }
      expenses={<Chapters entry={entry} data={comparison} />}
      income={<CameraIncome entry={entry} />}
      details={
        <>
          {previous && (
            <details className="camera-budget-panel">
              <summary className="cursor-pointer text-sm font-semibold">
                Confronto tra stanziamenti e impegni
              </summary>
              <div className="mt-4">
                <Chapters entry={entry} previous={previous} data={comparison} />
              </div>
            </details>
          )}
          {!forecast && (
            <details className="camera-budget-panel">
              <summary className="cursor-pointer text-sm font-semibold">
                Confronto dei consuntivi e impegni per capitolo
              </summary>
              <div className="mt-4 grid gap-4">
                {storico.some(({ anno, consuntivo }) => anno === entry.anno + 1 && !consuntivo) && (
                  <Link
                    className="underline underline-offset-4"
                    href={`/economia/${entry.anno + 1}`}
                  >
                    Confronto con il preventivo {entry.anno + 1}
                  </Link>
                )}
                <CameraClosedBudget
                  entry={entry}
                  previous={priorYear}
                  data={comparison}
                  annual={null}
                />
              </div>
            </details>
          )}
          {entry.riclassificazioneFunzionale && (
            <CameraFunctionalSpendingTable data={entry.riclassificazioneFunzionale} />
          )}
        </>
      }
    />
  );
}
