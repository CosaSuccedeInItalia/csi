import type { ReactNode } from 'react';

import { change, money } from './amounts';

type BudgetTotal = { label: string; cents: number | null; source?: string | null };

export function BudgetFlowCard({
  income,
  spending,
  description,
  balanceLabel,
  note,
}: {
  income: BudgetTotal;
  spending: BudgetTotal;
  description: string;
  balanceLabel: string;
  note?: ReactNode;
}) {
  const scale =
    income.cents != null && spending.cents != null ? Math.max(income.cents, spending.cents) : 0;
  const balance =
    income.cents == null || spending.cents == null ? null : income.cents - spending.cents;
  const balanceStatus =
    balance == null
      ? null
      : balance > 0
        ? {
            label: 'Positivo',
            tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          }
        : balance < 0
          ? {
              label: 'Negativo',
              tone: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
            }
          : { label: 'In pareggio', tone: 'border-border bg-muted/50 text-muted-foreground' };

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3">
        <h2 className="text-base font-semibold">Entrate e spese</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <dl className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
        {[
          { ...income, stripe: 'bg-teal-500' },
          { ...spending, stripe: 'bg-blue-500' },
        ].map(({ label, cents, source, stripe }) => (
          <div className="grid min-w-0 gap-1 px-4 py-3" key={label}>
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums sm:text-2xl">
              {cents == null ? (
                <span className="text-sm text-muted-foreground">Dato non disponibile</span>
              ) : (
                money(cents / 100)
              )}
            </dd>
            {cents != null && scale > 0 && (
              <dd className="my-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div
                  className={`h-full rounded-full ${stripe}`}
                  style={{ width: `${(Math.max(0, cents) / scale) * 100}%` }}
                />
              </dd>
            )}
            {source && (
              <dd className="text-xs">
                <a
                  className="text-muted-foreground underline underline-offset-4"
                  href={source}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Fonte PDF · ${label}`}
                >
                  Fonte PDF
                </a>
              </dd>
            )}
          </div>
        ))}
        <div className="grid min-w-0 content-start gap-1 px-4 py-3">
          <dt className="text-sm font-medium text-muted-foreground">{balanceLabel}</dt>
          <dd className="text-xl font-semibold tabular-nums sm:text-2xl">
            {balance == null ? (
              <span className="text-sm text-muted-foreground">Dato non disponibile</span>
            ) : (
              change(balance / 100)
            )}
          </dd>
          {balanceStatus && (
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span
                className={`rounded-md border px-1.5 py-0.5 font-semibold ${balanceStatus.tone}`}
              >
                {balanceStatus.label}
              </span>
              <span>Entrate meno spese</span>
            </dd>
          )}
        </div>
      </dl>
      {note && (
        <div className="grid gap-1 border-t border-border px-4 py-2 text-sm text-muted-foreground">
          {note}
        </div>
      )}
    </section>
  );
}
