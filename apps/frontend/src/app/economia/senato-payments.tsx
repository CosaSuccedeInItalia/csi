import Link from 'next/link';

import { BudgetHistoryTable } from './budget-history-table';
import type { SenatoAnnualSeriesRecord, SenatoDocument } from './senato-data';
import {
  euroFromCents,
  formatEuroAmount,
  parseEuroAmount,
  senatoImportedActual,
  sourcePageUrl,
} from './senato-model';

const report2021 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1358952.pdf#page=7';
const report2024 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1487093.pdf';
const debate2022 = 'https://www.senato.it/service/PDF/PDFServer/BGT/01391924.pdf#page=6';
const report2022 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1391468.pdf#page=23';
const report2023 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1435880.pdf';
const comparison2023 = report2023 + '#page=5';
const paid2022 = 48_770_031_283;
const paid2023 = paid2022 - 55_497_310;

type PaymentSplit = {
  paid: number | null;
  reserved: number | null;
  source: string | null;
  basisSource?: string;
  paidComputed?: boolean;
  reservedComputed?: boolean;
  note?: string;
};
const payments: Partial<Record<number, PaymentSplit>> = {
  2019: { paid: 45799642950, reserved: 2834579767, source: report2021 },
  2020: { paid: 44894529668, reserved: 3477275212, source: report2021 },
  2021: { paid: 44572987094, reserved: 4179416174, source: report2021 },
  2022: {
    paid: paid2022,
    reserved: 48_770_931_283 - paid2022,
    source: debate2022,
    reservedComputed: true,
    note: 'Il totale pagato è dichiarato in Aula. Gli accantonamenti sono calcolati per differenza dal totale a rendiconto.',
  },
  2023: {
    paid: paid2023,
    reserved: 48_827_606_969 - paid2023,
    source: comparison2023,
    basisSource: debate2022,
    paidComputed: true,
    reservedComputed: true,
    note: 'I pagamenti 2023 sono ricostruiti sottraendo 554.973,10 € al totale 2022 dichiarato in Aula. Gli accantonamenti sono calcolati per differenza rispetto alla spesa a rendiconto 2023.',
  },
  2024: { paid: 49536931346, reserved: 55841744, source: report2024 + '#page=18' },
};

export function getSenatoPaymentSplit(
  year: number,
  record?: SenatoAnnualSeriesRecord | null,
): PaymentSplit | undefined {
  const fallback = payments[year];
  const paid = parseEuroAmount(record?.effettivamente_erogato_euro);
  const reserved = parseEuroAmount(record?.accantonamenti_euro);
  if (paid == null && reserved == null) return fallback;
  return {
    paid: paid == null ? (fallback?.paid ?? null) : Math.round(paid * 100),
    reserved: reserved == null ? (fallback?.reserved ?? null) : Math.round(reserved * 100),
    paidComputed: paid == null && fallback?.paidComputed,
    reservedComputed: reserved == null && fallback?.reservedComputed,
    source:
      record?.fonte_accantonamenti_url ??
      fallback?.source ??
      sourcePageUrl(record?.fonte_url, record?.pagina_pdf),
    basisSource: paid == null || reserved == null ? fallback?.basisSource : undefined,
    note: paid == null || reserved == null ? fallback?.note : undefined,
  };
}

export function getSenatoPaymentSources(split?: PaymentSplit) {
  return [
    {
      label: split?.basisSource ? 'Rendiconto 2023 · PDF' : 'Ripartizione · fonte',
      href: split?.source,
    },
    { label: 'Resoconto d’Aula · base 2022', href: split?.basisSource },
  ];
}

const report2019 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1187062.pdf#page=9';
const solidaritySavings = {
  2015: 594_996_811,
  2016: 618_533_869,
};
const solidaritySource = 'https://www.senato.it/service/PDF/PDFServer/BGT/1039757.pdf#page=12';
const report2018 = 'https://www.senato.it/service/PDF/PDFServer/BGT/1126942.pdf';
const reimbursements2018 = [
  { article: '1.6.4', amount: 36_997_365, page: 28 },
  { article: '1.7.4', amount: 12_583_803, page: 28 },
  { article: '1.9.4', amount: 560_243, page: 29, wholeChapter: '1.9' },
];
const aula: Partial<Record<number, string>> = {
  2015: 'https://www.senato.it/service/PDF/PDFServer/DF/323307.pdf',
  2016: 'https://www.senato.it/service/PDF/PDFServer/BGT/01040050.pdf',
  2017: 'https://www.senato.it/service/PDF/PDFServer/BGT/01084189.pdf',
  2018: 'https://www.senato.it/service/PDF/PDFServer/DF/348255.pdf',
  2023: 'https://www.senato.it/service/PDF/PDFServer/DF/440619.pdf',
};
const mandatoryLabels = [
  'Senatori, ex senatori, segreterie istituzionali e gruppi parlamentari',
  'Personale dipendente in servizio e in quiescenza',
  'Oneri previdenziali e fiscali a carico dell’Amministrazione',
];
const mandatoryPayments: Partial<Record<number, { total: number; amounts: number[] }>> = {
  2017: { total: 44434102894, amounts: [17907782636, 24204314972, 2322005286] },
  2018: { total: 44198512200, amounts: [17345858584, 24345186586, 2507467030] },
};

export function getSenatoMandatoryPayments(year: number) {
  const partial = mandatoryPayments[year];
  return partial && { total: partial.total, source: report2019 };
}

function Source({ href, label }: { href: string; label: string }) {
  return (
    <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

function PaymentValues({ record }: { record: SenatoAnnualSeriesRecord }) {
  const split = getSenatoPaymentSplit(record.esercizio, record);
  const href = sourcePageUrl(record.fonte_url, record.pagina_pdf);
  const hearing = aula[record.esercizio];
  const partial = mandatoryPayments[record.esercizio];
  const paymentSources = getSenatoPaymentSources(split);
  return (
    <>
      <td className="text-right font-semibold tabular-nums">
        {split?.paid != null ? euroFromCents(split.paid) : 'Totale non separato'}
        {split?.paidComputed && (
          <span className="block text-xs font-normal text-muted-foreground">Ricostruito</span>
        )}
        {partial && (
          <span className="block text-xs font-normal text-muted-foreground">
            Spesa obbligatoria erogata · {euroFromCents(partial.total)}
          </span>
        )}
        {record.esercizio === 2022 && (
          <span className="block text-xs font-normal text-muted-foreground">
            Dichiarato in Aula
          </span>
        )}
      </td>
      <td className="text-right tabular-nums">
        {split?.reserved != null ? euroFromCents(split.reserved) : 'Non separati nella fonte'}
        {split?.reservedComputed && (
          <span className="block text-xs text-muted-foreground">Calcolati per differenza</span>
        )}
      </td>
      <td className="text-right tabular-nums">
        {formatEuroAmount(record.consuntivo_spese_titoli_I_II_netto_risparmi_euro)}
      </td>
      <td className="whitespace-nowrap">
        {paymentSources.map(
          ({ href, label }, index) =>
            href && (
              <span key={href} className={index > 0 ? 'ms-3' : undefined}>
                <Source
                  href={href}
                  label={record.esercizio === 2022 ? 'Resoconto d’Aula' : label}
                />
              </span>
            ),
        )}
        {href && (
          <span className={split ? 'ms-3' : undefined}>
            <Source href={href} label="Rendiconto" />
          </span>
        )}
        {hearing && (
          <span className="ms-3">
            <Source href={hearing} label="Aula e allegati" />
          </span>
        )}
        {partial && (
          <span className="ms-3">
            <Source href={report2019} label="Spesa obbligatoria" />
          </span>
        )}
      </td>
    </>
  );
}

export function SenatoPayments({
  document,
  latestActual,
  year,
}: {
  document: SenatoDocument;
  latestActual?: SenatoDocument;
  year?: number;
}) {
  const actual = senatoImportedActual(latestActual ?? document);
  const history = document.serie_annuale?.consuntivi ?? [];
  const records = (
    actual
      ? [...history.filter(({ esercizio }) => esercizio !== actual.esercizio), actual]
      : history
  )
    .filter((record) => year == null || year === record.esercizio)
    .sort((a, b) => b.esercizio - a.esercizio);
  if (!records.length) return null;
  const selectedSplit = year == null ? undefined : getSenatoPaymentSplit(year, records[0]);

  const partial = year == null ? undefined : mandatoryPayments[year];
  const withheld = year === 2015 || year === 2016 ? solidaritySavings[year] : null;
  const capital =
    year === 2024
      ? document.capitoli.spese.filter(
          (chapter) => chapter.tipo === 'spesa_capitale' && chapter.consuntivo_centesimi != null,
        )
      : [];

  return (
    <div id="pagamenti" className="grid scroll-mt-24 gap-3">
      <BudgetHistoryTable
        title={
          year
            ? `Pagamenti effettivi e accantonamenti · ${year}`
            : 'Pagamenti effettivi e accantonamenti'
        }
        description="Titoli I–II, al netto dei risparmi da riversare allo Stato. Le partite di giro sono escluse."
        compact
      >
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <th scope="col" className="text-left">
              Anno
            </th>
            <th scope="col" className="text-right">
              Effettivamente pagato
            </th>
            <th scope="col" className="text-right">
              Accantonamenti
            </th>
            <th scope="col" className="text-right">
              Spesa a rendiconto
            </th>
            <th scope="col" className="text-left">
              Fonti
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.map((record) => (
            <tr key={record.esercizio}>
              <th scope="row" className="text-left">
                {year ? (
                  record.esercizio
                ) : (
                  <Link
                    className="underline underline-offset-4"
                    href={`/economia/senato/${record.esercizio}#pagamenti`}
                  >
                    {record.esercizio}
                  </Link>
                )}
              </th>
              <PaymentValues record={record} />
            </tr>
          ))}
        </tbody>
      </BudgetHistoryTable>
      {selectedSplit?.note && (
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p>{selectedSplit.note}</p>
          {selectedSplit.basisSource && (
            <div className="flex flex-wrap gap-3">
              {getSenatoPaymentSources(selectedSplit).map(({ href, label }) =>
                href ? <Source key={href} href={href} label={label} /> : null,
              )}
            </div>
          )}
          {year === 2022 && <Source href={report2022} label="Totale nel rendiconto 2022" />}
        </div>
      )}
      {withheld != null && (
        <p className="text-sm text-muted-foreground">
          <strong>Ritenute di solidarietà da versare allo Stato.</strong> Nel {year} sono stati
          trattenuti e accantonati {euroFromCents(withheld)} sui trattamenti previdenziali di ex
          senatori ed ex dipendenti. La fonte li registra nelle partite di giro e il totale dei
          titoli I–II esposto qui è già al netto di questi risparmi.{' '}
          <Source href={solidaritySource} label="Rendiconto 2016, tabella 8" />
        </p>
      )}
      {partial && (
        <BudgetHistoryTable
          title="Pagamenti della spesa corrente obbligatoria"
          description="Il rendiconto 2019 confronta questi aggregati per il triennio 2017–2019. Il totale copre la sola spesa corrente obbligatoria."
          compact
        >
          <thead className="border-b border-border bg-muted/40">
            <tr>
              <th scope="col" className="text-left">
                Aggregato
              </th>
              <th scope="col" className="text-right">
                Somme erogate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {mandatoryLabels.map((label, index) => (
              <tr key={label}>
                <th scope="row" className="text-left font-medium">
                  {label}
                </th>
                <td className="text-right tabular-nums">{euroFromCents(partial.amounts[index])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-border">
            <tr>
              <th scope="row" className="text-left">
                Totale spesa obbligatoria
              </th>
              <td className="text-right font-semibold tabular-nums">
                {euroFromCents(partial.total)}
              </td>
            </tr>
          </tfoot>
        </BudgetHistoryTable>
      )}
      {year === 2015 && (
        <p className="text-sm text-muted-foreground">
          <strong>Capitolo 3.10 · IVA da scissione dei pagamenti</strong>. Versati all’Erario{' '}
          {euroFromCents(455293538)}. Il versamento rientra nelle partite di giro, fuori dai titoli
          I–II.{' '}
          <Source
            href="https://www.senato.it/service/PDF/PDFServer/BGT/983153.pdf#page=6"
            label="Rendiconto, pag. 6"
          />
        </p>
      )}
      {year === 2018 && (
        <BudgetHistoryTable
          title="Rimborsi alla Camera documentati nel 2018"
          description="Il rendiconto indica che il Senato ha pagato nel 2018 il rimborso delle spese comuni delle commissioni bicamerali sostenute dalla Camera nel 2016."
          compact
        >
          <thead className="border-b border-border bg-muted/40">
            <tr>
              <th scope="col" className="text-left">
                Sottovoce
              </th>
              <th scope="col" className="text-right">
                Rimborso alla Camera
              </th>
              <th scope="col" className="text-left">
                Fonte
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {reimbursements2018.map(({ article, amount, page, wholeChapter }) => (
              <tr key={article}>
                <th scope="row" className="text-left font-medium">
                  {article}
                  {wholeChapter && ` · Intero capitolo ${wholeChapter}`}
                </th>
                <td className="text-right tabular-nums">{euroFromCents(amount)}</td>
                <td className="whitespace-nowrap">
                  <Source href={report2018 + '#page=' + page} label={`Rendiconto, pag. ${page}`} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-border">
            <tr>
              <th scope="row" className="text-left">
                Totale delle tre sottovoci
              </th>
              <td className="text-right font-semibold tabular-nums">
                {euroFromCents(reimbursements2018.reduce((total, { amount }) => total + amount, 0))}
              </td>
              <td className="whitespace-nowrap">
                <Source href={report2018 + '#page=13'} label="Relazione al rendiconto" />
              </td>
            </tr>
          </tfoot>
        </BudgetHistoryTable>
      )}
      {capital.length > 0 && (
        <BudgetHistoryTable
          title="Spese correnti e pagamenti per capitolo degli investimenti"
          description="I totali del rendiconto attribuiscono tutti gli accantonamenti alle spese correnti. Per gli investimenti il consuntivo del capitolo coincide quindi con il pagato."
          compact
        >
          <thead className="border-b border-border bg-muted/40">
            <tr>
              <th scope="col" className="text-left">
                Capitolo
              </th>
              <th scope="col" className="text-right">
                Effettivamente pagato
              </th>
              <th scope="col" className="text-right">
                Accantonamenti
              </th>
              <th scope="col" className="text-left">
                Fonte
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr className="bg-muted/40">
              <th scope="row" className="text-left font-medium">
                Spese correnti · totale del titolo I
              </th>
              <td className="text-right tabular-nums">{euroFromCents(49332646360)}</td>
              <td className="text-right tabular-nums">{euroFromCents(55841744)}</td>
              <td>
                <Source href={report2024 + '#page=17'} label="Rendiconto" />
              </td>
            </tr>
            {capital.map((chapter) => (
              <tr key={chapter.codice}>
                <th scope="row" className="text-left font-medium">
                  {chapter.codice} · {chapter.denominazione}
                </th>
                <td className="text-right tabular-nums">
                  {euroFromCents(chapter.consuntivo_centesimi)}
                </td>
                <td className="text-right tabular-nums">{euroFromCents(0)}</td>
                <td>
                  <Source href={report2024 + '#page=17'} label="Rendiconto" />
                </td>
              </tr>
            ))}
          </tbody>
        </BudgetHistoryTable>
      )}
      {year != null && (
        <p className="text-sm text-muted-foreground">
          {year === 2024
            ? 'Per le spese correnti il rendiconto separa gli accantonamenti a livello di titolo. I singoli capitoli correnti mostrano la spesa a rendiconto.'
            : 'Nelle tabelle per capitolo l’importo è la spesa a rendiconto. I singoli pagamenti verificabili sono riportati qui con la relativa fonte.'}
        </p>
      )}
    </div>
  );
}
