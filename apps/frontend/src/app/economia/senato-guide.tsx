import type { ReactNode } from 'react';

import { GuideDrawer } from './guide-drawer';
import type { SenatoDocument } from './senato-data';
import { formatEuroAmount, getSenatoReviewNotes } from './senato-model';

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
          {source.licenza && (
            <p className="mt-1 text-xs text-muted-foreground">
              Licenza indicata · {source.licenza}
            </p>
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
  forecast2025 = false,
}: {
  importedAt: string;
  contentSha256: string;
  payload: SenatoDocument;
  forecast2025?: boolean;
}) {
  const accountingNote = (note: string) => !/\b(?:licenza|riuso)\b/i.test(note);
  const reviewNotes = getSenatoReviewNotes(payload).filter(accountingNote);
  const forecast = forecast2025 ? payload.dettaglio_preventivo_2025 : undefined;
  const openingCash = forecast?.articoli?.find(({ codice }) => codice === 'E.00.01.01');
  const forecastNotes = forecast?.limiti?.filter(accountingNote) ?? [];
  return (
    <GuideDrawer
      collectedAt={importedAt}
      dateLabel="Importato il"
      title="Come leggere i dati"
      description="Definizioni, provenienza e limiti dei dati del Senato."
      closeLabel="Chiudi guida e fonti del Senato"
    >
      <div className="grid gap-6">
        <p className="text-sm text-muted-foreground">
          Nei bilanci del Senato i «risparmi da riversare allo Stato» sono importi indicati nei
          documenti ufficiali. Il consuntivo può comprendere accantonamenti. Quando il dato è
          disponibile, la pagina espone a parte i pagamenti effettivi.
        </p>
        <p className="text-sm text-muted-foreground">
          Il risultato con fondo tiene conto anche della cassa disponibile all’apertura dell’anno.
          Il Consiglio di Presidenza può destinare l’avanzo approvato a più esercizi, secondo il
          regolamento di contabilità.
        </p>
        <p className="text-sm">
          <ExternalLink href="https://www.senato.it/istituzione/regolamento-di-amministrazione-e-contabilita-del-senato-della-repubblica/titolo-i">
            Regolamento di amministrazione e contabilità, articoli 9 e 29
          </ExternalLink>
        </p>
        <p className="text-sm">
          <ExternalLink href="https://www.senato.it/leggi-e-documenti/attivita-non-legislative/documenti-non-legislativi?flagNumerato=1&tipoDoc=2633&sottoTipoDoc=0">
            Catalogo ufficiale dei bilanci interni del Senato
          </ExternalLink>
        </p>
        {forecast && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Preventivo 2025</h2>
            <p className="text-sm text-muted-foreground">
              Il confronto mostra lo stanziamento iniziale 2025 e il consuntivo 2024. Il consuntivo
              include gli eventuali accantonamenti dichiarati nel rendiconto.
            </p>
            <p className="text-sm text-muted-foreground">
              Nel confronto gli emolumenti escludono la voce «Risparmi» in entrambi gli anni. Dal
              2025 la previdenza comprende anche le tre sottovoci che nel rendiconto 2024 erano nel
              capitolo 1.20.
            </p>
            {forecast.fonte_url && (
              <ExternalLink href={forecast.fonte_url}>Preventivo 2025 (PDF)</ExternalLink>
            )}
            <details className="rounded-md border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Verifiche e limiti del preventivo 2025
              </summary>
              <div className="mt-2 grid gap-2 text-sm text-muted-foreground">
                {forecast.documento && <p>{forecast.documento}</p>}
                {openingCash && (
                  <p>
                    Fondo iniziale di cassa ·{' '}
                    {formatEuroAmount(openingCash.previsione_iniziale_euro)}
                  </p>
                )}
                {forecastNotes.length ? (
                  <ul className="list-disc space-y-1 ps-5">
                    {forecastNotes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                ) : null}
                {forecast.quadrature?.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <caption className="text-left font-medium">Quadrature dei capitoli</caption>
                      <thead>
                        <tr>
                          <th scope="col" className="text-left">
                            Direzione
                          </th>
                          <th scope="col" className="text-left">
                            Capitolo
                          </th>
                          <th scope="col" className="text-right">
                            Somma articoli
                          </th>
                          <th scope="col" className="text-right">
                            Totale documento
                          </th>
                          <th scope="col" className="text-left">
                            Esito
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {forecast.quadrature.map((row, index) => (
                          <tr key={`${row.direzione}-${row.capitolo}-${index}`}>
                            <th scope="row" className="text-left font-normal">
                              {row.direzione ?? '—'}
                            </th>
                            <td>{row.capitolo ?? '—'}</td>
                            <td className="whitespace-nowrap text-right">
                              {formatEuroAmount(row.somma_euro)}
                            </td>
                            <td className="whitespace-nowrap text-right">
                              {formatEuroAmount(row.totale_documento_euro)}
                            </td>
                            <td>{row.esito ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            </details>
          </section>
        )}
        {reviewNotes.length > 0 && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Limiti dei dati</h2>
            <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
              {reviewNotes.map((note, index) => (
                <li key={`${index}-${note}`}>{note}</li>
              ))}
            </ul>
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
        <section className="grid gap-2">
          <h2 className="font-semibold">Condizioni di riuso</h2>
          <p className="text-sm text-muted-foreground">
            I collegamenti aprono i PDF pubblicati dal Senato. La verifica delle condizioni di riuso
            dei singoli documenti è ancora aperta.
          </p>
          <ExternalLink href="https://www.senato.it/leg18/3567?testo_generico=809">
            Avviso legale del Senato
          </ExternalLink>
          {payload.condizioni_riuso?.linked_data?.url && (
            <ExternalLink href={payload.condizioni_riuso.linked_data.url}>
              Licenza dei dati collegati
            </ExternalLink>
          )}
        </section>
      </div>
    </GuideDrawer>
  );
}
