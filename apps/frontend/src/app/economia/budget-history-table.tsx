import type { ReactNode } from 'react';

export function BudgetHistoryTable({
  title,
  description,
  children,
  tableClassName,
  compact = false,
  minWidth = 'min-w-max',
}: {
  title: string;
  description: string;
  children: ReactNode;
  tableClassName?: string;
  compact?: boolean;
  minWidth?: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-4">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div
        role="region"
        aria-label={`${title} · tabella scorrevole`}
        tabIndex={0}
        className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
      >
        <table
          className={
            tableClassName ??
            `w-full ${minWidth} text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3`
          }
          data-compact={compact ? 'true' : undefined}
        >
          {children}
        </table>
      </div>
    </section>
  );
}
