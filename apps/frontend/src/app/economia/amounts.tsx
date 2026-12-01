const euros = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const signedEuros = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'exceptZero',
});
export const money = (value: number | null | undefined) =>
  value == null ? '—' : euros.format(value);
export const change = (value: number | null | undefined) =>
  value == null ? '—' : signedEuros.format(value);

const signedPercent = new Intl.NumberFormat('it-IT', {
  style: 'percent',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

export function Difference({
  before,
  after,
  budget = false,
}: {
  before?: number | null;
  after?: number | null;
  budget?: boolean;
}) {
  if (before == null || after == null) {
    return <span className="text-xs text-muted-foreground">Dato assente</span>;
  }

  const cents = Math.round(after * 100) - Math.round(before * 100);
  if (cents === 0) return <span className="text-xs text-muted-foreground">0 € · 0%</span>;

  const up = cents > 0;
  const budgetTone = up
    ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100'
    : 'border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950/60 dark:text-green-100';
  const comparisonTone = up
    ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100'
    : 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-100';

  return (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-1.5 rounded-md border px-2 py-1 text-xs tabular-nums ${budget ? budgetTone : comparisonTone}`}
    >
      <span>
        <span aria-hidden="true">{up ? '↑' : '↓'}</span>
        {budget ? (
          <span className="sr-only">{up ? 'Sopra budget' : 'Sotto budget'}</span>
        ) : (
          <span className="sr-only">{up ? 'Aumento' : 'Diminuzione'}</span>
        )}
      </span>
      <strong className="font-semibold">{change(cents / 100)}</strong>
      {before !== 0 && <span>{signedPercent.format(cents / Math.abs(before * 100))}</span>}
    </span>
  );
}
