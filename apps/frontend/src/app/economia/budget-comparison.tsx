import Link from 'next/link';
import type { ReactNode } from 'react';

import { AnnualVariation } from './annual-variation';
import { Difference, money } from './amounts';
import { ExplanationTooltip } from './explanation-tooltip';

export function BudgetDocumentLinks({
  sources,
  id,
}: {
  id?: string;
  sources: { label: string; href: string | null | undefined }[];
}) {
  const links = sources.flatMap(({ label, href }) => (href ? [{ label, href }] : []));
  if (!links.length) return null;

  return (
    <div id={id} className="flex scroll-mt-24 flex-wrap gap-4 text-sm">
      {links.map(({ label, href }) => (
        <a key={href} className="underline underline-offset-4" href={href}>
          {label}
        </a>
      ))}
    </div>
  );
}

type ForecastChapter = {
  anchor: string;
  label: string;
  before: number | null;
  after: number | null;
};

type ComparisonValue = {
  label: string;
  before: number | null;
  after: number | null;
  missingLabel?: string;
  details?: ReactNode;
  computed?: { before?: boolean; after?: boolean };
};

function ComputedMarker() {
  return (
    <>
      <sup aria-hidden="true" className="ms-0.5">
        *
      </sup>
      <span className="sr-only"> (calcolato da fonti ufficiali)</span>
    </>
  );
}

const cents = (value: number | null) => (value == null ? null : Math.round(value * 100));

export function ClosedBudgetDetails({
  year,
  previousYear,
  metrics,
  chapters,
  measure,
  note,
  annual,
  comparison,
}: {
  year: number;
  previousYear?: number;
  metrics: ComparisonValue[];
  chapters: ForecastChapter[];
  measure: string;
  note?: ReactNode;
  annual: ReactNode;
  comparison?: ReactNode;
}) {
  const changes = chapters.flatMap((chapter) => {
    const before = cents(chapter.before);
    const after = cents(chapter.after);
    if (before == null || after == null || before === after) return [];
    const delta = after - before;
    return [
      { ...chapter, before, after, delta, magnitude: before ? Math.abs(delta / before) : -1 },
    ];
  });
  const largest = (up: boolean) =>
    changes
      .filter(({ delta }) => (up ? delta > 0 : delta < 0))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 3)
      .sort((a, b) => b.magnitude - a.magnitude);
  return (
    <>
      <section className="grid gap-4" aria-labelledby="annual-actual-summary">
        <h2 id="annual-actual-summary" className="text-lg font-semibold">
          Consuntivo {year}
          {previousYear ? ` e confronto con il ${previousYear}` : ''}
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {metrics.map(({ label, before, after, missingLabel, details, computed }) => (
            <article key={label} className="camera-budget-panel relative min-w-0">
              <h3 className={`text-sm font-medium text-muted-foreground ${details ? 'pe-7' : ''}`}>
                {label}
              </h3>
              {details && (
                <div className="absolute end-2 top-2">
                  <ExplanationTooltip label={label} text={details} />
                </div>
              )}
              <p
                className={
                  after == null
                    ? 'mt-1 text-sm text-muted-foreground'
                    : 'mt-1 text-xl font-semibold tabular-nums'
                }
              >
                {after == null ? (missingLabel ?? 'Dato non disponibile') : money(after)}
                {computed?.after && <ComputedMarker />}
              </p>
              {previousYear && (
                <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                  {previousYear}{' '}
                  {before == null ? (missingLabel ?? 'Dato non disponibile') : money(before)}
                  {computed?.before && <ComputedMarker />}
                </p>
              )}
              {previousYear && (
                <div className="mt-2 min-h-6">
                  {before != null && after != null && (
                    <AnnualVariation
                      year={year}
                      label={label}
                      previous={cents(before)}
                      current={cents(after)}
                    />
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </section>
      <section className="grid gap-3" aria-labelledby="annual-largest-changes">
        <div>
          <h2 id="annual-largest-changes" className="text-lg font-semibold">
            Le variazioni più grandi
          </h2>
          <p className="text-sm text-muted-foreground">
            Maggiori scostamenti in euro {measure}, mostrati in ordine di variazione percentuale.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[true, false].map((up) => {
            const title = up ? 'Maggiore aumento' : 'Maggiore calo';
            const rows = largest(up);
            return (
              <article key={title} className="camera-budget-panel min-w-0">
                <h3 className="text-sm font-semibold">{title}</h3>
                {rows.length ? (
                  <ul className="mt-2 divide-y divide-border">
                    {rows.map(({ anchor, label, before, after }) => (
                      <li
                        key={anchor}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <a
                          className="text-sm underline decoration-border underline-offset-4 hover:decoration-current"
                          href={`#${anchor}`}
                        >
                          {label}
                        </a>
                        <AnnualVariation
                          year={year}
                          label={label}
                          previous={before}
                          current={after}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {previousYear
                      ? `Nessun ${up ? 'aumento' : 'calo'} nei capitoli confrontabili.`
                      : 'Anno precedente assente dallo storico dei capitoli.'}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
      {annual}
      {comparison}
    </>
  );
}

export function ClosedChaptersComparison({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section id="confronto-consuntivi" className="grid scroll-mt-24 gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function ForecastChapterHighlights({ chapters }: { chapters: ForecastChapter[] }) {
  const ranked = chapters.flatMap((chapter) => {
    const { before, after } = chapter;
    return before == null || after == null
      ? []
      : [{ ...chapter, delta: Math.round(after * 100) - Math.round(before * 100) }];
  });
  const increases = ranked.filter(({ delta }) => delta > 0).sort((a, b) => b.delta - a.delta);
  const decreases = ranked.filter(({ delta }) => delta < 0).sort((a, b) => a.delta - b.delta);
  if (!increases.length && !decreases.length) return null;

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {[
        {
          label: 'Maggiori aumenti previsti',
          items: increases,
          empty: 'Nessun aumento rilevato nei capitoli confrontabili.',
        },
        {
          label: 'Maggiori cali previsti',
          items: decreases,
          empty: 'Nessun calo rilevato nei capitoli confrontabili.',
        },
      ].map(({ label, items, empty }) => (
        <article key={label} className="camera-budget-panel">
          <h3 className="text-sm font-semibold">{label}</h3>
          {items.length ? (
            <ul className="mt-2 divide-y divide-border">
              {items.slice(0, 3).map(({ anchor, label: chapter, before, after }) => (
                <li key={anchor} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <a className="text-sm underline underline-offset-4" href={`#${anchor}`}>
                    {chapter}
                  </a>
                  <Difference before={before} after={after} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
          )}
        </article>
      ))}
    </div>
  );
}

export function BudgetPageHeader({
  title,
  description,
  context,
  backHref,
  guide,
}: {
  title: string;
  description: ReactNode;
  context?: ReactNode;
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
        {context && <p>{context}</p>}
      </div>
      {guide}
    </header>
  );
}

export function ForecastBudgetSummary({
  year,
  before,
  after,
  reference,
  description,
}: {
  year: number;
  before: number | null;
  after: number | null;
  reference: ReactNode;
  description: ReactNode;
}) {
  return (
    <section className="camera-budget-panel grid gap-2">
      <h2 className="text-base font-semibold">Spese previste per il {year}</h2>
      <p className="text-2xl font-semibold tabular-nums">{money(after)}</p>
      <p className="text-sm text-muted-foreground">{reference}</p>
      {before != null && after != null && (
        <div>
          <Difference before={before} after={after} />
        </div>
      )}
      <p className="text-sm text-muted-foreground">{description}</p>
    </section>
  );
}
