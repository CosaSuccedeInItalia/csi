import { money } from './amounts';
import { BudgetFlowCard } from './budget-flow-card';
import { senatoAnnualBudgets } from './senato-annual-budgets';
import type { SenatoAnnualSeriesRecord, SenatoDocument } from './senato-data';
import {
  getSenatoActualIncome,
  getSenatoOrdinaryEndowment,
  senatoImportedActual,
  sourcePageUrl,
} from './senato-model';
import { getSenatoPaymentSplit } from './senato-payments';
import type { StandardBudgetYear } from './standard-budget';

const storedCents = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
const pdf = (id: number, page: number) =>
  `https://www.senato.it/service/PDF/PDFServer/BGT/${id}.pdf#page=${page}`;

function getSenatoAnnualFlows(
  document: SenatoDocument,
  year: number,
  record?: SenatoAnnualSeriesRecord,
) {
  const importedForecast = document.esercizio === year && document.tipo_documento === 'preventivo';
  const budget = senatoAnnualBudgets[year];
  const proposal = importedForecast
    ? document.fonti?.find(({ id }) => id === 'preventivo')?.url
    : null;
  const forecastSpending = budget
    ? budget.net * 100
    : importedForecast
      ? storedCents(document.quadrature_generali?.preventivo_netto_spese_titoli_1_2_centesimi)
      : null;
  const forecastIncome = importedForecast
    ? storedCents(document.quadrature_generali?.preventivo_iniziale_entrate_effettive_centesimi)
    : budget
      ? (budget.gross - budget.openingCash) * 100
      : null;
  const amountSource = (key: string) => {
    const source = document.fonti_quadrature?.[key];
    return sourcePageUrl(source?.url, source?.pagina_pdf ?? source?.pagine_pdf?.[0]) ?? proposal;
  };
  const actual =
    record ??
    (document.esercizio === year ? senatoImportedActual(document) : null) ??
    document.serie_annuale?.consuntivi?.find(({ esercizio }) => esercizio === year);
  const income = getSenatoActualIncome(document, year);
  const split = getSenatoPaymentSplit(year, actual);
  return {
    forecast: {
      income: {
        cents: forecastIncome,
        source: budget
          ? pdf(budget.pdf, budget.incomePage)
          : amountSource('preventivo_iniziale_entrate_effettive_centesimi'),
        note: 'Entrate correnti e in conto capitale (titoli I–II). Fondo iniziale di cassa a parte.',
      },
      spending: {
        cents: forecastSpending,
        source: budget
          ? pdf(budget.pdf, budget.page)
          : amountSource('preventivo_netto_spese_titoli_1_2_centesimi'),
        note:
          year === 2022
            ? 'Titoli I–II al netto dei fondi già contabilizzati.'
            : 'Previsione dei titoli I–II al netto della voce dei risparmi separati.',
      },
    },
    actual: {
      income: {
        cents: income.amount,
        source: income.source,
        note:
          income.note ?? 'Entrate a rendiconto dei titoli I–II. Fondo iniziale di cassa a parte.',
      },
      spending: {
        cents: split?.paid ?? null,
        source: split?.source,
        note:
          split?.note ??
          (split?.paid == null
            ? actual
              ? 'Il rendiconto non espone separatamente le somme erogate.'
              : 'Rendiconto non disponibile.'
            : 'Somme effettivamente erogate dei titoli I–II, al netto degli accantonamenti e dei risparmi.'),
      },
    },
  };
}

export function getSenatoStandardBudgetYear(
  document: SenatoDocument,
  year: number,
): StandardBudgetYear {
  const { forecast, actual } = getSenatoAnnualFlows(document, year);
  return {
    year,
    href: `/economia/senato/${year}`,
    plannedSpending: {
      ...forecast.spending,
      note: year === 2022 ? 'Al netto dei fondi già contabilizzati.' : undefined,
    },
    paid: {
      ...actual.spending,
      note: year === 2023 && actual.spending.cents != null ? 'Importo ricostruito.' : undefined,
    },
  };
}

export function getSenatoStandardBudgetRows(
  document: SenatoDocument,
  year: number,
  previous?: SenatoDocument | null,
) {
  const firstYear = Math.max(2015, year - 7);
  return Array.from({ length: year - firstYear + 1 }, (_, index) => {
    const target = firstYear + index;
    const source = target === year ? document : (previous ?? document);
    return getSenatoStandardBudgetYear(source, target);
  });
}

export function SenatoBudgetFlow({
  document,
  historical,
  year = historical?.esercizio ?? document.esercizio,
}: {
  document: SenatoDocument;
  historical?: SenatoAnnualSeriesRecord;
  year?: number;
}) {
  const { forecast, actual } = getSenatoAnnualFlows(document, year, historical);
  const isForecast =
    document.tipo_documento === 'preventivo' || (year === 2025 && document.esercizio === 2024);
  const endowment = getSenatoOrdinaryEndowment(document, year);
  return (
    <BudgetFlowCard
      forecast={forecast}
      actual={actual}
      note={
        <>
          {!isForecast && (
            <p>
              Dotazione ordinaria dello Stato ·{' '}
              <strong className="text-foreground">
                {endowment.amount == null ? 'Dato non disponibile' : money(endowment.amount / 100)}
              </strong>
              {endowment.amount != null && ' · quota già inclusa nelle entrate a rendiconto'}
              {endowment.source && (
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
          )}
          <p>
            I flussi coprono i titoli I–II. Fondo iniziale di cassa e partite di giro sono esposti a
            parte.{' '}
            <a
              className="underline underline-offset-4"
              href={isForecast ? '#quadro-preventivo' : '#chiusura-anno'}
            >
              {isForecast ? 'Vai al quadro del preventivo' : 'Vai alla chiusura dell’esercizio'}
            </a>
          </p>
        </>
      }
    />
  );
}
