import { CameraStaff } from './camera-staff';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';

import { Difference, money } from './amounts';
import { AnnualVariation, BudgetGapVariation } from './annual-variation';
import { BudgetGuide } from './budget-guide';
import { BudgetHistoryTable } from './budget-history-table';
import { loadCameraSnapshot } from './camera-data';

export const metadata: Metadata = {
  title: 'Bilancio della Camera dei deputati',
  description: 'Dieci anni di previsioni e pagamenti della Camera dei deputati.',
};

// 2015 is the comparison base for the first visible year. The old layout
// grouped operating, investment and pension spending under titles I and II.
const base2015 = { cassa: 112599172154, pagato: 96469586012 };

export const dynamic = 'force-dynamic';

export default async function EconomiaPage() {
  const snapshot = await loadCameraSnapshot();
  const storico = snapshot.history;
  return (
    <div className="camera-budget">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="camera-budget-heading">
          <h1>Come spende la Camera dei deputati</h1>
          <p>Dieci anni di spesa effettiva e il bilancio di previsione dell’anno in corso.</p>
        </div>
        <BudgetGuide snapshot={snapshot} />
      </header>

      {storico.at(-1) && <CameraStaff entry={storico[storico.length - 1]} overview />}

      <BudgetHistoryTable
        title="Spesa anno per anno"
        description="Funzionamento, investimenti e previdenza, al netto delle partite di giro. La differenza confronta il pagato con la previsione iniziale di cassa, che comprende anche spese di anni precedenti. Il divario confronta la distanza dal preventivo fra due anni, sia sopra sia sotto."
      >
        <thead className="border-b border-border bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" rowSpan={2} className="text-left">
              Anno
            </th>
            {['Preventivato in cassa', 'Effettivamente pagato', 'Differenza dal preventivo'].map(
              (label) => (
                <th key={label} colSpan={2} className="border-s border-border text-center">
                  {label}
                </th>
              ),
            )}
          </tr>
          <tr className="border-t border-border text-xs">
            {['Preventivo', 'Pagamenti', 'Differenza dal preventivo'].map((label, index) => (
              <Fragment key={label}>
                <th scope="col" className="border-s border-border text-right">
                  <span className="sr-only">{label} · </span>Importo
                </th>
                <th scope="col" className="text-right">
                  <span className="sr-only">{label} · </span>
                  {index === 2 ? 'Divario vs anno prec.' : '% su anno prec.'}
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {[...storico].reverse().map((entry) => {
            const prior = storico.find(({ anno }) => anno === entry.anno - 1);
            const previousForecast = prior?.preventivo.cassa ?? base2015.cassa;
            const previousPaid = prior ? (prior.consuntivo?.pagato ?? null) : base2015.pagato;
            const forecast = entry.preventivo.cassa;
            const paid = entry.consuntivo?.pagato ?? null;
            const actualDifference = paid == null ? null : paid - forecast;
            const previousDifference =
              previousPaid == null ? null : previousPaid - previousForecast;
            return (
              <tr key={entry.anno} className="hover:bg-muted/40">
                <th scope="row" className="text-left">
                  <Link
                    href={`/economia/${entry.anno}`}
                    className="inline-flex items-center gap-2 font-semibold underline decoration-border underline-offset-4 hover:decoration-current"
                    aria-label={`Apri il bilancio ${entry.anno}`}
                  >
                    {entry.anno} <span aria-hidden="true">↗</span>
                  </Link>
                </th>
                <td className="text-right font-medium tabular-nums">{money(forecast / 100)}</td>
                <td className="text-right">
                  <AnnualVariation
                    year={entry.anno}
                    label="Preventivo"
                    current={forecast}
                    previous={previousForecast}
                  />
                </td>
                <td className="text-right font-semibold tabular-nums">
                  {paid == null ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      Consuntivo non disponibile
                    </span>
                  ) : (
                    money(paid / 100)
                  )}
                </td>
                <td className="text-right">
                  <AnnualVariation
                    year={entry.anno}
                    label="Pagamenti"
                    current={paid}
                    previous={previousPaid}
                  />
                </td>
                <td className="text-right">
                  {paid == null ? (
                    'N/D'
                  ) : (
                    <Difference budget before={forecast / 100} after={paid / 100} />
                  )}
                </td>
                <td className="text-right">
                  <BudgetGapVariation
                    year={entry.anno}
                    current={actualDifference}
                    previous={previousDifference}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </BudgetHistoryTable>
    </div>
  );
}
