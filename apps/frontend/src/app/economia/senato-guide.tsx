import type { ReactNode } from 'react';

import { GuideDrawer } from './guide-drawer';
import type { SenatoDocument } from './senato-data';
import { getSenatoReviewNotes } from './senato-model';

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
  contentSha256,
  payload,
}: {
  importedAt: string;
  contentSha256: string;
  payload: SenatoDocument;
}) {
  const reviewNotes = getSenatoReviewNotes(payload);
  return (
    <GuideDrawer
      collectedAt={importedAt}
      dateLabel="Importato il"
      title="Come leggere il bilancio"
      description="Definizioni, provenienza e limiti dei dati del Senato."
      closeLabel="Chiudi guida e fonti del Senato"
    >
      <div className="grid gap-6">
        {(payload.stato || reviewNotes.length > 0) && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Stato e limiti della raccolta</h2>
            {payload.stato && (
              <p className="text-sm">Stato della raccolta: {payload.stato.replaceAll('_', ' ')}</p>
            )}
            {reviewNotes.length > 0 && (
              <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                {reviewNotes.map((note, index) => (
                  <li key={`${index}-${note}`}>{note}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        {(payload.serie_personale || payload.serie_senatori) && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Persone e Amministrazione</h2>
            {payload.serie_personale && (
              <div className="grid gap-1 text-sm text-muted-foreground">
                <p>
                  {payload.serie_personale.nota ??
                    'La serie riporta i conteggi pubblicati per anno, distinti dal costo del personale.'}
                </p>
                {payload.serie_personale.riuso && <p>Riuso: {payload.serie_personale.riuso}</p>}
                {payload.serie_personale.consultato_il && (
                  <p>Consultato il {payload.serie_personale.consultato_il}.</p>
                )}
              </div>
            )}
            {payload.serie_senatori && (
              <div className="grid gap-1 text-sm text-muted-foreground">
                {payload.serie_senatori.metodo && <p>{payload.serie_senatori.metodo}</p>}
                {payload.serie_senatori.consultato_il && (
                  <p>Consultato il {payload.serie_senatori.consultato_il}.</p>
                )}
                {payload.serie_senatori.limitazioni && (
                  <ul className="list-disc space-y-1 ps-5">
                    {payload.serie_senatori.limitazioni.map((note, index) => (
                      <li key={`${index}-${note}`}>{note}</li>
                    ))}
                  </ul>
                )}
                {payload.serie_senatori.query?.length ? (
                  <ul className="list-disc space-y-1 ps-5">
                    {payload.serie_senatori.query.map((query, index) => (
                      <li key={`${index}-${query}`} className="break-all font-mono text-xs">
                        {query}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
          </section>
        )}
        <section className="grid gap-2">
          <h2 className="font-semibold">Documenti e fonti</h2>
          <DocumentSources payload={payload} />
          <p className="text-xs text-muted-foreground">
            Impronta SHA-256 del contenuto: <span className="font-mono">{contentSha256}</span>
          </p>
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
      </div>
    </GuideDrawer>
  );
}
