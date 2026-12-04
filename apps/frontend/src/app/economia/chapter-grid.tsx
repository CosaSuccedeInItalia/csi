'use client';

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';
import { AnnualVariation } from './annual-variation';
import { change, money } from './amounts';

const DisclosureState = createContext<((open: boolean) => void) | null>(null);

export function ChapterDisclosure({ children }: { children: ReactNode }) {
  const update = useContext(DisclosureState);
  return (
    <details
      className="group min-w-0 flex-1"
      onToggle={(event) => update?.(event.currentTarget.open)}
    >
      {children}
    </details>
  );
}

type Row = {
  code: string;
  anchor: string;
  label: string;
  before: number | null;
  after: number | null;
  displayAmount?: number | null;
  singleValueStatus?: string;
  content: ReactNode;
  expandedContent?: ReactNode;
  breakdown?: {
    label: string;
    items: (
      | { name: string; amount: number }
      | { heading: string }
      | {
          name: string;
          before: number | null;
          after: number | null;
          description: ReactNode;
          total?: boolean;
        }
    )[];
  };
};
type Group = { id: string; label: string; rows: Row[] };
const filters = [
  ['all', 'Tutti'],
  ['over', 'Sopra riferimento'],
  ['under', 'Sotto riferimento'],
] as const;
const percent = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 1 });
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function ChapterProgress({
  before,
  after,
}: {
  before: number | null;
  after: number | null;
}) {
  if (before == null || before <= 0 || after == null)
    return <span className="text-muted-foreground">—</span>;
  const ratio = after / before;
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full ${ratio > 1 ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }}
        />
      </div>
      <span className="min-w-10 text-right text-xs tabular-nums">{percent.format(ratio)}</span>
    </div>
  );
}

function sum(rows: Row[], key: 'before' | 'after', requireComplete: boolean) {
  const allValues = rows.map((row) => row[key]);
  if (requireComplete && allValues.some((value) => value === null)) return null;
  const values = allValues.filter((value) => value !== null);
  return values.length
    ? values.reduce((total, value) => total + Math.round(value * 100), 0) / 100
    : null;
}

export function ChapterGrid({
  groups,
  beforeLabel,
  afterLabel,
  year,
  groupPrefix = 'annual-title',
  caption = 'Capitoli di spesa annuali',
  requireCompleteGroup = false,
  singleValueLabel,
}: {
  groups: Group[];
  beforeLabel: string;
  afterLabel: string;
  year: number;
  groupPrefix?: string;
  caption?: string;
  requireCompleteGroup?: boolean;
  singleValueLabel?: string;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(() => groups.map(({ id }) => id));
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const columnCount = singleValueLabel ? 2 : 5;
  useEffect(() => {
    function revealLinkedChapter() {
      const anchor = window.location.hash.slice(1);
      const group = groups.find(({ rows }) => rows.some((row) => row.anchor === anchor));
      if (!group) return;
      setCollapsed((ids) => ids.filter((id) => id !== group.id));
      window.requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView());
    }

    revealLinkedChapter();
    window.addEventListener('hashchange', revealLinkedChapter);
    return () => window.removeEventListener('hashchange', revealLinkedChapter);
  }, [groups]);
  const needle = normalize(query.trim());
  const visible = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter(({ code, label, before, after }) => {
        if (!normalize(`${code} ${label}`).includes(needle)) return false;
        if (filter === 'all') return true;
        if (before == null || after == null) return false;
        return filter === 'over' ? after > before : after < before;
      }),
    }))
    .filter((group) => group.rows.length > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-2.5">
        {!singleValueLabel && (
          <div className="flex flex-wrap gap-1.5" aria-label="Filtra per scostamento" role="group">
            {filters.map(([id, label]) => (
              <button
                type="button"
                key={id}
                onClick={() => {
                  setFilter(id);
                  setExpandedChapters({});
                }}
                aria-pressed={filter === id}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring ${filter === id ? 'bg-muted text-foreground' : 'hover:bg-muted/50'}`}
              >
                {id !== 'all' && (
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full ${id === 'over' ? 'bg-red-500' : 'bg-emerald-500'}`}
                  />
                )}
                {label}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
          <span aria-hidden="true" className="text-muted-foreground">
            ⌕
          </span>
          <span className="sr-only">Cerca capitolo</span>
          <input
            type="search"
            placeholder="Cerca capitolo o codice…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCollapsed([]);
              setExpandedChapters({});
            }}
            className="w-44 bg-transparent text-xs outline-none"
          />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table
          className={`w-full ${singleValueLabel ? 'min-w-[34rem]' : 'min-w-[49rem]'} table-fixed text-sm [&_td]:border-s [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5`}
        >
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="text-left">
                Capitolo
              </th>
              {singleValueLabel ? (
                <th scope="col" className="w-40 border-s border-border text-right">
                  {singleValueLabel}
                </th>
              ) : (
                <>
                  <th scope="col" className="w-36 border-s border-border text-left">
                    Rapporto al riferimento
                  </th>
                  <th scope="col" className="w-36 border-s border-border text-right">
                    {beforeLabel}
                  </th>
                  <th scope="col" className="w-36 border-s border-border text-right">
                    {afterLabel}
                  </th>
                  <th scope="col" className="w-32 border-s border-border text-right">
                    Scostamento
                  </th>
                </>
              )}
            </tr>
          </thead>
          {visible.map(({ id, label, rows }) => {
            const open = !collapsed.includes(id);
            const before = singleValueLabel ? null : sum(rows, 'before', requireCompleteGroup);
            const after = sum(rows, 'after', requireCompleteGroup);
            const delta = before == null || after == null ? null : after - before;
            return (
              <tbody
                key={id}
                id={`${groupPrefix}-${id}`}
                className="scroll-mt-24 divide-y divide-border border-b border-border last:border-b-0"
              >
                <tr className="bg-muted/45 font-semibold">
                  <th scope="rowgroup" className="text-left">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => {
                        setCollapsed((ids) =>
                          ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
                        );
                        if (open)
                          setExpandedChapters((state) => {
                            const next = { ...state };
                            for (const row of rows) delete next[row.code];
                            return next;
                          });
                      }}
                      className="flex w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span
                        aria-hidden="true"
                        className={`text-muted-foreground ${open ? 'rotate-90' : ''}`}
                      >
                        ›
                      </span>
                      <span
                        aria-hidden="true"
                        className="rounded border border-border px-1 font-mono text-xs"
                      >
                        {id}
                      </span>
                      {label}
                      <span className="text-xs font-normal text-muted-foreground">
                        {rows.length}
                      </span>
                    </button>
                  </th>
                  {singleValueLabel ? (
                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {money(after)}
                    </td>
                  ) : (
                    <>
                      <td>
                        <ChapterProgress before={before} after={after} />
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">{money(before)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{money(after)}</td>
                      <td
                        className={`whitespace-nowrap text-right tabular-nums ${delta == null || Math.round(delta * 100) === 0 ? '' : delta > 0 ? 'bg-red-500/10 text-red-700 dark:text-red-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}
                      >
                        {change(delta)}
                      </td>
                    </>
                  )}
                </tr>
                {open &&
                  rows.map(
                    ({
                      code,
                      anchor,
                      label: chapterLabel,
                      before: base,
                      after: current,
                      displayAmount,
                      singleValueStatus,
                      content,
                      breakdown,
                      expandedContent,
                    }) => (
                      <Fragment key={`${code}-${filter}-${needle}`}>
                        <tr
                          id={anchor}
                          className="scroll-mt-24 hover:bg-muted/30 focus-within:bg-muted/20"
                        >
                          <th scope="row" className="ps-5 text-left font-normal">
                            <DisclosureState.Provider
                              value={
                                breakdown || expandedContent
                                  ? (isOpen) =>
                                      setExpandedChapters((state) => ({ ...state, [code]: isOpen }))
                                  : null
                              }
                            >
                              {content}
                            </DisclosureState.Provider>
                          </th>
                          {singleValueLabel ? (
                            <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                              <span className="inline-flex flex-col items-end gap-0.5">
                                <span>
                                  {money(displayAmount === undefined ? current : displayAmount)}
                                </span>
                                {singleValueStatus && (
                                  <span className="text-xs font-normal text-amber-700 dark:text-amber-300">
                                    {singleValueStatus}
                                  </span>
                                )}
                              </span>
                            </td>
                          ) : (
                            <>
                              <td>
                                <ChapterProgress before={base} after={current} />
                              </td>
                              <td className="whitespace-nowrap text-right tabular-nums">
                                {money(base)}
                              </td>
                              <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                                {money(current)}
                              </td>
                              <td
                                className={`text-right ${base == null || current == null || base === current ? '' : current > base ? 'bg-red-500/10' : 'bg-emerald-500/10'}`}
                              >
                                <AnnualVariation
                                  year={year}
                                  label={chapterLabel}
                                  previous={base == null ? null : Math.round(base * 100)}
                                  current={current == null ? null : Math.round(current * 100)}
                                  previousLabel={beforeLabel}
                                  currentLabel={afterLabel}
                                />
                              </td>
                            </>
                          )}
                        </tr>
                        {breakdown &&
                          expandedChapters[code] &&
                          breakdown.items.map((item) =>
                            'heading' in item ? (
                              <tr key={item.heading} className="bg-muted/45 text-xs font-semibold">
                                <td colSpan={columnCount} className="!ps-10">
                                  {item.heading}
                                </td>
                              </tr>
                            ) : (
                              <tr
                                key={item.name}
                                className={`text-xs ${'total' in item && item.total ? 'bg-muted/60 font-semibold' : 'bg-muted/25'}`}
                              >
                                <th scope="row" className="!ps-10 text-left font-normal">
                                  {'description' in item ? item.description : item.name}
                                </th>
                                {'amount' in item ? (
                                  <td colSpan={columnCount - 1}>
                                    <div className="flex items-baseline justify-between gap-3">
                                      <span className="text-muted-foreground">
                                        {breakdown.label}
                                      </span>
                                      <span className="font-semibold tabular-nums">
                                        {money(item.amount)}
                                      </span>
                                    </div>
                                  </td>
                                ) : (
                                  <>
                                    <td>
                                      <ChapterProgress before={item.before} after={item.after} />
                                    </td>
                                    <td className="whitespace-nowrap text-right tabular-nums">
                                      {money(item.before)}
                                    </td>
                                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                                      {money(item.after)}
                                    </td>
                                    <td
                                      className={`text-right ${item.before == null || item.after == null || item.before === item.after ? '' : item.after > item.before ? 'bg-red-500/10' : 'bg-emerald-500/10'}`}
                                    >
                                      <AnnualVariation
                                        year={year}
                                        label={item.name}
                                        previous={
                                          item.before == null ? null : Math.round(item.before * 100)
                                        }
                                        current={
                                          item.after == null ? null : Math.round(item.after * 100)
                                        }
                                        previousLabel={beforeLabel}
                                        currentLabel={afterLabel}
                                      />
                                    </td>
                                  </>
                                )}
                              </tr>
                            ),
                          )}
                        {expandedContent && expandedChapters[code] && (
                          <tr className="bg-muted/15">
                            <td colSpan={columnCount}>{expandedContent}</td>
                          </tr>
                        )}
                      </Fragment>
                    ),
                  )}
              </tbody>
            );
          })}
          {visible.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={columnCount} className="text-muted-foreground">
                  <p role="status" className="py-6 text-center">
                    Nessun capitolo corrisponde ai filtri.
                  </p>
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
    </div>
  );
}
