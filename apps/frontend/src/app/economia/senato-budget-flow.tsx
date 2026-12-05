import { money } from './amounts';
import { BudgetFlowCard } from './budget-flow-card';
import type { SenatoAnnualSeriesRecord, SenatoDocument } from './senato-data';
import {
  getSenatoActualIncome,
  getSenatoOrdinaryEndowment,
  getSenatoYearTotals,
  parseEuroAmount,
  senatoImportedActual,
  sourcePageUrl,
} from './senato-model';
import { getSenatoPaymentSplit } from './senato-payments';

const euroCents = (value: string | null | undefined) => {
  const amount = parseEuroAmount(value);
  return amount == null ? null : Math.round(amount * 100);
};

export function SenatoBudgetFlow({
  document,
  historical,
  archivedForecast = false,
}: {
  document: SenatoDocument;
  historical?: SenatoAnnualSeriesRecord;
  archivedForecast?: boolean;
}) {
  const isForecast = archivedForecast || document.tipo_documento === 'preventivo';
  const year = historical?.esercizio ?? document.esercizio;
  const documentUrl = document.fonti?.find(
    ({ id }) => id === (isForecast ? 'preventivo' : 'rendiconto'),
  )?.url;
  const actualIncome = isForecast ? null : getSenatoActualIncome(document, year);
  const endowment = isForecast ? null : getSenatoOrdinaryEndowment(document, year);
  const reportedIncome =
    document.quadrature_generali?.preventivo_iniziale_entrate_effettive_centesimi;
  const totals = getSenatoYearTotals(document);
  let income =
    actualIncome?.amount ??
    (isForecast && typeof reportedIncome === 'number' && Number.isSafeInteger(reportedIncome)
      ? reportedIncome
      : null);
  let spending = isForecast ? totals.initial : totals.actual;
  let incomeSource = actualIncome?.source ?? sourcePageUrl(documentUrl, undefined);
  let spendingSource = sourcePageUrl(
    documentUrl,
    !isForecast && document.esercizio === 2024 ? 17 : undefined,
  );
  let note = actualIncome?.note;
  let forecastResourcesIncludeCash = false;

  if (historical) {
    spending = euroCents(historical.consuntivo_spese_titoli_I_II_lordo_risparmi_euro);
    spendingSource = sourcePageUrl(historical.fonte_url, historical.pagina_pdf);
  } else if (archivedForecast) {
    const forecast = document.dettaglio_preventivo_2025;
    const withOpeningCash = euroCents(forecast?.controlli?.entrate_comprese_fondo_euro);
    const openingCash = euroCents(
      forecast?.articoli?.find(({ codice }) => codice === 'E.00.01.01')?.previsione_iniziale_euro,
    );
    forecastResourcesIncludeCash = withOpeningCash != null && openingCash != null;
    income = forecastResourcesIncludeCash ? withOpeningCash : null;
    spending = euroCents(forecast?.controlli?.spese_lorde_euro);
    incomeSource = sourcePageUrl(forecast?.fonte_url, 12);
    spendingSource = sourcePageUrl(forecast?.fonte_url, 18);
    if (openingCash != null) {
      note = `Le risorse previste comprendono ${money(openingCash / 100)} di fondo iniziale di cassa.`;
    }
  } else if (isForecast) {
    const resources = document.quadrature_generali?.entrate_con_fondo_centesimi;
    if (typeof resources === 'number' && Number.isSafeInteger(resources)) {
      income = resources;
      forecastResourcesIncludeCash = true;
    }
  }

  const split = isForecast
    ? undefined
    : getSenatoPaymentSplit(year, historical ?? senatoImportedActual(document));

  return (
    <BudgetFlowCard
      description={`${isForecast ? 'Preventivo' : 'Consuntivo'} · titoli I–II, partite di giro escluse, fondo iniziale ${forecastResourcesIncludeCash ? 'incluso' : 'escluso'}`}
      balanceLabel={
        forecastResourcesIncludeCash ? 'Saldo previsto incluso il fondo' : 'Saldo prima del fondo'
      }
      income={{
        label: forecastResourcesIncludeCash
          ? 'Entrate previste e fondo iniziale'
          : isForecast
            ? 'Entrate previste'
            : 'Entrate a rendiconto',
        cents: income,
        source: incomeSource,
      }}
      spending={{
        label: isForecast ? 'Spese lorde previste' : 'Spese lorde a rendiconto',
        cents: spending,
        source: spendingSource,
      }}
      note={
        isForecast ? (
          <>
            {note && <p>{note}</p>}
            <p>
              <a className="underline underline-offset-4" href="#quadro-preventivo">
                Vai al quadro del preventivo
              </a>
            </p>
          </>
        ) : (
          <>
            <p>
              Dotazione ordinaria dello Stato ·{' '}
              <strong className="text-foreground">
                {endowment?.amount == null ? 'Dato non disponibile' : money(endowment.amount / 100)}
              </strong>
              {endowment?.amount != null && ' · quota già inclusa nelle entrate a rendiconto'}
              {endowment?.source && (
                <>
                  {' · '}
                  <a
                    className="underline underline-offset-4"
                    href={endowment.source}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Fonte PDF · Dotazione ordinaria dello Stato"
                  >
                    Fonte PDF
                  </a>
                </>
              )}
            </p>
            <p>
              Il saldo prima del fondo sottrae le spese lorde a rendiconto dalle entrate dei titoli
              I–II. La chiusura dell’esercizio riporta il risultato che comprende anche il fondo
              iniziale.
            </p>
            {split?.reserved != null && (
              <p>
                <strong className="text-foreground">{money(split.reserved / 100)}</strong> di
                accantonamenti già inclusi nelle spese mostrate
                {split.reservedComputed ? ', ricostruiti dai documenti ufficiali' : ''}.
              </p>
            )}
            {note && <p>{note}</p>}
            <p>
              <a className="underline underline-offset-4" href="#chiusura-anno">
                Vai alla chiusura dell’esercizio
              </a>
            </p>
          </>
        )
      }
    />
  );
}
