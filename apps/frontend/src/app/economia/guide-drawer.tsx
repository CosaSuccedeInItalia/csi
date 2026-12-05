'use client';

import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

const dateFormat = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function CollectionDate({ collectedAt, label }: { collectedAt: string; label: string }) {
  const display = dateFormat.format(new Date(collectedAt)).replace(', ', ' ');
  return (
    <p className="text-xs text-muted-foreground">
      {label} <time dateTime={collectedAt}>{display}</time>
    </p>
  );
}

function BudgetComparisonGuide() {
  return (
    <section className="mb-5 grid gap-2 border-b border-border pb-5 text-sm">
      <h2 className="text-base font-semibold">Scostamenti e risparmi</h2>
      <p className="text-muted-foreground">
        Nella card «Entrate e spese», il saldo è la differenza tra incassi e pagamenti dello stesso
        anno. Il preventivo indica gli importi previsti e il consuntivo quelli effettivi. La
        liquidità iniziale e le somme accantonate sono esposte a parte.
      </p>
      <p className="text-muted-foreground">
        Lo scostamento misura la differenza dal riferimento indicato nella tabella. Un −10%
        significa che il valore è del 10% più basso. Passa con il mouse sul badge o raggiungilo con
        la tastiera per vedere la differenza in euro.
      </p>
      <ul className="grid list-disc gap-2 ps-5 text-muted-foreground">
        <li>
          <strong>Spese sotto il preventivo.</strong> Se la tabella mostra il pagato, una parte
          della differenza può dipendere da somme ancora da pagare. Si può parlare di risparmio
          quando le fonti documentano una spesa effettivamente evitata o ridotta.
        </li>
        <li>
          <strong>Confronto con l’anno precedente.</strong> Un valore negativo indica una riduzione
          della voce rispetto all’anno prima. Se la cifra è un preventivo, la riduzione è prevista.
          L’importo effettivo si legge nel consuntivo. Nella panoramica, il divario misura quanto il
          dato si allontana dal preventivo, in entrambe le direzioni. Il badge grigio indica se
          quella distanza è aumentata o diminuita rispetto all’anno prima.
        </li>
        <li>
          <strong>Entrate.</strong> Un valore negativo indica entrate sotto il riferimento. Per le
          entrate, sopra il riferimento è verde e sotto è rosso. Per le spese vale il contrario.
        </li>
        <li>
          <strong>Zero, dati mancanti e percentuali.</strong> 0 indica un valore pubblicato pari a
          zero. N/D indica un dato assente. «n.c.» indica una percentuale non calcolabile quando il
          valore di riferimento è zero. I confronti sospesi riportano il motivo quando è noto.
        </li>
      </ul>
      <p className="text-muted-foreground">
        <strong>Partite di giro.</strong> Flussi di transito e altri movimenti contabili, come le
        ritenute da riversare. Il riepilogo delle spese proprie le espone separatamente.
      </p>
    </section>
  );
}

export function GuideDrawer({
  children,
  collectedAt,
  dateLabel = 'Dati raccolti il',
  title = 'Come leggere i dati',
  description = 'Bilancio interno della Camera dei deputati',
  closeLabel = 'Chiudi guida e fonti',
}: {
  children: ReactNode;
  collectedAt: string;
  dateLabel?: string;
  title?: string;
  description?: string;
  closeLabel?: string;
}) {
  return (
    <Dialog.Root>
      <div className="flex max-w-32 flex-col items-end gap-1.5 text-right sm:max-w-none">
        <Dialog.Trigger className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-card px-2 py-2 text-xs sm:gap-2 sm:px-3 sm:text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5m0-8h.01" />
          </svg>
          Guida e fonti
        </Dialog.Trigger>
        <CollectionDate collectedAt={collectedAt} label={dateLabel} />
      </div>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed inset-y-0 end-0 z-[101] flex w-full max-w-lg flex-col border-s border-border bg-background text-foreground shadow-xl transition-transform duration-200 data-ending-style:translate-x-full data-starting-style:translate-x-full motion-reduce:transition-none">
          <header className="flex items-start justify-between gap-4 border-b border-border p-4 sm:p-5">
            <div>
              <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={closeLabel}
              className="grid size-8 shrink-0 place-items-center rounded-md text-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span aria-hidden="true">×</span>
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <div className="mb-4">
              <CollectionDate collectedAt={collectedAt} label={dateLabel} />
            </div>
            <BudgetComparisonGuide />
            {children}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
