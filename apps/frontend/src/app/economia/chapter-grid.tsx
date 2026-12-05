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
  referenceLabel?: string;
  comparisonUnavailable?: string;
  groupReference?: { amount: number; label: string };
  displayAmount?: number | null;
  singleValueStatus?: string;
  accountingValues?: Record<string, number | null>;
  content: ReactNode;
  expandedContent?: ReactNode;
  breakdown?: {
    label: string;
    items: (
      | { name: string; amount: number; description?: ReactNode }
      | { heading: string }
      | {
          name: string;
          before: number | null;
          after: number | null;
          description: ReactNode;
          total?: boolean;
        }
      | {
          name: string;
          values: Record<string, number | null>;
          description?: ReactNode;
          total?: boolean;
          key?: string;
        }
    )[];
  };
};
type Group = {
  id: string;
  label: string;
  badge?: string;
  income?: boolean;
  publishedBefore?: number;
  publishedAfter?: number;
  publishedSources?: { before?: string; after?: string };
  rows: Row[];
};
type AccountingColumn = { key: string; label: string };
const filters = [
  ['all', 'Tutti'],
  ['over', 'Sopra riferimento'],
  ['under', 'Sotto riferimento'],
] as const;
const percent = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 1 });
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function deviationClass(delta: number | null, income: boolean, showAmount = false) {
  if (delta == null || Math.round(delta * 100) === 0) return '';
  if (delta > 0 === income) {
    return showAmount
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : 'bg-emerald-500/10';
  }
  return showAmount ? 'bg-red-500/10 text-red-700 dark:text-red-300' : 'bg-red-500/10';
}

export function ChapterProgress({
  before,
  after,
  income = false,
}: {
  before: number | null;
  after: number | null;
  income?: boolean;
}) {
  if (before == null || after == null)
    return (
      <span className="text-xs text-muted-foreground" title="Dato non disponibile">
        N/D
      </span>
    );
  if (before <= 0)
    return (
      <span
        className="text-xs text-muted-foreground"
        title="Rapporto non calcolabile su base zero o negativa"
      >
        n.c.
      </span>
    );
  const ratio = after / before;
  const barColor =
    income && ratio === 1
      ? 'bg-muted-foreground'
      : ratio > 1 === income
        ? 'bg-emerald-500'
        : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full ${barColor}`}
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

function sumAccountingValues(rows: Row[], key: string) {
  const values = rows.flatMap((row) => {
    const value = row.accountingValues?.[key];
    return value == null ? [] : [Math.round(value * 100)];
  });
  return {
    amount: values.length ? values.reduce((total, value) => total + value, 0) / 100 : null,
    count: values.length,
  };
}

export function ChapterGrid({
  groups,
  beforeLabel,
  afterLabel,
  year,
  groupPrefix = 'annual-title',
  caption = 'Capitoli di spesa annuali',
  requireCompleteGroup = false,
  showComparableSubtotal = false,
  singleValueLabel,
  accountingColumns,
}: {
  groups: Group[];
  beforeLabel: string;
  afterLabel: string;
  year: number;
  groupPrefix?: string;
  caption?: string;
  requireCompleteGroup?: boolean;
  showComparableSubtotal?: boolean;
  singleValueLabel?: string;
  accountingColumns?: AccountingColumn[];
}) {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(() => groups.map(({ id }) => id));
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const compactValues = Boolean(singleValueLabel || accountingColumns?.length);
  const columnCount = accountingColumns?.length
    ? 1 + accountingColumns.length
    : singleValueLabel
      ? 2
      : 5;
  const hasIncome = groups.some(({ income }) => income);
  const mixedDirections = hasIncome && groups.some(({ income }) => !income);
  useEffect(() => {
    function revealLinkedChapter() {
      const anchor = window.location.hash.slice(1);
      const group = groups.find(({ rows }) => rows.some((row) => row.anchor === anchor));
      if (!group) return;
      setFilter('all');
      setQuery('');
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
      rows: group.rows.filter(({ code, label, before, after, comparisonUnavailable }) => {
        if (!normalize(`${code} ${label}`).includes(needle)) return false;
        if (filter === 'all') return true;
        if (before == null || after == null || comparisonUnavailable) return false;
        return filter === 'over' ? after > before : after < before;
      }),
    }))
    .filter((group) => group.rows.length > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-2.5">
        {!compactValues && (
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
                    className={`size-2 rounded-full ${mixedDirections ? 'bg-muted-foreground' : (id === 'over') === hasIncome ? 'bg-emerald-500' : 'bg-red-500'}`}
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
      <div
        className="relative overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        role="region"
        aria-label={`${caption} · tabella scorrevole`}
        tabIndex={0}
      >
        <table
          className={`w-full ${singleValueLabel && !accountingColumns?.length ? 'min-w-[34rem]' : 'min-w-[49rem]'} table-fixed text-sm [&_td]:border-s [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5`}
        >
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="text-left">
                Capitolo
              </th>
              {accountingColumns?.length ? (
                accountingColumns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="w-36 border-s border-border text-right"
                  >
                    {column.label}
                  </th>
                ))
              ) : singleValueLabel ? (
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
          {visible.map(
            ({
              id,
              label,
              badge,
              income = false,
              publishedBefore,
              publishedAfter,
              publishedSources,
              rows,
            }) => {
              const open = !collapsed.includes(id);
              const comparableRows = showComparableSubtotal
                ? rows.flatMap((row) => {
                    const before = row.groupReference?.amount ?? row.before;
                    if (before == null || row.after == null || row.comparisonUnavailable) return [];
                    return [
                      {
                        ...row,
                        before,
                        referenceLabel: row.groupReference?.label ?? row.referenceLabel,
                      },
                    ];
                  })
                : rows;
              const baseLabel = showComparableSubtotal
                ? (comparableRows.find((row) => row.groupReference)?.groupReference?.label ??
                  comparableRows.find((row) => row.referenceLabel)?.referenceLabel)
                : undefined;
              const summaryRows = showComparableSubtotal
                ? comparableRows.filter((row) => row.referenceLabel === baseLabel)
                : rows;
              const showPublished = filter === 'all' && needle === '';
              const publishedPair =
                showPublished && publishedBefore != null && publishedAfter != null;
              const partial =
                showComparableSubtotal && summaryRows.length < rows.length && !publishedPair;
              const before = singleValueLabel
                ? null
                : publishedPair
                  ? publishedBefore
                  : sum(summaryRows, 'before', requireCompleteGroup);
              const fullBefore =
                (showPublished ? publishedBefore : undefined) ??
                sum(rows, 'before', requireCompleteGroup);
              const displayedBefore = before ?? fullBefore;
              const fullAfter =
                (showPublished ? publishedAfter : undefined) ??
                sum(rows, 'after', requireCompleteGroup);
              const after = publishedPair
                ? publishedAfter
                : summaryRows.length
                  ? sum(summaryRows, 'after', requireCompleteGroup)
                  : fullAfter;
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
                          {badge ?? id}
                        </span>
                        {label}
                        <span className="text-xs font-normal text-muted-foreground">
                          {rows.length}
                        </span>
                      </button>
                    </th>
                    {accountingColumns?.length ? (
                      accountingColumns.map((column) => {
                        const total = sumAccountingValues(rows, column.key);
                        return (
                          <td
                            key={column.key}
                            className="whitespace-nowrap border-s border-border text-right font-semibold tabular-nums"
                          >
                            {money(total.amount)}
                            {total.count > 0 && total.count < rows.length && (
                              <span className="block text-xs font-normal text-muted-foreground">
                                {total.count}/{rows.length} dati disponibili
                              </span>
                            )}
                          </td>
                        );
                      })
                    ) : singleValueLabel ? (
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {money(after)}
                      </td>
                    ) : (
                      <>
                        <td>
                          <ChapterProgress before={before} after={after} income={income} />
                        </td>
                        <td className="whitespace-nowrap text-right tabular-nums">
                          {displayedBefore == null ? 'N/D' : money(displayedBefore)}
                          {showPublished &&
                            publishedSources?.before &&
                            displayedBefore === publishedBefore && (
                              <a
                                href={publishedSources.before}
                                className="block text-xs font-normal underline"
                                aria-label={`Fonte preventivo · ${label}`}
                              >
                                Fonte PDF
                              </a>
                            )}
                          {before != null && baseLabel && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {baseLabel}
                            </span>
                          )}
                          {partial && summaryRows.length > 0 && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {summaryRows.length}/{rows.length} capitoli confrontabili
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-right tabular-nums">
                          {after == null ? 'N/D' : money(after)}
                          {showPublished && publishedSources?.after && after === publishedAfter && (
                            <a
                              href={publishedSources.after}
                              className="block text-xs font-normal underline"
                              aria-label={`Fonte consuntivo · ${label}`}
                            >
                              Fonte PDF
                            </a>
                          )}
                          {partial && summaryRows.length > 0 && fullAfter != null && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              Totale {money(fullAfter)}
                            </span>
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap text-right tabular-nums ${deviationClass(delta, income, true)}`}
                        >
                          {delta == null ? 'N/D' : change(delta)}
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
                        referenceLabel,
                        comparisonUnavailable,
                        displayAmount,
                        singleValueStatus,
                        content,
                        breakdown,
                        expandedContent,
                        accountingValues,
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
                                        setExpandedChapters((state) => ({
                                          ...state,
                                          [code]: isOpen,
                                        }))
                                    : null
                                }
                              >
                                {content}
                              </DisclosureState.Provider>
                            </th>
                            {accountingColumns?.length ? (
                              accountingColumns.map((column) => (
                                <td
                                  key={column.key}
                                  className="whitespace-nowrap text-right tabular-nums"
                                >
                                  {money(accountingValues?.[column.key] ?? null)}
                                </td>
                              ))
                            ) : singleValueLabel ? (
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
                                  {comparisonUnavailable ? (
                                    <span className="text-xs text-muted-foreground">
                                      Non omogeneo
                                    </span>
                                  ) : (
                                    <ChapterProgress
                                      before={base}
                                      after={current}
                                      income={income}
                                    />
                                  )}
                                </td>
                                <td className="whitespace-nowrap text-right tabular-nums">
                                  {base == null ? 'N/D' : money(base)}
                                  {base != null && referenceLabel && (
                                    <span className="block text-xs text-muted-foreground">
                                      {referenceLabel}
                                    </span>
                                  )}
                                </td>
                                <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                                  {current == null ? 'N/D' : money(current)}
                                </td>
                                <td
                                  className={`text-right ${deviationClass(comparisonUnavailable || base == null || current == null ? null : current - base, income, Boolean(income && referenceLabel && base === 0))}`}
                                >
                                  {comparisonUnavailable ? (
                                    <span className="block text-xs text-muted-foreground">
                                      {comparisonUnavailable}
                                    </span>
                                  ) : referenceLabel && base === 0 && current != null ? (
                                    change(current)
                                  ) : (
                                    <AnnualVariation
                                      year={year}
                                      label={chapterLabel}
                                      previous={base == null ? null : Math.round(base * 100)}
                                      current={current == null ? null : Math.round(current * 100)}
                                      previousLabel={
                                        referenceLabel
                                          ? `Previsione ${referenceLabel.toLowerCase()}`
                                          : beforeLabel
                                      }
                                      currentLabel={afterLabel}
                                      positiveIsGreen={income}
                                    />
                                  )}
                                </td>
                              </>
                            )}
                          </tr>
                          {breakdown &&
                            expandedChapters[code] &&
                            breakdown.items.map((item) =>
                              'heading' in item ? (
                                <tr
                                  key={item.heading}
                                  className="bg-muted/45 text-xs font-semibold"
                                >
                                  <td colSpan={columnCount} className="!ps-10">
                                    {item.heading}
                                  </td>
                                </tr>
                              ) : 'values' in item ? (
                                <tr
                                  key={item.key ?? item.name}
                                  className={`text-xs ${item.total ? 'bg-muted/60 font-semibold' : 'bg-muted/25'}`}
                                >
                                  <th scope="row" className="!ps-10 text-left font-normal">
                                    {item.description ?? item.name}
                                  </th>
                                  {accountingColumns?.map((column) => (
                                    <td
                                      key={column.key}
                                      className="whitespace-nowrap text-right tabular-nums"
                                    >
                                      {money(item.values[column.key] ?? null)}
                                    </td>
                                  ))}
                                </tr>
                              ) : (
                                <tr
                                  key={item.name}
                                  className={`text-xs ${'total' in item && item.total ? 'bg-muted/60 font-semibold' : 'bg-muted/25'}`}
                                >
                                  <th scope="row" className="!ps-10 text-left font-normal">
                                    {item.description ?? item.name}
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
                                        <ChapterProgress
                                          before={item.before}
                                          after={item.after}
                                          income={income}
                                        />
                                      </td>
                                      <td className="whitespace-nowrap text-right tabular-nums">
                                        {money(item.before)}
                                      </td>
                                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                                        {money(item.after)}
                                      </td>
                                      <td
                                        className={`text-right ${deviationClass(item.before == null || item.after == null ? null : item.after - item.before, income)}`}
                                      >
                                        <AnnualVariation
                                          year={year}
                                          label={item.name}
                                          previous={
                                            item.before == null
                                              ? null
                                              : Math.round(item.before * 100)
                                          }
                                          current={
                                            item.after == null ? null : Math.round(item.after * 100)
                                          }
                                          previousLabel={beforeLabel}
                                          currentLabel={afterLabel}
                                          positiveIsGreen={income}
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
            },
          )}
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
