'use client';

import { Tooltip } from '@base-ui/react/tooltip';

import { change, money } from './amounts';

const percent = new Intl.NumberFormat('it-IT', {
  style: 'percent',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

export function AnnualVariation({
  year,
  label,
  current,
  previous,
  previousLabel = String(year - 1),
  currentLabel = String(year),
  positiveIsGreen = false,
  neutral = false,
}: {
  year: number;
  label: string;
  current: number | null;
  previous: number | null;
  previousLabel?: string;
  currentLabel?: string;
  positiveIsGreen?: boolean;
  neutral?: boolean;
}) {
  if (current == null || previous == null) {
    return (
      <span
        className="text-xs text-muted-foreground"
        aria-label="Dato non disponibile"
        title="Dato non disponibile"
      >
        N/D
      </span>
    );
  }

  const delta = current - previous;
  const rate = previous === 0 ? 'n.c.' : percent.format(delta / Math.abs(previous));
  const tone =
    neutral || previous === 0 || delta === 0
      ? 'border-border text-muted-foreground'
      : delta > 0 === positiveIsGreen
        ? 'border-green-500/30 bg-green-50 text-green-900 dark:bg-green-950/60 dark:text-emerald-300'
        : 'border-red-500/30 bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-300';
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        type="button"
        aria-label={`${label}, variazione rispetto ${previousLabel === String(year - 1) ? 'al' : 'a'} ${previousLabel}: ${previous === 0 ? 'percentuale non calcolabile su base zero' : rate}`}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs leading-none font-semibold tabular-nums hover:brightness-110 focus-visible:outline-2 focus-visible:outline-ring ${tone}`}
      >
        {!neutral && previous !== 0 && delta !== 0 && (
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={delta < 0 ? 'scale-y-[-1]' : undefined}
          >
            <path d="m2 11 4-4 3 3 5-5m-4 0h4v4" />
          </svg>
        )}
        {rate}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} collisionPadding={12} className="z-[100]">
          <Tooltip.Popup className="grid gap-1 rounded-lg border border-border bg-popover px-3 py-2 text-xs tabular-nums text-popover-foreground shadow-lg">
            <span>
              {previousLabel} · {money(previous / 100)}
            </span>
            <span>
              {currentLabel} · {money(current / 100)}
            </span>
            <strong>Variazione · {change(delta / 100)}</strong>
            {previous === 0 && <span>Percentuale non calcolabile su base zero</span>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function BudgetGapVariation({
  year,
  current,
  previous,
}: {
  year: number;
  current: number | null;
  previous: number | null;
}) {
  const size = current == null ? null : Math.abs(current);
  const priorSize = previous == null ? null : Math.abs(previous);
  return (
    <div>
      <AnnualVariation
        year={year}
        label="Distanza dal preventivo"
        current={size}
        previous={priorSize}
        previousLabel={`Divario ${year - 1}`}
        currentLabel={`Divario ${year}`}
        neutral
      />
      {size != null && priorSize != null && (
        <span className="block text-xs text-muted-foreground">
          {size === priorSize
            ? 'Divario invariato'
            : size > priorSize
              ? 'Divario più ampio'
              : 'Divario più stretto'}
        </span>
      )}
    </div>
  );
}
