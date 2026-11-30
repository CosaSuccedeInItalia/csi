import { CameraStaff } from '../camera-staff';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Difference, money } from '../amounts';
import { BudgetGuide } from '../budget-guide';
import { AnnualSummary } from '../annual-summary';
import { loadCameraSnapshot, type BudgetYear, type CameraSnapshot } from '../camera-data';
import explanations from '../camera-spiegazioni.json';
import { ChapterDisclosure, ChapterGrid } from '../chapter-grid';
import { Consuntivo2025, Consuntivo2025Summary } from '../consuntivo-2025';
import { ExplanationTooltip } from '../explanation-tooltip';
import { SpendingChart, type SpendingItem } from '../spending-chart';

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
    <div className="flex flex-wrap gap-4 text-sm">
      <a
        className="underline underline-offset-4"
        href={`${entry.fontePreventivo}#page=${entry.preventivo.pagina}`}
      >
        Preventivo {entry.anno} (PDF)
      </a>
      {actual.fonteConsuntivo && actual.consuntivo && (
        <a
          className="underline underline-offset-4"
          href={`${actual.fonteConsuntivo}#page=${actual.consuntivo.pagina}`}
        >
          Consuntivo {actual.anno} (PDF)
        </a>
      )}
    </div>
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
  const ranked = chapters
    .filter(
      ({ record, before, after }) => record.titolo !== 'IV' && before != null && after != null,
    )
    .map((chapter) => ({ ...chapter, delta: chapter.after! - chapter.before! }));
  const highlights = [
    {
      label: 'Maggiori aumenti previsti',
      items: ranked
        .filter(({ delta }) => delta > 0)
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 3),
    },
    {
      label: 'Maggiori cali previsti',
      items: ranked
        .filter(({ delta }) => delta < 0)
        .sort((a, b) => a.delta - b.delta)
        .slice(0, 3),
    },
  ];

  return (
    <section aria-labelledby="annual-chapters" className="grid gap-4">
      <div>
        <h2 id="annual-chapters" className="text-lg font-semibold">
          {previous
            ? `Stanziamenti ${entry.anno} e impegni ${previous.anno} per capitolo`
            : `Preventivo e pagamenti ${entry.anno} per capitolo`}
        </h2>
        <p className="text-sm text-muted-foreground">
          {previous
            ? `La differenza indica quanto il preventivo ${entry.anno} si discosta dagli impegni ${previous.anno}.`
            : 'Il confronto usa la previsione di cassa e i pagamenti del consuntivo dello stesso anno. I totali del riepilogo coprono i titoli I–III.'}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Il preventivo indica quanto si prevede di spendere. Un impegno registra un obbligo di
          spesa, per esempio per un contratto. Il pagamento indica quando i soldi escono.
        </p>
      </div>
      {previous && (
        <div className="grid gap-3 md:grid-cols-2">
          {highlights.map(({ label, items }) => (
            <article key={label} className="flowly-overview-panel">
              <h3 className="text-sm font-semibold">{label}</h3>
              <ul className="mt-2 divide-y divide-border">
                {items.map(({ code, record, before, after }) => (
                  <li key={code} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <a className="text-sm underline underline-offset-4" href={`#capitolo-${code}`}>
                      {knownChapters.get(code)?.nome ?? record.nome}
                    </a>
                    <Difference before={before} after={after} />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
      <ChapterGrid
        year={entry.anno}
        beforeLabel={previous ? `Impegni ${previous.anno}` : 'Preventivo in cassa'}
        afterLabel={previous ? `Stanziamento ${entry.anno}` : 'Pagato'}
        groups={titles.map((title) => ({
          id: title,
          label: data.titoli[title],
          rows: chapters
            .filter(({ record }) => record.titolo === title)
            .map(({ code, record, before, after, forecast, result }) => {
              const known = knownChapters.get(code);
              const label =
                known && (previous || record.nome.endsWith('-')) ? known.nome : record.nome;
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
                              heading:
                                'Il residuo pubblicato differisce dagli impegni meno i pagamenti.',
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
                breakdown: details.length
                  ? { label: String(detailYear), items: details }
                  : undefined,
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
                        <span className="sr-only">
                          {subitems.length ? 'Fonti e sottovoci' : 'Fonti'}
                        </span>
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
        }))}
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

  const previous =
    entry.consuntivo === null
      ? storico.find(({ anno: year }) => year === entry.anno - 1)
      : undefined;
  const before = inEuros(previous?.consuntivo?.impegni);
  const after = inEuros(entry.preventivo.competenza);
  const forecast = entry.consuntivo === null;
  const priorYear = storico.find((item) => item.anno === entry.anno - 1);
  const priorItems = Object.entries(priorYear?.capitoli ?? {}).flatMap(
    ([code, chapter]): SpendingItem[] => {
      const record = chapter?.consuntivo;
      if (!record || record.titolo === 'IV') return [];
      return [
        {
          code,
          name: record.nome,
          title: record.titolo,
          amount: forecast ? record.impegni : record.pagato,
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
          amount: 'pagato' in record ? record.pagato : record.competenza,
        },
      ];
    },
  );

  return (
    <div className="flowly-overview">
      <div className="grid gap-2">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="flowly-overview-heading">
            <Link href="/economia" className="text-sm underline underline-offset-4">
              ← Tutti gli anni
            </Link>
            <h1 className="mt-2">Bilancio {entry.anno} della Camera dei deputati</h1>
            {previous ? (
              <p>
                Preventivo {entry.anno} · Spese previste. Il consuntivo {entry.anno} non è ancora
                disponibile.
              </p>
            ) : (
              <p>
                Preventivo e consuntivo {entry.anno} · Funzionamento, investimenti e previdenza nei
                totali.
              </p>
            )}
            <p>
              Spese dirette per il mandato parlamentare e per il personale dell’Amministrazione. Le
              pensioni, i vitalizi e il personale esterno sono contabilizzati separatamente.
            </p>
          </div>
          <BudgetGuide snapshot={snapshot} year={entry.anno} />
        </header>

        <CameraStaff entry={entry} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]">
        {previous ? (
          <section className="flowly-overview-panel grid gap-2">
            <h2 className="text-base font-semibold">Spese previste per il {entry.anno}</h2>
            <p className="text-2xl font-semibold tabular-nums">{money(after)}</p>
            <p className="text-sm text-muted-foreground">
              Impegni registrati nel consuntivo {previous.anno} {money(before)}. Entrambi i totali
              coprono i titoli I–III.
            </p>
            <div>
              <Difference before={before} after={after} />
            </div>
            <p className="text-sm text-muted-foreground">
              Lo stanziamento indica quanto la Camera prevede di destinare a spese dell’anno. Gli
              impegni sono gli obblighi di spesa registrati nel {previous.anno}.
            </p>
          </section>
        ) : (
          <AnnualSummary entry={entry} history={storico} />
        )}

        <SpendingChart
          items={spendingItems}
          priorItems={priorItems}
          forecast={forecast}
          year={entry.anno}
        />
      </div>

      <Sources entry={entry} previous={previous} />
      {entry.anno === 2024 && (
        <Link
          className="text-sm underline underline-offset-4"
          href="/economia/2025#confronto-consuntivi"
        >
          Confronto 2024–2025 per sottovoce
        </Link>
      )}
      {entry.anno === 2025 && (
        <div className="flex flex-wrap gap-4 text-sm">
          <a className="underline underline-offset-4" href="#confronto-consuntivi">
            Confronto 2024–2025 per sottovoce
          </a>
          <Link className="underline underline-offset-4" href="/economia/2026">
            Confronto con il preventivo 2026
          </Link>
        </div>
      )}
      {entry.anno === 2025 && (
        <section className="grid gap-4">
          <h2 className="text-lg font-semibold">Consuntivo 2025 e confronto con il 2024</h2>
          <Consuntivo2025Summary data={comparison} />
        </section>
      )}
      <Chapters entry={entry} previous={previous} data={comparison} />
      {entry.anno === 2025 && (
        <section id="confronto-consuntivi" className="grid scroll-mt-24 gap-4">
          <h2 className="text-lg font-semibold">Impegni dei consuntivi 2024 e 2025</h2>
          <Consuntivo2025 data={comparison} />
        </section>
      )}
    </div>
  );
}
