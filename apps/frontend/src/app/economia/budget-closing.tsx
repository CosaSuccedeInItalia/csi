import type { ReactNode } from 'react';

import { money } from './amounts';

type ClosingMetric = {
  label: string;
  cents: number | null | undefined;
  description: string;
  source?: string | null;
  relatedSources?: { url: string; label: string }[];
  status?: string;
};

type ClosingSectionProps = { id?: string; title: string; description: string };

export function BudgetClosingSection({
  id = 'chiusura-anno',
  title,
  description,
  children,
}: ClosingSectionProps & { children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="border-b border-border px-4 py-3">
        <h2 id={`${id}-heading`} className="text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </section>
  );
}

export function BudgetClosing({
  id,
  title,
  description,
  metrics,
  note,
}: ClosingSectionProps & {
  metrics: readonly ClosingMetric[];
  note?: ReactNode;
}) {
  return (
    <BudgetClosingSection id={id} title={title} description={description}>
      <dl className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ label, cents, description, source, relatedSources, status }) => (
          <div className="grid content-start gap-1 bg-card px-4 py-3" key={label}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {cents == null ? (
                <span className="text-sm font-medium text-muted-foreground">
                  {status ?? 'Dato non disponibile'}
                </span>
              ) : (
                money(cents / 100)
              )}
            </dd>
            <dd className="text-sm text-muted-foreground">{description}</dd>
            {cents != null && status && <dd className="text-xs text-muted-foreground">{status}</dd>}
            {source && (
              <dd className="flex flex-wrap gap-2">
                <a
                  href={source}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Fonte PDF · ${label}`}
                  className="text-xs underline underline-offset-4"
                >
                  Fonte PDF
                </a>
                {relatedSources?.map(({ url, label: page }) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs underline underline-offset-4"
                    aria-label={`${label} · ${page}`}
                  >
                    {page}
                  </a>
                ))}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {note && (
        <div className="grid gap-1 border-t border-border px-4 py-3 text-sm text-muted-foreground">
          {note}
        </div>
      )}
    </BudgetClosingSection>
  );
}
