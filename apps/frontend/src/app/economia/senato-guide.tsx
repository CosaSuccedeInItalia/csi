'use client';

import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

import type { SenatoDocument } from './senato-data';
import { formatDate } from './senato-model';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}

function DocumentSources({ payload }: { payload: SenatoDocument }) {
  if (!payload.fonti?.length) {
    return <p className="text-sm text-muted-foreground">Fonti documentali non disponibili.</p>;
  }

  return (
    <ul className="grid gap-3">
      {payload.fonti.map((source) => (
        <li key={source.id ?? source.url} className="rounded-lg border border-border p-3">
          <p className="font-medium">{source.documento ?? 'Documento ufficiale del Senato'}</p>
          {source.pagine_estratte && (
            <p className="text-xs text-muted-foreground">
              Pagine consultate: {source.pagine_estratte}
            </p>
          )}
          <p className="mt-1 text-sm">
            <ExternalLink href={source.url}>Apri il documento ufficiale</ExternalLink>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {source.licenza
              ? `Licenza indicata: ${source.licenza}`
              : 'La licenza specifica del documento non è indicata nella raccolta.'}
          </p>
          {source.note_riuso && (
            <p className="mt-1 text-xs text-muted-foreground">{source.note_riuso}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SenatoGuide({
  importedAt,
  payload,
}: {
  importedAt: string;
  payload: SenatoDocument;
}) {
  return (
    <Dialog.Root>
      <div className="flex max-w-36 flex-col items-end gap-1.5 text-right sm:max-w-none">
        <Dialog.Trigger className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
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
        <p className="text-xs text-muted-foreground">
          Importato il <time dateTime={importedAt}>{formatDate(importedAt)}</time>
        </p>
      </div>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed inset-y-0 end-0 z-[101] flex w-full max-w-lg flex-col border-s border-border bg-background text-foreground shadow-xl transition-transform duration-200 data-ending-style:translate-x-full data-starting-style:translate-x-full motion-reduce:transition-none">
          <header className="flex items-start justify-between gap-4 border-b border-border p-4 sm:p-5">
            <div>
              <Dialog.Title className="text-lg font-semibold">
                Come leggere il bilancio
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Definizioni, provenienza e limiti dei dati del Senato.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Chiudi guida e fonti del Senato"
              className="grid size-8 shrink-0 place-items-center rounded-md text-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span aria-hidden="true">×</span>
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <section className="grid gap-2">
              <h2 className="font-semibold">Documenti e fonti</h2>
              <DocumentSources payload={payload} />
            </section>
            {payload.definizioni && (
              <section className="grid gap-2">
                <h2 className="font-semibold">Definizioni contabili</h2>
                {payload.definizioni.criterio && (
                  <p className="text-sm">Criterio: {payload.definizioni.criterio}</p>
                )}
                {payload.definizioni.pagamenti && (
                  <p className="text-sm">Pagamenti: {payload.definizioni.pagamenti}</p>
                )}
                {payload.definizioni.nota && (
                  <p className="text-sm text-muted-foreground">{payload.definizioni.nota}</p>
                )}
                {payload.definizioni.fonte_regolamento && (
                  <ExternalLink href={payload.definizioni.fonte_regolamento}>
                    Regolamento di amministrazione e contabilità
                  </ExternalLink>
                )}
              </section>
            )}
            {payload.condizioni_riuso && (
              <section className="grid gap-2">
                <h2 className="font-semibold">Condizioni di riuso</h2>
                {payload.condizioni_riuso.nota && (
                  <p className="text-sm text-muted-foreground">{payload.condizioni_riuso.nota}</p>
                )}
                {payload.condizioni_riuso.pdf_preventivo?.stato && (
                  <p className="text-sm">
                    Preventivo: {payload.condizioni_riuso.pdf_preventivo.stato.replaceAll('_', ' ')}
                  </p>
                )}
                {payload.condizioni_riuso.pdf_rendiconto?.stato && (
                  <p className="text-sm">
                    Rendiconto: {payload.condizioni_riuso.pdf_rendiconto.stato.replaceAll('_', ' ')}
                  </p>
                )}
                {payload.condizioni_riuso.pagina_istituzionale?.url && (
                  <ExternalLink href={payload.condizioni_riuso.pagina_istituzionale.url}>
                    Pagina istituzionale su spese e trasparenza
                  </ExternalLink>
                )}
                {payload.condizioni_riuso.linked_data?.url && (
                  <ExternalLink href={payload.condizioni_riuso.linked_data.url}>
                    Licenza dei dati collegati
                  </ExternalLink>
                )}
              </section>
            )}
            {(payload.limiti_fonte?.length ?? 0) > 0 && (
              <section className="grid gap-2">
                <h2 className="font-semibold">Limiti documentati</h2>
                <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                  {payload.limiti_fonte?.map((note, index) => (
                    <li key={`${index}-${note}`}>{note}</li>
                  ))}
                </ul>
              </section>
            )}
            <p className="text-xs text-muted-foreground">
              Ultima importazione: <time dateTime={importedAt}>{formatDate(importedAt)}</time>.
            </p>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
