import { BudgetClosingSection } from './budget-closing';
import {
  ClosingBar,
  ClosingRow,
  ClosingValue,
  closingColumns,
  closingHeroValue,
  closingPanel,
} from './budget-closing-layout';
import { BudgetDocumentLinks } from './budget-comparison';
import { senatoAnnualBudgets } from './senato-annual-budgets';
import type { SenatoAnnualSeriesRecord, SenatoDocument } from './senato-data';
import {
  getSenatoActualIncome,
  getSenatoDocumentSpending,
  parseEuroAmount,
  sourcePageUrl,
} from './senato-model';
import {
  getSenatoMandatoryPayments,
  getSenatoPaymentSources,
  getSenatoPaymentSplit,
} from './senato-payments';

type HistoricalClosure = {
  pdf: number;
  openingCash: number;
  cashPage: number;
  result: number;
  resultPage: number;
  computed?: boolean;
};

const historicalClosures: Readonly<Partial<Record<number, HistoricalClosure>>> = {
  2015: {
    pdf: 983153,
    openingCash: 1_315_514_600,
    cashPage: 21,
    result: 4_422_268_479,
    resultPage: 44,
  },
  2016: {
    pdf: 1039757,
    openingCash: 1_235_514_600,
    cashPage: 21,
    result: 5_990_402_150,
    resultPage: 44,
  },
  2017: {
    pdf: 1084084,
    openingCash: 1_655_514_600,
    cashPage: 21,
    result: 6_431_527_763,
    resultPage: 45,
  },
  2018: {
    pdf: 1126942,
    openingCash: 1_464_014_600,
    cashPage: 19,
    result: 6_088_117_241,
    resultPage: 15,
  },
  2019: {
    pdf: 1187062,
    openingCash: 2_510_514_600,
    cashPage: 17,
    result: 6_115_002_276,
    resultPage: 13,
  },
  2020: {
    pdf: 1329492,
    openingCash: 2_106_014_600,
    cashPage: 17,
    result: 5_918_706_830,
    resultPage: 13,
  },
  2021: {
    pdf: 1358952,
    openingCash: 2_106_014_600,
    cashPage: 17,
    result: 5_498_203_283,
    resultPage: 13,
  },
  2022: {
    pdf: 1391468,
    openingCash: 583_746_121,
    cashPage: 9,
    result: 4_237_867_748,
    resultPage: 23,
    computed: true,
  },
  2023: {
    pdf: 1435880,
    openingCash: 5_006_014_600,
    cashPage: 9,
    result: 8_636_866_336,
    resultPage: 22,
    computed: true,
  },
  2024: {
    pdf: 1487093,
    openingCash: 5_006_014_600,
    cashPage: 8,
    result: 9_037_062_000,
    resultPage: 17,
    computed: true,
  },
};

const pdfUrl = (id: number, page: number) =>
  `https://www.senato.it/service/PDF/PDFServer/BGT/${id}.pdf#page=${page}`;

const toCents = (euros: number | null) => (euros == null ? null : Math.round(euros * 100));
const fromText = (value: string | null | undefined) => toCents(parseEuroAmount(value));

function quadratureAmount(document: SenatoDocument, key: string) {
  const value = document.quadrature_generali?.[key];
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

function quadratureSource(document: SenatoDocument, key: string, fallback?: string | null) {
  const source = document.fonti_quadrature?.[key];
  return sourcePageUrl(source?.url, source?.pagina_pdf ?? source?.pagine_pdf?.[0]) ?? fallback;
}

export function SenatoYearClosing({
  document,
  record,
  year,
}: {
  document: SenatoDocument;
  record?: SenatoAnnualSeriesRecord;
  year: number;
}) {
  const historical = historicalClosures[year];
  const report =
    sourcePageUrl(record?.fonte_url, record?.pagina_pdf) ??
    document.fonti?.find(({ id }) => id === 'rendiconto')?.url;
  const values = getSenatoDocumentSpending(document);
  const current = document.esercizio === year;
  const gross =
    fromText(record?.consuntivo_spese_titoli_I_II_lordo_risparmi_euro) ??
    (current ? toCents(values.gross) : null);
  const net =
    fromText(record?.consuntivo_spese_titoli_I_II_netto_risparmi_euro) ??
    (current ? toCents(values.net) : null);
  const savings =
    fromText(record?.risparmi_inclusi_nel_lordo_euro) ?? (current ? toCents(values.savings) : null);
  const split = getSenatoPaymentSplit(year, record);
  const partial = split?.paid == null ? getSenatoMandatoryPayments(year) : null;
  const paid = split?.paid;
  const reserved = split?.reserved;
  const paidScale =
    net != null &&
    net > 0 &&
    paid != null &&
    reserved != null &&
    paid >= 0 &&
    reserved >= 0 &&
    paid + reserved === net
      ? net
      : 0;
  const openingCash =
    historical?.openingCash ??
    (current ? quadratureAmount(document, 'fondo_cassa_iniziale_centesimi') : null);
  const income = getSenatoActualIncome(document, year);
  const receipts = income.amount;
  const canCompute = receipts != null && openingCash != null && gross != null;
  const result = historical?.result ?? (canCompute ? receipts + openingCash - gross : null);
  const computed = historical ? historical.computed : canCompute;
  const resultSource = historical ? pdfUrl(historical.pdf, historical.resultPage) : report;
  const openingCashSource = historical
    ? pdfUrl(historical.pdf, historical.cashPage)
    : quadratureSource(document, 'fondo_cassa_iniziale_centesimi', report);
  const incomeSource = income.source?.includes('#page=')
    ? income.source
    : (openingCashSource ?? income.source);
  const netScale =
    net != null &&
    gross != null &&
    savings != null &&
    net >= 0 &&
    savings >= 0 &&
    gross > 0 &&
    net + savings === gross
      ? gross
      : 0;

  return (
    <BudgetClosingSection
      title={`Chiusura dell’esercizio ${year}`}
      description="Senato della Repubblica · Conto consuntivo dei titoli I–II, partite di giro escluse."
    >
      <div className={closingColumns}>
        <section className={closingPanel} aria-labelledby="senato-closing-result">
          <div>
            <h3 id="senato-closing-result" className="text-sm font-semibold">
              {computed || result == null ? 'Risultato di gestione' : 'Avanzo di gestione'}
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={result} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {computed
                ? 'Calcolato dai prospetti del rendiconto, incluso il fondo iniziale.'
                : 'Risultato contabile dell’esercizio, incluso il fondo iniziale.'}
            </p>
          </div>
          <dl className="divide-y divide-border">
            <ClosingRow label="Fondo iniziale di cassa" cents={openingCash} />
            <ClosingRow label="Entrate effettive dell’anno" cents={receipts} signed />
            <ClosingRow
              label="Spese lorde a rendiconto"
              cents={gross == null ? null : -gross}
              signed
            />
          </dl>
          <BudgetDocumentLinks
            sources={[
              { label: 'Risultato · PDF', href: resultSource },
              {
                label:
                  incomeSource === openingCashSource
                    ? 'Entrate e fondo iniziale · PDF'
                    : 'Fondo iniziale · PDF',
                href: openingCashSource !== resultSource ? openingCashSource : null,
              },
              {
                label: 'Entrate · PDF',
                href:
                  incomeSource !== openingCashSource && incomeSource !== resultSource
                    ? incomeSource
                    : null,
              },
            ]}
          />
          {income.note && <p className="text-xs text-muted-foreground">{income.note}</p>}
        </section>

        <section className={closingPanel} aria-labelledby="senato-closing-net">
          <div>
            <h3 id="senato-closing-net" className="text-sm font-semibold">
              Spese nette a rendiconto
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={net} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Spese lorde al netto della voce «Risparmi», con gli eventuali accantonamenti.
            </p>
          </div>
          <dl className="divide-y divide-border">
            <ClosingRow label="Spese lorde a rendiconto" cents={gross}>
              {netScale > 0 && gross != null && (
                <ClosingBar value={gross} scale={netScale} fill="bg-muted-foreground/80" />
              )}
            </ClosingRow>
            <ClosingRow label="Spese nette dopo i risparmi" cents={net}>
              {netScale > 0 && net != null && (
                <ClosingBar value={net} scale={netScale} fill="bg-teal-600 dark:bg-teal-400" />
              )}
            </ClosingRow>
            <ClosingRow label="Risparmi da riversare allo Stato" cents={savings} />
          </dl>
          <BudgetDocumentLinks sources={[{ label: 'Prospetto delle spese · PDF', href: report }]} />
        </section>
      </div>

      <section aria-labelledby="senato-closing-split">
        <header className="border-y border-border bg-muted/40 px-4 py-2.5">
          <h3 id="senato-closing-split" className="text-sm font-semibold">
            Come si divide la spesa netta
          </h3>
          <p className="text-xs text-muted-foreground">
            Somme erogate e somme accantonate, quando sono distinguibili nel rendiconto.
          </p>
        </header>
        <div className={closingColumns}>
          <section className={closingPanel} aria-labelledby="senato-closing-paid">
            <div>
              <h4 id="senato-closing-paid" className="text-sm font-semibold">
                Pagamenti effettivi
              </h4>
              <p className="text-xl font-semibold tabular-nums">
                <ClosingValue cents={paid} missingLabel="Importo non separato" />
              </p>
            </div>
            {paidScale > 0 && paid != null && (
              <ClosingBar value={paid} scale={paidScale} fill="bg-teal-600 dark:bg-teal-400" />
            )}
            <p className="text-sm text-muted-foreground">
              {split?.paidComputed
                ? 'Somme erogate, ricostruite dai documenti ufficiali.'
                : 'Somme effettivamente erogate durante l’esercizio.'}
            </p>
            {partial && (
              <dl className="border-t border-border">
                <ClosingRow label="Sola spesa obbligatoria erogata" cents={partial.total} />
              </dl>
            )}
            <BudgetDocumentLinks
              sources={[
                ...getSenatoPaymentSources(split),
                { label: 'Spesa obbligatoria · PDF', href: partial?.source },
              ]}
            />
          </section>

          <section className={closingPanel} aria-labelledby="senato-closing-reserved">
            <div>
              <h4 id="senato-closing-reserved" className="text-sm font-semibold">
                Accantonamenti
              </h4>
              <p className="text-xl font-semibold tabular-nums">
                <ClosingValue cents={reserved} missingLabel="Importo non separato" />
              </p>
            </div>
            {paidScale > 0 && reserved != null && (
              <ClosingBar
                value={reserved}
                scale={paidScale}
                fill="bg-violet-600 dark:bg-violet-400"
              />
            )}
            <p className="text-sm text-muted-foreground">
              {split?.reservedComputed
                ? 'Somme messe da parte, calcolate per differenza rispetto alle spese nette.'
                : 'Somme messe da parte, comprese nelle spese nette.'}
            </p>
            <BudgetDocumentLinks
              sources={[
                ...getSenatoPaymentSources(split),
                {
                  label: 'Prospetto delle spese · PDF',
                  href: split?.reservedComputed && report !== split.source ? report : null,
                },
              ]}
            />
          </section>
        </div>
      </section>
      <div className="grid gap-1 border-t border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        {split?.note && <p>{split.note}</p>}
        <p>
          Il risultato di gestione è una misura contabile. La liquidità complessiva a fine anno non
          è rilevata in questa raccolta.
        </p>
      </div>
    </BudgetClosingSection>
  );
}

export function SenatoForecastClosing({
  document,
  year,
}: {
  document: SenatoDocument;
  year: number;
}) {
  const archived = document.tipo_documento !== 'preventivo';
  const budget = archived ? senatoAnnualBudgets[year] : null;
  const proposal = document.fonti?.find(({ id }) => id === 'preventivo')?.url;
  const spending = budget ? budget.gross * 100 : toCents(getSenatoDocumentSpending(document).gross);
  const openingCash = budget
    ? budget.openingCash * 100
    : quadratureAmount(document, 'fondo_cassa_iniziale_centesimi');
  const resources = budget
    ? budget.gross * 100
    : quadratureAmount(document, 'entrate_con_fondo_centesimi');
  const receipts = resources != null && openingCash != null ? resources - openingCash : null;
  const end = resources != null && spending != null ? resources - spending : null;
  const scale =
    resources != null && spending != null && resources >= 0 && spending >= 0
      ? Math.max(resources, spending)
      : 0;
  const budgetSource = budget ? pdfUrl(budget.pdf, budget.grossPage ?? budget.page) : proposal;
  const fundSource = budget
    ? pdfUrl(budget.pdf, budget.cashPage)
    : quadratureSource(document, 'fondo_cassa_iniziale_centesimi', proposal);
  const incomeSource = budget ? pdfUrl(budget.pdf, budget.incomePage) : proposal;
  const grant = budget ? 50_536_050_000 : quadratureAmount(document, 'dotazione_annuale_centesimi');

  return (
    <BudgetClosingSection
      id="quadro-preventivo"
      title={`Quadro del preventivo ${year}`}
      description="Senato della Repubblica · Importi previsti per i titoli I–II."
    >
      <div className={closingColumns}>
        <section className={closingPanel} aria-labelledby="senato-forecast-balance">
          <div>
            <h3 id="senato-forecast-balance" className="text-sm font-semibold">
              Saldo previsto incluso il fondo
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={end} signed />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {end === 0
                ? 'In pareggio con il fondo iniziale.'
                : 'Risorse previste meno spese lorde previste.'}
            </p>
          </div>
          <dl className="divide-y divide-border">
            <ClosingRow label="Entrate previste dell’anno" cents={receipts} />
            <ClosingRow label="Fondo iniziale di cassa" cents={openingCash} />
            <ClosingRow label="Dotazione annuale dello Stato" cents={grant} />
          </dl>
          <p className="text-xs text-muted-foreground">
            La dotazione annuale è già compresa nelle entrate previste.
          </p>
          <BudgetDocumentLinks
            sources={[
              { label: 'Entrate previste · PDF', href: incomeSource },
              {
                label: 'Fondo iniziale e dotazione · PDF',
                href: fundSource !== incomeSource ? fundSource : null,
              },
            ]}
          />
        </section>

        <section className={closingPanel} aria-labelledby="senato-forecast-resources">
          <div>
            <h3 id="senato-forecast-resources" className="text-sm font-semibold">
              Risorse complessive previste
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={resources} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Entrate dell’anno più fondo iniziale.
            </p>
          </div>
          <dl>
            <ClosingRow label="Risorse previste" cents={resources}>
              {scale > 0 && resources != null && (
                <ClosingBar value={resources} scale={scale} fill="bg-teal-600 dark:bg-teal-400" />
              )}
            </ClosingRow>
            <ClosingRow label="Spese lorde previste" cents={spending}>
              {scale > 0 && spending != null && (
                <ClosingBar
                  value={spending}
                  scale={scale}
                  fill="bg-violet-600 dark:bg-violet-400"
                />
              )}
            </ClosingRow>
          </dl>
          <BudgetDocumentLinks sources={[{ label: 'Spese previste · PDF', href: budgetSource }]} />
        </section>
      </div>
    </BudgetClosingSection>
  );
}
