import type { ComponentProps, ReactNode } from 'react';

import { ChapterGrid } from './chapter-grid';

export function StandardBudgetChapters({
  direction,
  groups,
  year,
  groupPrefix,
  note,
}: Pick<ComponentProps<typeof ChapterGrid>, 'groups' | 'year'> & {
  direction: 'spese' | 'entrate';
  groupPrefix: string;
  note?: ReactNode;
}) {
  const income = direction === 'entrate';
  const title = income ? 'Capitoli di entrata' : 'Capitoli di spesa';
  const measure = income ? 'Incassi effettivi' : 'Pagamenti effettivi';
  const id = `${groupPrefix}-heading`;
  return (
    <section className="grid scroll-mt-24 gap-4" aria-labelledby={id}>
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">
          Previsione iniziale e {income ? 'incassi' : 'pagamenti'} dello stesso anno. Apri un
          capitolo per leggere le voci e le fonti disponibili.
        </p>
        {note}
      </div>
      {groups.length > 0 ? (
        <ChapterGrid
          year={year}
          groups={groups}
          groupPrefix={groupPrefix}
          caption={`${title} · ${year}`}
          beforeLabel="Previsione iniziale di cassa"
          afterLabel={measure}
          requireCompleteGroup
          showComparableSubtotal
        />
      ) : (
        <p className="camera-budget-panel text-sm text-muted-foreground">
          Dettaglio per capitolo non disponibile.
        </p>
      )}
    </section>
  );
}
