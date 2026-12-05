'use client';

import { useMemo, useState } from 'react';

import { BudgetHistoryTable } from './budget-history-table';
import { money } from './amounts';
import { QuirinaleSourceLink } from './quirinale-guide';
import type { QuirinaleChapter, QuirinaleOutsideChapterItem } from './quirinale-contract';

const pageSize = 12;

export function QuirinaleChapterExplorer({
  chapters,
  outsideChapterItems = [],
}: {
  chapters: QuirinaleChapter[];
  outsideChapterItems?: QuirinaleOutsideChapterItem[];
}) {
  const [direction, setDirection] = useState<'spese' | 'entrate'>('spese');
  const [page, setPage] = useState(0);
  const items = useMemo(
    () => chapters.filter((chapter) => chapter.direction === direction),
    [chapters, direction],
  );
  const outside = outsideChapterItems.filter((item) => item.direction === direction);
  const maxPage = Math.max(0, Math.ceil(items.length / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  const visible = items.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const representedCents =
    items.reduce((total, item) => total + item.plannedAccrualCents, 0) +
    outside.reduce((total, item) => total + item.amountCents, 0);
  const heading = direction === 'spese' ? 'Capitoli di spesa' : 'Capitoli di entrata';

  function chooseDirection(value: 'spese' | 'entrate') {
    setDirection(value);
    setPage(0);
  }

  return (
    <section className="grid gap-3" aria-label="Dettaglio per capitolo">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Direzione del bilancio">
        {(['spese', 'entrate'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => chooseDirection(value)}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted"
          >
            {value === 'spese' ? 'Spese' : 'Entrate'}
          </button>
        ))}
      </div>
      <BudgetHistoryTable
        title={heading}
        description={`Previsioni di competenza; ${items.length} capitoli con importi pubblicati. Cassa e residui sono riportati solo quando disponibili.`}
      >
        <thead className="border-b border-border bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" className="text-left">
              Capitolo
            </th>
            <th scope="col" className="text-right">
              Competenza
            </th>
            <th scope="col" className="text-right">
              Cassa
            </th>
            <th scope="col" className="text-right">
              Residui
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {visible.map((chapter) => (
            <tr
              key={`${chapter.direction}-${chapter.code}`}
              className="align-top hover:bg-muted/40"
            >
              <th scope="row" className="min-w-64 text-left font-normal">
                <details>
                  <summary className="cursor-pointer font-semibold">
                    {chapter.shortTitle}{' '}
                    <span className="font-normal text-muted-foreground">· {chapter.code}</span>
                    {chapter.titleNumber === null || chapter.categoryNumber === null ? (
                      <span className="ms-2 rounded border border-border px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
                        Altri capitoli
                      </span>
                    ) : null}
                  </summary>
                  <div className="mt-2 grid gap-2 text-sm font-normal">
                    <p>{chapter.title}</p>
                    {chapter.description && (
                      <p className="text-muted-foreground">{chapter.description}</p>
                    )}
                    <p>
                      <QuirinaleSourceLink source={chapter.source}>
                        Fonte del capitolo
                      </QuirinaleSourceLink>
                    </p>
                    {chapter.subitems.length > 0 && (
                      <ul className="grid gap-2 border-s border-border ps-3">
                        {chapter.subitems.map((subitem, index) => (
                          <li key={`${subitem.title}-${index}`}>
                            <p className="font-medium">
                              {subitem.title.trim() || 'Sottovoce senza denominazione nella fonte'}
                            </p>
                            {subitem.evidence && (
                              <p className="text-xs text-muted-foreground">
                                <span className="font-medium">Evidenza della sottovoce:</span>{' '}
                                {subitem.evidence}
                                {/(?:MEF|trasferiment)/i.test(subitem.evidence) && (
                                  <>
                                    {' '}
                                    Questa evidenza non rappresenta pagamenti interni per capitolo.
                                  </>
                                )}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                              Competenza{' '}
                              {money(
                                subitem.plannedAccrualCents === null
                                  ? null
                                  : subitem.plannedAccrualCents / 100,
                              )}{' '}
                              · Cassa{' '}
                              {money(
                                subitem.plannedCashCents === null
                                  ? null
                                  : subitem.plannedCashCents / 100,
                              )}{' '}
                              · Residui{' '}
                              {money(
                                subitem.plannedResidualCents === null
                                  ? null
                                  : subitem.plannedResidualCents / 100,
                              )}
                            </p>
                            <QuirinaleSourceLink source={subitem.source}>
                              Fonte della sottovoce
                            </QuirinaleSourceLink>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Consuntivo e pagato: non disponibili.
                    </p>
                  </div>
                </details>
              </th>
              <td className="min-w-48 text-right font-medium tabular-nums">
                <span className="whitespace-nowrap">
                  {money(chapter.plannedAccrualCents / 100)}
                </span>
                <span
                  className="mt-1 block h-1 overflow-hidden rounded bg-muted"
                  aria-hidden="true"
                >
                  <span
                    className="block h-full bg-emerald-500"
                    style={{
                      width: `${representedCents > 0 ? Math.max(0, Math.min(100, (chapter.plannedAccrualCents / representedCents) * 100)) : 0}%`,
                    }}
                  />
                </span>
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {money(chapter.plannedCashCents === null ? null : chapter.plannedCashCents / 100)}
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {money(
                  chapter.plannedResidualCents === null ? null : chapter.plannedResidualCents / 100,
                )}
              </td>
            </tr>
          ))}
          {outside.map((item, index) => (
            <tr key={`outside-${index}`} className="hover:bg-muted/40">
              <th scope="row" className="text-left font-medium">
                {item.title}
                <span className="ms-2 text-xs text-muted-foreground">Fuori capitolo</span>
              </th>
              <td className="text-right font-medium tabular-nums">
                {money(item.amountCents / 100)}
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {money(item.plannedCashCents == null ? null : item.plannedCashCents / 100)}
              </td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {money(item.plannedResidualCents == null ? null : item.plannedResidualCents / 100)}
              </td>
            </tr>
          ))}
          {visible.length === 0 && outside.length === 0 && (
            <tr>
              <td colSpan={4} className="py-6 text-center text-muted-foreground">
                Capitoli non disponibili per questa direzione.
              </td>
            </tr>
          )}
        </tbody>
      </BudgetHistoryTable>
      <p className="text-sm text-muted-foreground">
        Totale delle righe documentate e rappresentate qui: {money(representedCents / 100)}. Le
        barre usano questo stesso perimetro. Il totale ufficiale di competenza è riportato
        separatamente nelle metriche annuali; non attribuiamo eventuali differenze a capitoli non
        documentati.
      </p>
      {maxPage > 0 && (
        <nav
          className="flex flex-wrap items-center justify-between gap-3"
          aria-label={`Pagine ${heading.toLowerCase()}`}
        >
          <p className="text-sm text-muted-foreground">
            {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, items.length)} di{' '}
            {items.length} capitoli
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              Precedente
            </button>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
              disabled={currentPage >= maxPage}
              onClick={() => setPage(currentPage + 1)}
            >
              Successiva
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
