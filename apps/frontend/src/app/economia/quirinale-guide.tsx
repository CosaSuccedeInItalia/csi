import type { ReactNode } from 'react';

import { GuideDrawer } from './guide-drawer';
import type { QuirinaleSource } from './quirinale-contract';

export function quirinaleSourceHref(source: QuirinaleSource) {
  const href = new URL(source.url);
  if (source.page !== null) href.hash = `page=${source.page}`;
  return href.toString();
}

export function QuirinaleSourceLink({
  source,
  children,
}: {
  source: QuirinaleSource;
  children?: ReactNode;
}) {
  return (
    <a
      className="underline underline-offset-4"
      href={quirinaleSourceHref(source)}
      target="_blank"
      rel="noreferrer"
    >
      {children ?? source.label} <span aria-hidden="true">↗</span>
    </a>
  );
}

export function QuirinaleGuide({
  importedAt,
  sources,
  evidence,
  notes = [],
  limits = [],
}: {
  importedAt: string;
  sources: QuirinaleSource[];
  evidence?: string;
  notes?: string[];
  limits?: string[];
}) {
  return (
    <GuideDrawer
      collectedAt={importedAt}
      dateLabel="Importato il"
      title="Come leggere i dati"
      description="Definizioni, provenienza e limiti del bilancio del Quirinale."
      closeLabel="Chiudi guida e fonti del Quirinale"
    >
      <div className="grid gap-6">
        <section className="grid gap-2">
          <h2 className="font-semibold">Perimetro e disponibilità</h2>
          <p className="text-sm text-muted-foreground">
            Le previsioni di cassa usano i titoli I–II. Partite di giro, anticipazioni, fondo
            iniziale e quote per esercizi successivi sono nelle fonti e nei prospetti di dettaglio.
            Consuntivi interni, pagamenti e incassi effettivi risultano indisponibili.
          </p>
          <p className="text-sm text-muted-foreground">
            Lo storico confronta i preventivi di cassa iniziali. Competenza, residui e avanzo
            definitivo citato sono esposti nelle sezioni di dettaglio con la relativa fonte.
          </p>
          {evidence && <p className="text-sm text-muted-foreground">{evidence}</p>}
          {notes.length > 0 && (
            <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {limits.length > 0 && (
            <section className="grid gap-2">
              <h3 className="font-medium">Limiti specifici della raccolta</h3>
              <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                {limits.map((limit) => (
                  <li key={limit}>{limit}</li>
                ))}
              </ul>
            </section>
          )}
        </section>
        <section className="grid gap-2">
          <h2 className="font-semibold">Fonti</h2>
          {sources.length ? (
            <ul className="grid gap-3">
              {sources.map((source) => (
                <li
                  key={`${source.url}-${source.page ?? ''}`}
                  className="rounded-lg border border-border p-3"
                >
                  <QuirinaleSourceLink source={source} />
                  {source.page !== null && (
                    <p className="mt-1 text-xs text-muted-foreground">Pagina {source.page}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Fonti non disponibili.</p>
          )}
        </section>
      </div>
    </GuideDrawer>
  );
}
