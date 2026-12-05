import type { ReactNode } from 'react';

import { change, money } from './amounts';
import { budgetDifference, type BudgetCashFlow } from './standard-budget';

function CashFlowRow({ flow, forecast }: { flow: BudgetCashFlow; forecast: boolean }) {
  const { income, spending } = flow;
  const scale = Math.max(0, income.cents ?? 0, spending.cents ?? 0);
  const balance = budgetDifference(income.cents, spending.cents);
  const suffix = forecast ? 'previsti' : 'effettivi';
  const tone =
    balance == null || balance === 0
      ? 'text-foreground'
      : balance > 0
        ? 'text-emerald-700 dark:text-emerald-300'
        : 'text-red-700 dark:text-red-300';

  return (
    <div className="border-t border-border">
      <h3 className="border-b border-border bg-muted/40 px-4 py-2 text-sm font-medium">
        {forecast ? 'Preventivo iniziale di cassa' : 'Consuntivo di cassa'}
      </h3>
      <dl className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
        {[
          { ...income, label: `Incassi ${suffix}`, stripe: 'bg-teal-500' },
          { ...spending, label: `Pagamenti ${suffix}`, stripe: 'bg-blue-500' },
        ].map(({ label, cents, source, note, stripe }) => (
          <div className="grid min-w-0 content-start gap-1 px-4 py-3" key={label}>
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
            {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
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
          <dt className="text-sm font-medium text-muted-foreground">
            {forecast ? 'Saldo previsto dell’anno' : 'Saldo effettivo dell’anno'}
          </dt>
          <dd className={`text-xl font-semibold tabular-nums sm:text-2xl ${tone}`}>
            {balance == null ? (
              <span className="text-sm text-muted-foreground">Dato non disponibile</span>
            ) : (
              change(balance / 100)
            )}
          </dd>
          <dd className="text-xs text-muted-foreground">Incassi meno pagamenti</dd>
        </div>
      </dl>
    </div>
  );
}

export function BudgetFlowCard({
  forecast,
  actual,
  note,
}: {
  forecast: BudgetCashFlow;
  actual: BudgetCashFlow;
  note?: ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <header className="px-4 py-3">
        <h2 className="text-base font-semibold">Entrate e spese</h2>
        <p className="text-sm text-muted-foreground">
          Incassi e pagamenti dell’anno per le attività dell’istituzione. Liquidità iniziale,
          partite di giro e somme solo accantonate sono esposte a parte.
        </p>
      </header>
      <CashFlowRow flow={forecast} forecast />
      <CashFlowRow flow={actual} forecast={false} />
      {note && (
        <div className="grid gap-1 border-t border-border px-4 py-2 text-sm text-muted-foreground">
          {note}
        </div>
      )}
    </section>
  );
}
