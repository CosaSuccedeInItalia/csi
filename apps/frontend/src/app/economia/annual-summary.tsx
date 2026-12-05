import type { ReactNode } from 'react';

import { AnnualVariation } from './annual-variation';
import { change, money } from './amounts';
import type { BudgetYear } from './camera-data';

const percent = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 1 });
const tones = {
  violet: 'border-violet-500/30 bg-violet-500/[0.07] text-violet-700 dark:text-violet-300',
  blue: 'border-blue-500/30 bg-blue-500/[0.07] text-blue-700 dark:text-blue-300',
  green: 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-300',
  red: 'border-red-500/30 bg-red-500/[0.07] text-red-700 dark:text-red-300',
};
const icons = {
  budget: 'M12 3 4 7.5 12 12l8-4.5L12 3ZM4 7.5v9L12 21l8-4.5v-9M12 12v9',
  paid: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 12h.01M18 12h.01',
  change: 'M3 17h18M5 13l4-4 4 3 6-7m-4 0h4v4',
};

export function AnnualBudgetOverview({
  summary,
  chart,
  closing,
}: {
  summary: ReactNode;
  chart: ReactNode;
  closing: ReactNode;
}) {
  return (
    <>
      <div className="grid gap-3 xl:grid-cols-[minmax(14rem,1fr)_minmax(0,4fr)]">
        {summary}
        {chart}
      </div>
      {closing}
    </>
  );
}

export function BudgetMetricCard({
  label,
  value,
  tone,
  icon,
  trend,
  ratio,
  caption,
  children,
}: {
  label: string;
  value: string;
  tone: keyof typeof tones;
  icon: keyof typeof icons;
  trend: { year: number; value: number }[];
  ratio: number | null;
  caption: string;
  children?: ReactNode;
}) {
  const peak = Math.max(1, ...trend.map(({ value }) => Math.abs(value)));
  return (
    <article className={`min-w-0 rounded-xl border p-3 ${tones[tone]}`}>
      <div className="flex items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-current/20 bg-current/10">
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={icons[icon]} />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground">{label}</h2>
          <p className="mt-0.5 text-xl leading-tight font-semibold tabular-nums text-foreground">
            {value}
          </p>
          {children && <div className="mt-1 flex items-center">{children}</div>}
        </div>
        <div aria-hidden="true" className="hidden h-8 shrink-0 items-end gap-0.5 min-[1500px]:flex">
          {trend.slice(-8).map((item, index, recent) => (
            <span
              key={item.year}
              className={`w-[3px] rounded-sm bg-current ${index === recent.length - 1 ? 'opacity-100' : 'opacity-35'}`}
              style={{ height: Math.max(3, (Math.abs(item.value) / peak) * 32) }}
            />
          ))}
        </div>
      </div>
      {ratio !== null && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-current/15" aria-hidden="true">
          <div
            className="h-full rounded-full bg-current"
            style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }}
          />
        </div>
      )}
      <p className="mt-1.5 text-xs text-muted-foreground">
        {ratio !== null && (
          <strong className="me-1 font-semibold text-current">{percent.format(ratio)}</strong>
        )}
        {caption}
      </p>
    </article>
  );
}

export function AnnualSummary({
  entry,
  history,
}: {
  entry: BudgetYear;
  history: readonly BudgetYear[];
}) {
  const planned = entry.preventivo.cassa;
  const paid = entry.consuntivo?.pagato ?? null;
  const diff = paid == null ? null : paid - planned;
  const ratio = paid == null || planned <= 0 ? null : paid / planned;
  const years = history.filter(({ anno }) => anno <= entry.anno).slice(-8);
  const closed = years.flatMap((year) =>
    year.consuntivo
      ? [{ year: year.anno, value: year.consuntivo.pagato, planned: year.preventivo.cassa }]
      : [],
  );

  return (
    <section
      aria-label="Riepilogo dell’anno"
      className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr"
    >
      <BudgetMetricCard
        label="Previsione iniziale di cassa"
        value={money(planned / 100)}
        tone="violet"
        icon="budget"
        trend={years.map((year) => ({ year: year.anno, value: year.preventivo.cassa }))}
        ratio={ratio == null ? null : Math.max(0, 1 - ratio)}
        caption={
          ratio == null
            ? 'Pagamenti previsti, anche per impegni di anni precedenti'
            : 'della previsione di cassa non utilizzata nell’anno'
        }
      />
      <BudgetMetricCard
        label="Effettivamente pagato"
        value={money(paid == null ? null : paid / 100)}
        tone="blue"
        icon="paid"
        trend={closed}
        ratio={ratio}
        caption={ratio == null ? 'Pagamenti del consuntivo' : 'del preventivo di cassa pagato'}
      />
      <BudgetMetricCard
        label="Differenza dal preventivo"
        value={change(diff == null ? null : diff / 100)}
        tone={diff != null && diff > 0 ? 'red' : 'green'}
        icon="change"
        trend={closed.map((item) => ({ year: item.year, value: item.value - item.planned }))}
        ratio={ratio == null ? null : Math.abs(ratio - 1)}
        caption={
          diff == null
            ? 'Scostamento non disponibile'
            : diff > 0
              ? 'oltre la previsione di cassa'
              : diff < 0
                ? 'sotto la previsione di cassa. Può includere spese ancora da pagare.'
                : 'scostamento dalla previsione di cassa'
        }
      >
        <AnnualVariation
          year={entry.anno}
          label="Differenza dal preventivo"
          previous={planned}
          current={paid}
          previousLabel={`Preventivo ${entry.anno}`}
          currentLabel={`Pagamenti ${entry.anno}`}
        />
      </BudgetMetricCard>
    </section>
  );
}
