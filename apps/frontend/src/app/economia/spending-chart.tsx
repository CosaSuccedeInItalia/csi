'use client';

import { type ComponentProps, useState } from 'react';

import { AnnualVariation } from './annual-variation';
import { money } from './amounts';

const cameraGroups = [
  { id: 'I', name: 'Funzionamento', color: '#09b8a6' },
  { id: 'II', name: 'Investimenti', color: '#efac13' },
  { id: 'III', name: 'Previdenza', color: '#8581ff' },
] as const;

export type SpendingItem = { code: string; name: string; title: string; amount: number };
export type SpendingGroup = { id: string; name: string; color: string };
type Target = { group: string; code?: string };

const share = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const center = 180;
const outer = 157;
const point = (angle: number, radius: number) => ({
  x: center + Math.sin(angle) * radius,
  y: center - Math.cos(angle) * radius,
});

export function StandardBudgetChart({
  priorItems = [],
  ...props
}: Omit<
  ComponentProps<typeof SpendingChart>,
  'title' | 'measureLabel' | 'amountLabel' | 'priorItems'
> & {
  priorItems?: SpendingItem[];
}) {
  if (
    props.officialTotal == null ||
    !props.items.some(({ amount }) => amount > 0) ||
    props.items.some(({ amount }) => !Number.isSafeInteger(amount) || amount < 0)
  ) {
    return (
      <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
        <h2 className="border-b border-border px-4 py-3 text-base font-semibold">
          Ripartizione delle spese
        </h2>
        <p className="px-4 py-3 text-sm text-muted-foreground">
          Dati di cassa per capitolo non sufficienti per la ripartizione.
        </p>
      </section>
    );
  }
  return (
    <SpendingChart
      {...props}
      priorItems={priorItems}
      comparisonNote={
        props.comparisonNote ??
        (priorItems.length === 0
          ? 'Variazione annua non disponibile per questa ripartizione.'
          : props.forecast
            ? 'Variazione rispetto alla previsione iniziale di cassa dell’anno precedente.'
            : 'Variazione rispetto ai pagamenti effettivi dell’anno precedente.')
      }
      title="Ripartizione delle spese"
      measureLabel={props.forecast ? 'Pagamenti previsti' : 'Pagamenti effettivi'}
      amountLabel={props.forecast ? 'Previsione iniziale di cassa' : 'Pagamenti effettivi'}
    />
  );
}

export function SpendingChart({
  items,
  priorItems,
  comparableGroups,
  officialTotal,
  forecast,
  year,
  groups = cameraGroups,
  title = 'Ripartizione delle spese',
  measureLabel,
  amountLabel,
  comparisonNote,
  perimeterNote,
  titleId = 'annual-spending-chart',
  note,
  categoryOnly = false,
}: {
  items: SpendingItem[];
  priorItems: SpendingItem[];
  comparableGroups?: string[];
  officialTotal?: number | null;
  forecast: boolean;
  year: number;
  groups?: readonly SpendingGroup[];
  title?: string;
  measureLabel?: string;
  amountLabel?: string;
  comparisonNote?: string;
  perimeterNote?: string;
  titleId?: string;
  note?: string;
  categoryOnly?: boolean;
}) {
  const [hovered, setHovered] = useState<Target | null>(null);
  const [focused, setFocused] = useState<Target | null>(null);
  const [selected, setSelected] = useState<Target | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const active = hovered ?? focused ?? selected;
  const represented = items.reduce(
    (sum, item) => (groups.some(({ id }) => id === item.title) ? sum + item.amount : sum),
    0,
  );
  const total = officialTotal ?? represented;
  const discrepancy = total - represented;
  const shareBase = Math.max(total, represented);
  const maxAmount = Math.max(1, ...items.map(({ amount }) => amount));
  const slices = groups
    .map((group) => {
      const chapters = items
        .filter(({ title }) => title === group.id)
        .sort((a, b) => b.amount - a.amount);
      const priorChapters = priorItems.filter(({ title }) => title === group.id);
      const previous =
        priorChapters.length && (comparableGroups == null || comparableGroups.includes(group.id))
          ? priorChapters.reduce((sum, item) => sum + item.amount, 0)
          : null;
      return {
        ...group,
        chapters,
        previous,
        amount: chapters.reduce((sum, item) => sum + item.amount, 0),
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const activeGroup = slices.find(({ id }) => id === active?.group);
  const activeItem = activeGroup?.chapters.find(({ code }) => code === active?.code);
  const amount = activeItem?.amount ?? activeGroup?.amount ?? total;
  const basis = measureLabel ?? (forecast ? 'Spesa prevista' : 'Spesa pagata');
  const label = activeItem?.name ?? activeGroup?.name ?? basis;
  const ratio = (value: number) => share.format(shareBase === 0 ? 0 : value / shareBase);

  function selectGroup(group: string) {
    const isOpen = expanded === group;
    setExpanded(isOpen ? null : group);
    setSelected(isOpen ? null : { group });
  }

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="border-b border-border px-4 py-3">
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">
          {basis} nel {year} per {categoryOnly ? 'categoria' : 'categoria e capitolo'}
        </p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </header>
      <div className="grid items-start gap-5 p-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div
          className="relative mx-auto aspect-square w-full max-w-[22rem] rounded-lg"
          style={{
            backgroundImage: 'radial-gradient(var(--border) 0.8px, transparent 0.8px)',
            backgroundSize: '9px 9px',
          }}
        >
          <svg
            viewBox="0 0 360 360"
            className="absolute inset-0 size-full"
            aria-hidden="true"
            onPointerLeave={() => setHovered(null)}
          >
            {[83, 110, 135, outer].map((r) => (
              <circle
                key={r}
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke="var(--border)"
                strokeDasharray={r === 83 ? undefined : '2 4'}
              />
            ))}
            {slices.map(({ id, color, chapters, amount: groupAmount }, index) => {
              const radiansPerEuro = shareBase === 0 ? 0 : (Math.PI * 2) / shareBase;
              const precedingAmount = slices
                .slice(0, index)
                .reduce((sum, slice) => sum + slice.amount, 0);
              const start = precedingAmount * radiansPerEuro;
              const sweep = groupAmount * radiansPerEuro;
              const gap = Math.min(0.026, sweep / 5);
              const arcStart = point(start + gap, outer);
              const arcEnd = point(start + sweep - gap, outer);
              const arc = `M ${arcStart.x} ${arcStart.y} A ${outer} ${outer} 0 ${sweep - 2 * gap > Math.PI ? 1 : 0} 1 ${arcEnd.x} ${arcEnd.y}`;
              const highlighted = !active || active.group === id;
              const bars = chapters.filter((item) => item.amount > 0);
              return (
                <g key={id} opacity={highlighted ? 1 : 0.26} className="transition-opacity">
                  {sweep > 0 && (
                    <g
                      onPointerEnter={() => setHovered({ group: id })}
                      onPointerLeave={() => setHovered(null)}
                      onClick={() => selectGroup(id)}
                      className="cursor-pointer"
                    >
                      <path d={arc} fill="none" stroke="transparent" strokeWidth="18" />
                      <path
                        d={arc}
                        fill="none"
                        stroke={color}
                        strokeWidth={active?.group === id ? 8 : 6}
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    </g>
                  )}
                  {bars.map(({ code, amount: value }, index) => {
                    const bearing = start + ((index + 0.5) / bars.length) * sweep;
                    const inner = point(bearing, 91);
                    const end = point(bearing, 91 + Math.max(3, (value / maxAmount) * 49));
                    const track = point(bearing, 140);
                    const width = Math.min(8, Math.max(2, (sweep / bars.length) * 73));
                    const highlightedBar = !active?.code || active.code === code;
                    return (
                      <g
                        key={code}
                        className="cursor-pointer"
                        onPointerEnter={() => setHovered({ group: id, code })}
                        onPointerLeave={() => setHovered(null)}
                        onClick={() => {
                          setExpanded(id);
                          setSelected({ group: id, code });
                        }}
                      >
                        <line
                          x1={inner.x}
                          y1={inner.y}
                          x2={track.x}
                          y2={track.y}
                          stroke="var(--border)"
                          strokeWidth={width}
                          strokeLinecap="round"
                        />
                        <line
                          x1={inner.x}
                          y1={inner.y}
                          x2={end.x}
                          y2={end.y}
                          stroke={color}
                          strokeWidth={active?.code === code ? width + 2 : width}
                          strokeLinecap="round"
                          opacity={highlightedBar ? 1 : 0.38}
                          pointerEvents="none"
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-[28%] flex flex-col items-center justify-center gap-1 text-center">
            <span className="line-clamp-3 text-xs leading-tight text-muted-foreground">
              {label}
            </span>
            <strong
              title={money(amount / 100)}
              className="text-xl font-semibold tabular-nums sm:text-2xl"
            >
              {compact.format(amount / 100)}
            </strong>
            <span className="text-xs tabular-nums text-muted-foreground">
              {money(amount / 100)}
            </span>
            {active && (
              <span className="text-xs text-muted-foreground">{ratio(amount)} del totale</span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
            <span>Voci di spesa</span>
            <span className="ms-auto">
              {amountLabel ?? (forecast ? 'Importo previsto' : 'Importo pagato')}
            </span>
            <span className="w-24 shrink-0 text-right">Var. vs {year - 1}</span>
          </div>
          {slices.map(({ id, name, color, amount: groupAmount, chapters, previous }) => (
            <div key={id} className="border-b border-border">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-expanded={expanded === id}
                  onClick={() => selectGroup(id)}
                  onPointerEnter={() => setHovered({ group: id })}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setFocused({ group: id })}
                  onBlur={() => setFocused(null)}
                  className={`flex w-full items-center gap-3 rounded-md px-2 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring ${active?.group === id ? 'bg-muted' : 'hover:bg-muted/50'}`}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-background"
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {ratio(groupAmount)} del totale
                    </span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums">
                    {money(groupAmount / 100)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`text-muted-foreground ${expanded === id ? 'rotate-180' : ''}`}
                  >
                    ⌄
                  </span>
                </button>
                <div className="w-24 shrink-0 text-right">
                  <AnnualVariation
                    year={year}
                    label={name}
                    current={discrepancy === 0 ? groupAmount : null}
                    previous={previous}
                  />
                </div>
              </div>
              {expanded === id && (
                <ul className="max-h-56 overflow-y-auto border-t border-border py-1">
                  {chapters.map(({ code, name: chapterName, amount: value }) => (
                    <li key={code} className="flex items-center gap-2">
                      <button
                        type="button"
                        onPointerEnter={() => setHovered({ group: id, code })}
                        onPointerLeave={() => setHovered(null)}
                        onFocus={() => setFocused({ group: id, code })}
                        onBlur={() => setFocused(null)}
                        onClick={() =>
                          setSelected(selected?.code === code ? { group: id } : { group: id, code })
                        }
                        aria-pressed={selected?.code === code}
                        className={`flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${active?.code === code ? 'bg-muted' : 'hover:bg-muted/50'}`}
                      >
                        <span>
                          <span className="me-2 font-mono text-muted-foreground">{code}</span>
                          {chapterName}
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          {money(value / 100)}
                          <span className="block text-muted-foreground">
                            {ratio(value)} del totale
                          </span>
                        </span>
                      </button>
                      <div className="w-24 shrink-0 text-right">
                        <AnnualVariation
                          year={year}
                          label={chapterName}
                          current={value}
                          previous={priorItems.find((item) => item.code === code)?.amount ?? null}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {discrepancy > 0 && (
            <div className="flex justify-between gap-3 border-b border-border px-2 py-3 text-sm text-muted-foreground">
              <span>Quota senza dettaglio verificato · {ratio(discrepancy)} del totale</span>
              <span className="shrink-0 tabular-nums">{money(discrepancy / 100)}</span>
            </div>
          )}
          {discrepancy !== 0 && (
            <p className="px-2 pt-2 text-xs text-muted-foreground">
              {discrepancy > 0
                ? `Il dettaglio del grafico copre il ${ratio(represented)} del totale ufficiale.`
                : `Il dettaglio disponibile somma ${money(represented / 100)}. Le quote si riferiscono a questa somma, in attesa di riconciliazione con il totale ufficiale.`}
            </p>
          )}
          <div className="flex items-center justify-between gap-3 px-2 py-3 text-sm font-semibold">
            <span>{officialTotal == null ? 'Totale' : 'Totale ufficiale'}</span>
            <span className="tabular-nums">{money(total / 100)}</span>
          </div>
          <p className="px-2 text-xs text-muted-foreground">
            {comparisonNote ??
              (forecast
                ? 'Variazione rispetto agli impegni del consuntivo precedente.'
                : 'Variazione rispetto ai pagamenti del consuntivo precedente.')}
          </p>
          <p className="px-2 text-xs text-muted-foreground">
            {perimeterNote ??
              'Perimetro dei titoli I–III. Gli archi mostrano le quote per categoria e le barre i singoli capitoli con importi sopra zero.'}
          </p>
        </div>
      </div>
    </section>
  );
}
