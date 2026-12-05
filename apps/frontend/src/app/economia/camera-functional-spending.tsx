import { BudgetHistoryTable } from './budget-history-table';
import type { CameraFunctionalSpending } from './camera-data';

const euro = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const percent = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 2 });

export function CameraFunctionalSpendingTable({ data }: { data: CameraFunctionalSpending }) {
  const { fonte, righe, totali, scostamentiArrotondamento } = data;
  const hasRoundingDifference =
    scostamentiArrotondamento != null &&
    (scostamentiArrotondamento.stanziamenti !== 0 || scostamentiArrotondamento.impegni !== 0);

  return (
    <div id="camera-attivita" className="grid gap-2">
      <BudgetHistoryTable
        title="Spesa per attività"
        description="Come si distribuiscono gli impegni dei titoli I–III. Gli stanziamenti indicano quanto era previsto all’inizio dell’anno. Gli impegni indicano gli obblighi di spesa registrati."
        compact
      >
        <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="text-left">
              Attività
            </th>
            <th scope="col" className="text-right">
              Stanziamenti iniziali
            </th>
            <th scope="col" className="text-right">
              Impegni registrati
            </th>
            <th scope="col" className="text-right">
              Quota degli impegni
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {[...righe]
            .sort((a, b) => b.impegni - a.impegni)
            .map((riga) => {
              const share = totali.impegni > 0 ? riga.impegni / totali.impegni : null;
              return (
                <tr key={riga.attivita}>
                  <th scope="row" className="text-left font-medium">
                    {riga.attivita}
                  </th>
                  <td className="text-right tabular-nums">{euro.format(riga.stanziamenti)}</td>
                  <td className="text-right font-semibold tabular-nums">
                    {euro.format(riga.impegni)}
                  </td>
                  <td>
                    <span className="flex items-center justify-end gap-3 text-right tabular-nums">
                      {share != null && (
                        <span
                          className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"
                          aria-hidden="true"
                        >
                          <span
                            className="block h-full rounded-full bg-teal-600 dark:bg-teal-400"
                            style={{ width: `${share * 100}%` }}
                          />
                        </span>
                      )}
                      <span className="min-w-12">
                        {share == null ? 'N/D' : percent.format(share)}
                      </span>
                    </span>
                  </td>
                </tr>
              );
            })}
        </tbody>
        <tfoot className="border-t border-border bg-muted/40 font-semibold">
          <tr>
            <th scope="row" className="text-left">
              Totale nel consuntivo
            </th>
            <td className="text-right tabular-nums">{euro.format(totali.stanziamenti)}</td>
            <td className="text-right tabular-nums">{euro.format(totali.impegni)}</td>
            <td className="text-right tabular-nums">
              {totali.impegni > 0 ? percent.format(1) : 'N/D'}
            </td>
          </tr>
        </tfoot>
      </BudgetHistoryTable>
      <p className="text-xs text-muted-foreground">
        Importi in euro interi come riportati nel PDF.
        {hasRoundingDifference &&
          ' La somma delle attività può differire dal totale ufficiale per arrotondamento.'}{' '}
        <a
          className="underline underline-offset-4 hover:text-foreground"
          href={`${fonte.url}#page=${fonte.pagina}`}
          target="_blank"
          rel="noreferrer"
        >
          Riclassificazione funzionale nel consuntivo, p. {fonte.pagina}
        </a>
      </p>
    </div>
  );
}
