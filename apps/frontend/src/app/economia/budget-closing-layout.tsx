import type { ReactNode } from 'react';

import { change, money } from './amounts';

export const closingColumns =
  'grid divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0';
export const closingPanel = 'grid content-start gap-2 px-4 py-3.5';
export const closingHeroValue = 'mt-0.5 text-2xl font-semibold tracking-tight tabular-nums';

export function ClosingValue({
  cents,
  signed = false,
  missingLabel = 'Dato non disponibile',
}: {
  cents: number | null | undefined;
  signed?: boolean;
  missingLabel?: string;
}) {
  if (cents == null) return <span className="text-sm text-muted-foreground">{missingLabel}</span>;
  return signed ? change(cents / 100) : money(cents / 100);
}

export function ClosingRow({
  label,
  cents,
  signed,
  swatch,
  children,
}: {
  label: string;
  cents: number | null | undefined;
  signed?: boolean;
  swatch?: string;
  children?: ReactNode;
}) {
  const tone =
    !signed || cents == null || cents === 0
      ? ''
      : cents > 0
        ? 'text-teal-700 dark:text-teal-300'
        : 'text-red-700 dark:text-red-300';

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5">
      <dt className="text-sm text-muted-foreground">
        {swatch && (
          <span aria-hidden="true" className={`me-1.5 inline-block size-2 rounded-xs ${swatch}`} />
        )}
        {label}
      </dt>
      <dd className={`ms-auto font-medium whitespace-nowrap tabular-nums ${tone}`}>
        <ClosingValue cents={cents} signed={signed} />
      </dd>
      {children && <dd className="basis-full">{children}</dd>}
    </div>
  );
}

export function ClosingBar({ value, scale, fill }: { value: number; scale: number; fill: string }) {
  return (
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted-foreground/30">
      <div className={`h-full ${fill}`} style={{ width: `${(value / scale) * 100}%` }} />
    </div>
  );
}
