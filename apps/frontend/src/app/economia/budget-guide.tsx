import { money } from './amounts';
import type { CameraSnapshot } from './camera-data';
import { GuideDrawer } from './guide-drawer';

export function BudgetGuide({ year, snapshot }: { year?: number; snapshot: CameraSnapshot }) {
  const { comparison, history: storico, collectedAt } = snapshot;
  const entry = storico.find(({ anno }) => anno === year);
  const catering = comparison.capitoli.find(({ codice }) => codice === '1055')?.['2025'];
  return (
    <GuideDrawer collectedAt={collectedAt}>
      <div className="grid gap-5 text-sm">
        <dl className="grid gap-3">
          <div>
            <dt className="font-semibold">Preventivo, impegni e pagamenti</dt>
            <dd className="mt-1 grid gap-2 text-muted-foreground">
              <p>
                <strong>Preventivo di cassa.</strong> Quanto si prevede di pagare nell’anno, anche
                per spese di anni precedenti.
              </p>
              <p>
                <strong>Impegno.</strong> Un obbligo di spesa già assunto, per esempio per un
                contratto. Una parte può restare da pagare a fine anno.
              </p>
              <p>
                <strong>Pagamento.</strong> Quanto è effettivamente uscito dalle casse durante
                l’anno. Il totale somma i pagamenti per gli impegni dell’anno e quelli per gli
                impegni degli anni precedenti.
              </p>
              {catering?.impegni_da_pagare != null && (
                <div className="rounded-md border border-border p-3">
                  <p className="font-semibold text-foreground">
                    Esempio · Servizi di ristorazione, 2025
                  </p>
                  <ol className="mt-2 grid list-decimal gap-1 pl-5">
                    <li>Impegni assunti nell’anno: {money(catering.impegni)}.</li>
                    <li>
                      Sottrai {money(catering.impegni_da_pagare)} ancora da pagare a fine anno.
                      Restano {money(catering.pagamenti_competenza)} pagati per gli impegni del
                      2025.
                    </li>
                    <li>
                      Aggiungi {money(catering.pagamenti_residui)} pagati per impegni di anni
                      precedenti. Il totale pagato è{' '}
                      <strong>{money(catering.pagamenti_totali)}</strong>.
                    </li>
                  </ol>
                  <a
                    className="mt-2 inline-block underline underline-offset-4"
                    href={comparison.fonti['2025'].url + '#page=' + catering.pagina_pdf_importi}
                  >
                    Consuntivo 2025, capitolo 1055 (PDF)
                  </a>
                </div>
              )}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Differenza dal preventivo</dt>
            <dd className="mt-1 text-muted-foreground">
              Si sottrae il previsto dal pagato. Per la percentuale, si divide il risultato per il
              previsto. Il verde indica una diminuzione e il rosso un aumento.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Variazione rispetto all’anno precedente</dt>
            <dd className="mt-1 text-muted-foreground">
              La percentuale usa come base il valore assoluto dell’anno precedente. Passando sopra
              un badge trovi gli importi confrontati e la differenza in euro.
            </dd>
          </div>
          {year && (
            <div>
              <dt className="font-semibold">Ripartizione delle spese</dt>
              <dd className="mt-1 text-muted-foreground">
                {entry?.consuntivo === null
                  ? `Il grafico mostra gli stanziamenti ${year} per le spese dell’anno. Nel dettaglio per capitolo sono confrontati con gli impegni del consuntivo precedente.`
                  : 'Il grafico mostra i pagamenti effettivi. Gli archi rappresentano le quote per categoria e le barre i singoli capitoli.'}{' '}
                Il totale copre funzionamento, investimenti e previdenza.
              </dd>
            </div>
          )}
          {year === 2025 && (
            <div>
              <dt className="font-semibold">Confronto 2024–2025</dt>
              <dd className="mt-1 grid gap-2 text-muted-foreground">
                <p>{comparison.come_leggere.impegni}</p>
                <p>{comparison.come_leggere.partite_di_giro}</p>
                <p>{comparison.come_leggere.copertura}</p>
                <p>Il trattino indica un dato assente o una variazione non calcolabile.</p>
              </dd>
            </div>
          )}
        </dl>
        <section className="grid gap-3 border-t border-border pt-4">
          <h2 className="text-base font-semibold">Fonti ufficiali</h2>
          <p className="text-muted-foreground">
            Gli importi provengono dai bilanci interni della Camera dei deputati pubblicati negli
            Atti parlamentari (Doc. VIII).
          </p>
          <a
            className="w-fit rounded-md border border-border bg-muted/50 px-3 py-2 font-semibold hover:bg-muted"
            href="https://trasparenza.camera.it/bilancio-della-camera"
          >
            Bilancio della Camera su Camera Trasparente <span aria-hidden="true">↗</span>
          </a>
          <details open className="rounded-md border border-border px-3 py-2.5">
            <summary className="cursor-pointer font-semibold">
              Consulta preventivi e consuntivi per anno (PDF)
            </summary>
            <ul className="mt-2 divide-y divide-border">
              {[...storico]
                .reverse()
                .map(({ anno, fontePreventivo, preventivo, fonteConsuntivo, consuntivo }) => (
                  <li key={anno} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2">
                    <strong>{anno}</strong>
                    <a
                      className="underline underline-offset-4"
                      href={`${fontePreventivo}#page=${preventivo.pagina}`}
                    >
                      Preventivo {anno}
                    </a>
                    {fonteConsuntivo && consuntivo ? (
                      <a
                        className="underline underline-offset-4"
                        href={`${fonteConsuntivo}#page=${consuntivo.pagina}`}
                      >
                        Consuntivo {anno}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">Consuntivo non disponibile</span>
                    )}
                  </li>
                ))}
              <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2">
                <strong>2015</strong>
                <a
                  className="underline underline-offset-4"
                  href="https://documenti.camera.it/_dati/leg17/lavori/documentiparlamentari/IndiceETesti/008/006/INTERO.pdf#page=45"
                >
                  Preventivo 2015
                </a>
                <a
                  className="underline underline-offset-4"
                  href="https://documenti.camera.it/_dati/leg17/lavori/documentiparlamentari/IndiceETesti/008/007/INTERO.pdf#page=45"
                >
                  Consuntivo 2015
                </a>
                <span className="text-muted-foreground">Base del confronto con il 2016</span>
              </li>
            </ul>
          </details>
        </section>
      </div>
    </GuideDrawer>
  );
}
