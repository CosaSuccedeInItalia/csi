import Link from 'next/link';
import { Fragment } from 'react';

import { Difference, change, money } from './amounts';
import { AnnualVariation, BudgetGapVariation } from './annual-variation';
import { BudgetMetricCard } from './annual-summary';
import { BudgetHistoryTable } from './budget-history-table';

export type BudgetAmount = { cents: number | null; source?: string | null; note?: string };

export type BudgetCashFlow = { income: BudgetAmount; spending: BudgetAmount };

export type StandardBudgetYear = {
  year: number;
  href?: string;
  plannedSpending: BudgetAmount;
  paid: BudgetAmount;
};

export const undisclosed: BudgetAmount = { cents: null };

export function budgetDifference(value: number | null, base: number | null) {
  return value == null || base == null ? null : value - base;
}

function spendingGap({ paid, plannedSpending }: StandardBudgetYear) {
  return budgetDifference(paid.cents, plannedSpending.cents);
}

function MoneyWithNote({ amount, href }: { amount: BudgetAmount; href?: boolean }) {
  return (
    <>
      {amount.cents == null ? (
        <span className="text-xs font-normal text-muted-foreground">Dato non disponibile</span>
      ) : href && amount.source ? (
        <a href={amount.source} className="underline decoration-border underline-offset-4">
          {money(amount.cents / 100)}
        </a>
      ) : (
        money(amount.cents / 100)
      )}
      {amount.note && (
        <span className="block text-xs font-normal text-muted-foreground">{amount.note}</span>
      )}
    </>
  );
}

export function StandardBudgetHistory({
  rows,
  reference,
}: {
  rows: readonly StandardBudgetYear[];
  reference?: StandardBudgetYear;
}) {
  const byYear = new Map(rows.map((row) => [row.year, row]));
  if (reference) byYear.set(reference.year, reference);

  return (
    <BudgetHistoryTable
      title="Spesa anno per anno"
      description="Previsione iniziale e pagamenti dello stesso anno per le attività dell’istituzione. Le partite di giro e le somme accantonate o riportate ad altri esercizi sono escluse. Lo scostamento usa la previsione iniziale come riferimento."
    >
      <thead className="border-b border-border bg-muted/50 text-muted-foreground">
        <tr>
          <th scope="col" rowSpan={2} className="text-left">
            Anno
          </th>
          {['Preventivato in cassa', 'Effettivamente pagato', 'Differenza dal preventivo'].map(
            (label) => (
              <th
                key={label}
                scope="colgroup"
                colSpan={2}
                className="border-s border-border text-center"
              >
                {label}
              </th>
            ),
          )}
        </tr>
        <tr className="border-t border-border text-xs">
          {['Preventivo', 'Pagamenti', 'Differenza dal preventivo'].map((label, index) => (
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
        {[...rows]
          .sort((a, b) => b.year - a.year)
          .map((row) => {
            const previous = byYear.get(row.year - 1);
            const planned = row.plannedSpending.cents;
            const paid = row.paid.cents;
            return (
              <tr key={row.year} className="hover:bg-muted/40">
                <th scope="row" className="text-left">
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="inline-flex items-center gap-2 font-semibold underline decoration-border underline-offset-4 hover:decoration-current"
                      aria-label={`Apri il bilancio ${row.year}`}
                    >
                      {row.year} <span aria-hidden="true">↗</span>
                    </Link>
                  ) : (
                    row.year
                  )}
                </th>
                <td className="text-right font-medium tabular-nums">
                  <MoneyWithNote amount={row.plannedSpending} href />
                </td>
                <td className="text-right">
                  <AnnualVariation
                    year={row.year}
                    label="Preventivo"
                    current={planned}
                    previous={previous?.plannedSpending.cents ?? null}
                  />
                </td>
                <td className="text-right font-semibold tabular-nums">
                  <MoneyWithNote amount={row.paid} href />
                </td>
                <td className="text-right">
                  <AnnualVariation
                    year={row.year}
                    label="Pagamenti"
                    current={paid}
                    previous={previous?.paid.cents ?? null}
                  />
                </td>
                <td className="text-right">
                  {planned == null || paid == null ? (
                    'N/D'
                  ) : (
                    <Difference budget before={planned / 100} after={paid / 100} />
                  )}
                </td>
                <td className="text-right">
                  <BudgetGapVariation
                    year={row.year}
                    current={spendingGap(row)}
                    previous={previous ? spendingGap(previous) : null}
                  />
                </td>
              </tr>
            );
          })}
      </tbody>
    </BudgetHistoryTable>
  );
}

export function StandardBudgetSummary({
  year,
  rows,
}: {
  year: number;
  rows: readonly StandardBudgetYear[];
}) {
  const current = rows.find((row) => row.year === year);
  const previous = rows.find((row) => row.year === year - 1);
  const planned = current?.plannedSpending.cents ?? null;
  const paid = current?.paid.cents ?? null;
  const gap = budgetDifference(paid, planned);
  const ratio = paid != null && planned != null && planned > 0 ? paid / planned : null;
  const trend = (read: (row: StandardBudgetYear) => number | null) =>
    [...rows]
      .filter((row) => row.year <= year)
      .sort((a, b) => a.year - b.year)
      .flatMap((row) => {
        const value = read(row);
        return value == null ? [] : [{ year: row.year, value }];
      });

  return (
    <section
      aria-label="Riepilogo dell’anno"
      className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr"
    >
      <BudgetMetricCard
        label="Previsione iniziale di cassa"
        value={planned == null ? 'N/D' : money(planned / 100)}
        tone="violet"
        icon="budget"
        trend={trend((row) => row.plannedSpending.cents)}
        ratio={null}
        caption={current?.plannedSpending.note ?? 'Pagamenti previsti nel perimetro di confronto'}
      />
      <BudgetMetricCard
        label="Effettivamente pagato"
        value={paid == null ? 'N/D' : money(paid / 100)}
        tone="blue"
        icon="paid"
        trend={trend((row) => row.paid.cents)}
        ratio={ratio}
        caption={
          current?.paid.note ??
          (ratio == null
            ? 'Pagamenti effettivi nel perimetro di confronto'
            : 'del preventivo di cassa pagato')
        }
      >
        {paid != null && (
          <AnnualVariation
            year={year}
            label="Pagamenti"
            current={paid}
            previous={previous?.paid.cents ?? null}
          />
        )}
      </BudgetMetricCard>
      <BudgetMetricCard
        label="Differenza dal preventivo"
        value={gap == null ? 'N/D' : change(gap / 100)}
        tone={gap == null || gap === 0 ? 'blue' : gap > 0 ? 'red' : 'green'}
        icon="change"
        trend={trend(spendingGap)}
        ratio={null}
        caption="Pagamenti meno previsione iniziale di cassa"
      >
        {paid != null && planned != null && (
          <AnnualVariation
            year={year}
            label="Differenza dal preventivo"
            current={paid}
            previous={planned}
          />
        )}
      </BudgetMetricCard>
    </section>
  );
}
