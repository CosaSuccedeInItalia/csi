import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SenatoAnnualSeriesRecord, SenatoHistoryEntry, SenatoSnapshot } from './senato-data';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('./camera-staff', () => ({
  BudgetPeopleSpending: () => null,
  BudgetPeopleCard: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <article>
      <h3>{title}</h3>
      {children}
    </article>
  ),
}));

import {
  SenatoAnnualSeriesDetail,
  SenatoDetailContent,
  SenatoForecast2025Content,
  SenatoOverviewContent,
} from './senato-views';
import { SenatoImportedForecast } from './senato-forecast';
import { SenatoClosedBudget } from './senato-closed-budget';
import { SenatoYearClosing } from './senato-closing';

afterEach(cleanup);

function openDisclosure(label: string) {
  const disclosure = screen.getByText(label, { selector: 'summary' }).closest('details')!;
  expect(disclosure.open).toBe(false);
  disclosure.open = true;
  fireEvent(disclosure, new Event('toggle'));
  return within(disclosure);
}

function standardHistory() {
  return within(
    screen.getByRole('region', { name: 'Spesa anno per anno · tabella scorrevole' }),
  ).getByRole('table');
}

it('marks reconstructed 2023 figures in the 2024 cards and uses them in the comparison', () => {
  const { latest } = makeOverviewData();
  render(<SenatoClosedBudget year={2024} document={latest.payload} annual={null} />);
  const card = screen.getByRole('heading', { name: /Pagamenti effettivi/ }).closest('article')!;
  expect(within(card).getByText(/2023 487\.145\.339,73/)).toBeTruthy();
  const explanation = within(card).getByRole('button', {
    name: /Spiegazione di Pagamenti effettivi/,
  });
  fireEvent.click(explanation);
  expect(screen.getByText(/2023 · Ricostruiti da fonti ufficiali/)).toBeTruthy();
  expect(within(card).getByRole('button', { name: /variazione rispetto al 2023/ })).toBeTruthy();
});

it('keeps the calculated result and verified payment split distinct in the new closing panel', () => {
  const { latest } = makeOverviewData();
  const document = {
    ...latest.payload,
    quadrature_generali: {
      entrate_effettive_centesimi: 53_623_820_490,
      consuntivo_spese_titoli_1_2_centesimi: 49_592_773_090,
      spese_nette_risparmi_centesimi: 49_592_773_090,
      risparmi_centesimi: 0,
    },
  };
  render(<SenatoYearClosing year={2024} document={document} />);

  const result = screen.getByRole('region', { name: 'Risultato di gestione' });
  expect(within(result).getByText(/90\.370\.620,00/)).toBeTruthy();
  expect(within(result).getByText(/Calcolato dai prospetti del rendiconto/)).toBeTruthy();
  expect(
    within(result).getByRole('link', { name: 'Entrate e fondo iniziale · PDF' }),
  ).toHaveAttribute('href', 'https://www.senato.it/service/PDF/PDFServer/BGT/1487093.pdf#page=8');

  const payments = screen.getByRole('region', { name: 'Pagamenti effettivi' });
  const reserves = screen.getByRole('region', { name: 'Accantonamenti' });
  expect(within(payments).getByText(/495\.369\.313,46/)).toBeTruthy();
  expect(within(reserves).getByText(/558\.417,44/)).toBeTruthy();
  expect(reserves.querySelector('[style*="width"]')).toBeTruthy();
});

it('explains unavailable paid amounts and never renders an empty comparison badge', () => {
  const { latest } = makeOverviewData();
  render(<SenatoClosedBudget year={2016} document={latest.payload} annual={null} />);
  const card = screen.getByRole('heading', { name: /Pagamenti effettivi/ }).closest('article')!;
  expect(within(card).getByText('Importo non separato')).toBeTruthy();
  expect(within(card).queryByRole('button', { name: /variazione/ })).toBeNull();
});

it('reconciles the 2025 forecast comparison perimeter and reports the full balanced forecast', () => {
  const { latest } = makeOverviewData();
  const url = 'https://www.senato.it/service/PDF/PDFServer/BGT/1487095.pdf';
  latest.payload.capitoli.spese = [
    { codice: '1.00', denominazione: 'Risparmi', consuntivo_centesimi: 0, tipo: 'spesa_corrente' },
    {
      codice: '1.1',
      denominazione: 'Emolumenti',
      consuntivo_centesimi: 17_639_635_719,
      tipo: 'spesa_corrente',
    },
    {
      codice: '1.3',
      denominazione:
        'Attività delle Commissioni d’inchiesta e trasferimento ai Gruppi parlamentari',
      consuntivo_centesimi: 2_194_755_087,
      tipo: 'spesa_corrente',
    },
    {
      codice: '1.19',
      denominazione: 'Spese previdenziali',
      consuntivo_centesimi: 23_075_551_734,
      tipo: 'spesa_corrente',
    },
    {
      codice: '1.20',
      denominazione: 'Oneri previdenziali e assistenziali a carico dell’amministrazione',
      consuntivo_centesimi: 774_367_327,
      tipo: 'spesa_corrente',
    },
  ];
  latest.payload.articoli = [
    {
      codice_rendiconto: 'S.1.20.1',
      denominazione: 'Contributi a Enti e Istituti assistenziali e previdenziali',
      consuntivo_centesimi: 763_578_190,
    },
    {
      codice_rendiconto: 'S.1.20.2',
      denominazione: 'Trattamento di fine rapporto del personale con contratto a termine',
      consuntivo_centesimi: 10_219_837,
    },
    {
      codice_rendiconto: 'S.1.20.3',
      denominazione: 'Altri contributi e rimborsi socio -sanitari',
      consuntivo_centesimi: 569_300,
    },
  ];
  latest.payload.dettaglio_preventivo_2025 = {
    fonte_url: url,
    totali_capitolo: [
      { direzione: 'spese', capitolo: '1.1', totale_euro: '215005000.00', pagina_pdf: 13 },
      { direzione: 'spese', capitolo: '1.3', totale_euro: '25657000.00', pagina_pdf: 14 },
      { direzione: 'spese', capitolo: '1.19', totale_euro: '254360000.00', pagina_pdf: 17 },
      { direzione: 'spese', capitolo: '2.22', totale_euro: '89978000.00', pagina_pdf: 18 },
    ],
    articoli: [
      {
        codice: 'E.00.01.01',
        denominazione: 'Fondo iniziale di cassa',
        previsione_iniziale_euro: '50060146.00',
      },
      { codice: 'S.01.01.00', denominazione: 'Risparmi', previsione_iniziale_euro: '10000000.00' },
      {
        codice: 'S.01.19.09',
        denominazione: 'Contributi a Enti e Istituti assistenziali e previdenziali',
        previsione_iniziale_euro: '8000000.00',
      },
      {
        codice: 'S.01.19.10',
        denominazione: 'Trattamento di fine rapporto del personale con contratto a termine',
        previsione_iniziale_euro: '150000.00',
      },
      {
        codice: 'S.01.19.11',
        denominazione: 'Altri contributi e rimborsi socio-sanitari',
        previsione_iniziale_euro: '10000.00',
      },
    ],
    controlli: {
      spese_lorde_euro: '585000000.00',
      risparmi_euro: '10000000.00',
      spese_nette_euro: '575000000.00',
      entrate_comprese_fondo_euro: '585000000.00',
    },
  };
  render(<SenatoForecast2025Content snapshot={latest} previous={latest} header={null} />);
  const cashTable = screen.getByRole('table', { name: 'Capitoli di spesa · 2025' });
  expect(
    within(cashTable).getByRole('columnheader', { name: 'Previsione iniziale di cassa' }),
  ).toBeTruthy();
  expect(within(cashTable).getByRole('columnheader', { name: 'Pagamenti effettivi' })).toBeTruthy();
  fireEvent.click(within(cashTable).getByRole('button', { name: /Spese correnti/ }));
  expect(within(cashTable).queryByText('Risparmi', { exact: true })).toBeNull();
  const cashChapter = within(cashTable).getByText('Emolumenti', { exact: true }).closest('tr')!;
  expect(cashChapter.textContent).toMatch(/205\.005\.000,00/);
  expect(cashChapter.textContent).not.toMatch(/176\.396\.357,19/);
  const statement = openDisclosure('Stanziamenti lordi e confronto con il 2024');
  const table = statement.getByRole('table', {
    name: 'Capitoli e sottovoci del preventivo iniziale 2025 del Senato',
  });
  fireEvent.click(within(table).getByRole('button', { name: /Spese correnti/ }));
  const emoluments = within(table).getByText('Emolumenti', { exact: true }).closest('tr')!;
  expect(emoluments.textContent).toMatch(/205\.005\.000,00/);
  expect(emoluments.textContent).toMatch(/16,22%/);
  const savings = within(table).getByText('Risparmi', { exact: true }).closest('tr')!;
  expect(savings.textContent).toMatch(/10\.000\.000,00/);
  const pension = within(table).getByText('Spese previdenziali', { exact: true }).closest('tr')!;
  expect(pension.textContent).toMatch(/238\.499\.190,61/);
  expect(pension.textContent).toMatch(/6,65%/);
  const commissions = within(table)
    .getByText(/Attività delle Commissioni e Trasferimento/)
    .closest('tr')!;
  expect(commissions.textContent).toMatch(/Perimetro diverso/);
  expect(commissions.textContent).toMatch(/21\.947\.550,87/);
  expect(commissions.textContent).toMatch(/25\.657\.000,00/);
  const closure = screen.getByRole('region', { name: 'Quadro del preventivo 2025' });
  const chart = screen.getByRole('region', { name: 'Ripartizione delle spese' });
  expect(chart.parentElement?.nextElementSibling).toBe(closure);
  expect(within(chart).getByText('Totale ufficiale').parentElement?.textContent).toMatch(
    /575\.000\.000,00/,
  );
  expect(within(closure).getByText('In pareggio con il fondo iniziale.')).toBeTruthy();
  expect(within(closure).getByText(/505\.360\.500,00/)).toBeTruthy();
});

it('uses only verified 2024 investment payments in the primary chart and table', () => {
  const { latest } = makeOverviewData();
  latest.payload.capitoli.spese = [
    {
      tipo: 'spesa_corrente',
      codice: '1.1',
      denominazione: 'Emolumenti',
      previsione_iniziale_centesimi: 20_500_500_000,
      consuntivo_centesimi: 17_639_635_719,
    },
    {
      tipo: 'spesa_capitale',
      codice: '2.23',
      denominazione: 'Acquisto di beni mobili inventariati',
      previsione_iniziale_centesimi: 84_500_000,
      consuntivo_centesimi: 77_500_000,
    },
  ];
  latest.payload.articoli = [
    {
      codice_rendiconto: 'S.2.23.1',
      denominazione: 'Acquisti',
      previsione_iniziale_centesimi: 84_500_000,
      consuntivo_centesimi: 77_500_000,
    },
  ];
  render(<SenatoDetailContent snapshot={latest} />);
  const chart = screen.getByRole('region', { name: 'Ripartizione delle spese' });
  expect(within(chart).getByText('Totale ufficiale').parentElement?.textContent).toMatch(
    /495\.369\.313,46/,
  );
  expect(within(chart).queryByText('Funzionamento', { exact: true })).toBeNull();
  const table = screen.getByRole('table', { name: 'Capitoli di spesa · 2024' });
  fireEvent.click(within(table).getByRole('button', { name: /Spese correnti/ }));
  const current = within(table).getByText('Emolumenti').closest('tr')!;
  expect(current.textContent).not.toMatch(/176\.396\.357,19/);
  fireEvent.click(within(table).getByRole('button', { name: /Spese in conto capitale/ }));
  const chapter = within(table).getByText('Acquisto di beni mobili inventariati');
  expect(chapter.closest('tr')?.textContent).toMatch(/775\.000,00/);
  const disclosure = chapter.closest('details')!;
  disclosure.open = true;
  fireEvent(disclosure, new Event('toggle'));
  const article = within(table).getByText('Acquisti').closest('tr')!;
  expect(article.textContent).toMatch(/845\.000,00/);
  expect(article.textContent).toMatch(/775\.000,00/);
});

it('uses the reconciled Senate chapter figure and keeps the printed discrepancy traceable', () => {
  const { latest } = makeOverviewData();
  const records = latest.payload.serie_annuale!.consuntivi!;
  const document = {
    ...latest.payload,
    capitoli_storici: {
      capitoli: [
        {
          esercizio: 2021,
          direzione: 'spese' as const,
          codice: '1.22',
          titolo_bilancio: 1,
          denominazione: 'Beni e materiali di consumo',
          previsione_iniziale_euro: '1405000.00',
          previsione_definitiva_euro: '1405000.00',
          consuntivo_euro: '955522.46',
          confronto_automatico_ammesso: false,
          confronto_consuntivo_riepilogo: { esito: 'discordante_o_non_interpretabile' },
        },
      ],
    },
  };
  render(
    <SenatoAnnualSeriesDetail
      year={2021}
      document={document}
      record={records[6]!}
      previous={records[5]!}
      records={records}
      limits={[]}
    />,
  );

  const details = openDisclosure('Stanziamenti, rendiconto lordo e confronti');
  const annual = details.getByRole('table', { name: 'Capitoli storici del Senato 2021' });
  fireEvent.click(within(annual).getByRole('button', { name: /Titolo I · Spese correnti/ }));
  const row = within(annual).getByRole('row', { name: /Importo riconciliato/ });
  expect(within(row).getByText(/955\.522,56/)).toBeTruthy();
  expect(within(row).queryByText(/955\.522,46/)).toBeNull();
  const disclosure = within(row).getByText('Importo riconciliato').closest('details')!;
  disclosure.open = true;
  fireEvent(disclosure, new Event('toggle'));
  expect(within(annual).getByText('Consuntivo riportato nel prospetto')).toBeTruthy();
  expect(within(annual).getByRole('link', { name: 'Relazione al rendiconto' })).toBeTruthy();
  expect(within(annual).queryByText(/sospeso \(/)).toBeNull();

  const comparison = screen.getByRole('table', { name: 'Spese a rendiconto 2020 e 2021' });
  fireEvent.click(within(comparison).getByRole('button', { name: /Spese correnti/ }));
  const comparisonRow = within(comparison).getByText('Beni e materiali di consumo');
  const comparisonDisclosure = comparisonRow.closest('details')!;
  comparisonDisclosure.open = true;
  fireEvent(comparisonDisclosure, new Event('toggle'));
  expect(within(comparison).getByText(/955\.522,46/)).toBeTruthy();
  expect(within(comparison).getByRole('link', { name: 'Riepilogo 2021' })).toBeTruthy();
});

function makeOverviewData() {
  const history: SenatoHistoryEntry[] = Array.from({ length: 10 }, (_, index) => {
    const referenceYear = 2015 + index;
    return {
      id: `snapshot-${referenceYear}`,
      referenceYear,
      contentSha256: `hash-${referenceYear}`,
      importedAt: `${referenceYear}-12-01T10:00:00Z`,
    };
  });
  const latest: SenatoSnapshot = {
    ...history.at(-1)!,
    payload: {
      esercizio: 2024,
      capitoli: { entrate: [], spese: [] },
      fonti: [{ url: 'https://senato.example/bilancio-2024.pdf' }],
      serie_annuale: {
        consuntivi: Array.from({ length: 10 }, (_, index) => ({
          esercizio: 2015 + index,
          consuntivo_spese_titoli_I_II_netto_risparmi_euro: '90.00',
          consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '100.00',
          risparmi_inclusi_nel_lordo_euro: '10.00',
          fonte_url: `https://senato.example/bilancio-${2015 + index}.pdf`,
          partite_di_giro_incluse: false,
        })),
        preventivo_2025: {
          spese_nette_euro: '110.00',
          spese_lorde_euro: '120.00',
          risparmi_previsti_euro: '10.00',
          fonte_url: 'https://senato.example/preventivo-2025.pdf',
        },
      },
      dettaglio_preventivo_2025: {},
      serie_personale: {
        fonte_url: 'https://senato.example/personale',
        serie: [{ anno: 2025, totale_pubblicato: 608 }],
      },
      serie_senatori: {
        fonte: 'https://senato.example/senatori',
        serie: [
          {
            anno: 2024,
            data: '2024-12-31',
            in_carica_totale: 204,
            senatori_a_vita_inclusi: 5,
            altri_senatori: 199,
          },
        ],
      },
    },
  };

  return { latest, history, years: [latest] };
}

describe('Senato overview follows the Camera overview structure', () => {
  it('uses the same compact people cards and a single expandable history', () => {
    const data = makeOverviewData();
    render(<SenatoOverviewContent {...data} />);

    expect(screen.getByRole('heading', { name: 'Senatori e dipendenti del Senato' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Senatori', level: 3 })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Dipendenti dell’Amministrazione', level: 3 }),
    ).toBeTruthy();
    expect(screen.getAllByText('204')).toHaveLength(2);
    expect(screen.getAllByText('608')).toHaveLength(2);
    expect(screen.getAllByText('Storico delle rilevazioni')).toHaveLength(1);
  });

  it('shows all eleven years in the shared history-table structure', () => {
    const data = makeOverviewData();
    render(<SenatoOverviewContent {...data} />);

    const table = standardHistory();
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(10);
    expect(within(table).getByRole('link', { name: 'Apri il bilancio 2025' })).toBeTruthy();
    expect(within(table).getByRole('link', { name: 'Apri il bilancio 2024' })).toBeTruthy();
    for (const year of Array.from({ length: 9 }, (_, index) => 2015 + index)) {
      expect(within(table).getByRole('link', { name: `Apri il bilancio ${year}` })).toBeTruthy();
    }
    expect(within(table).getByRole('columnheader', { name: 'Preventivato in cassa' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Effettivamente pagato' })).toBeTruthy();
    expect(
      within(table).getByRole('columnheader', { name: 'Differenza dal preventivo' }),
    ).toBeTruthy();
    const actual = within(table)
      .getByRole('link', { name: 'Apri il bilancio 2024' })
      .closest('tr')!;
    expect(within(actual).getByText(/495\.369\.313,46/)).toBeTruthy();
    expect(actual.textContent).toMatch(/79\.630\.686,54/);
    const forecast = within(table)
      .getByRole('link', { name: 'Apri il bilancio 2025' })
      .closest('tr')!;
    expect(within(forecast).getByText(/575\.000\.000,00/)).toBeTruthy();
    expect(within(forecast).getByText('Dato non disponibile')).toBeTruthy();
    expect(screen.getByText(/Bilancio interno 2026 e rendiconto 2025/)).toBeTruthy();
  });

  it('distinguishes the savings budget from a zero outturn and links to the official table', () => {
    const data = makeOverviewData();
    const { payload } = data.latest;
    const actual = payload.serie_annuale?.consuntivi?.find(({ esercizio }) => esercizio === 2017);
    if (actual) actual.risparmi_inclusi_nel_lordo_euro = '0.00';
    const summary = 'https://senato.example/consuntivo-2017.pdf#page=41';
    payload.capitoli_storici = {
      capitoli: [
        {
          esercizio: 2017,
          codice: '1.00',
          denominazione: 'Risparmi',
          direzione: 'spese',
          titolo_bilancio: 1,
          previsione_iniziale_euro: '23300000.00',
          confronto_automatico_ammesso: true,
          fonti_denominazione: [{ tipo: 'riepilogo', url: summary, pagina_pdf: 41 }],
        },
      ],
    };
    render(<SenatoOverviewContent {...data} />);
    fireEvent.click(screen.getByText('Risparmi da riversare allo Stato', { selector: 'summary' }));
    const budget = screen.getByRole('link', { name: /Stanziamento iniziale risparmi 2017/ });
    const outturn = screen.getByRole('link', { name: /Risparmi a consuntivo 2017/ });
    expect(budget.textContent).toMatch(/23\.300\.000,00/);
    expect(outturn.textContent).toMatch(/^0,00/);
    expect(budget.getAttribute('href')).toBe(summary);
    expect(outturn.getAttribute('href')).toBe(summary);
    expect(screen.queryByRole('link', { name: /Risparmi a consuntivo 2025/ })).toBeNull();
  });

  it('keeps the original archive when the 2026 forecast arrives before the 2025 statement', () => {
    const data = makeOverviewData();
    const forecast = importedSnapshot(2026, 'preventivo');
    render(
      <SenatoOverviewContent
        latest={forecast}
        history={[...data.history, forecast]}
        years={[...data.years, forecast]}
      />,
    );
    const table = standardHistory();
    expect(within(table).getByRole('link', { name: 'Apri il bilancio 2015' })).toBeTruthy();
    const row = within(table).getByRole('link', { name: 'Apri il bilancio 2026' }).closest('tr')!;
    expect(within(row).getByText(/Importato il/)).toBeTruthy();
    expect(within(row).getByText(/150,00/)).toBeTruthy();
    expect(within(row).getByText('Dato non disponibile')).toBeTruthy();
    expect(screen.getByText(/Rendiconto 2025 in attesa/)).toBeTruthy();
    expect(screen.getAllByText('608')).toHaveLength(2);
  });

  it('matches an imported statement with its own budget and leaves the next year open', () => {
    const data = makeOverviewData();
    const actual = importedSnapshot(2025, 'rendiconto');
    const forecast = importedSnapshot(2026, 'preventivo');
    render(
      <SenatoOverviewContent
        latest={forecast}
        history={[...data.history, actual, forecast]}
        years={[...data.years, actual, forecast]}
      />,
    );
    const table = standardHistory();
    const row = within(table).getByRole('link', { name: 'Apri il bilancio 2025' }).closest('tr')!;
    expect(within(row).getByText(/Importato il/)).toBeTruthy();
    expect(
      within(row).getByRole('button', { name: /Pagamenti, variazione rispetto al 2024/ }),
    ).toBeTruthy();
    expect(within(row).getByText(/100,00/)).toBeTruthy();
    expect(within(row).queryByText(/120,00/)).toBeNull();
    expect(screen.queryByText(/in attesa dei documenti ufficiali/)).toBeNull();
  });
});

function importedSnapshot(year: number, kind: 'rendiconto' | 'preventivo'): SenatoSnapshot {
  const isForecast = kind === 'preventivo';
  const url = `https://www.senato.it/service/PDF/PDFServer/BGT/${year}.pdf`;
  return {
    id: `import-${year}`,
    referenceYear: year,
    importedAt: '2026-12-08T14:00:00Z',
    contentSha256: 'a'.repeat(64),
    payload: {
      esercizio: year,
      tipo_documento: kind,
      fonti: [{ id: kind, url }],
      capitoli: {
        entrate: [],
        spese: [
          {
            tipo: 'spesa_corrente',
            codice: '1.03',
            denominazione: 'Servizi amministrativi',
            fonte: { url, pagina_pdf: 3 },
            ...(isForecast
              ? { previsione_iniziale_centesimi: 15000 }
              : { consuntivo_centesimi: 12000 }),
          },
        ],
      },
      quadrature_generali: isForecast
        ? {
            preventivo_iniziale_spese_titoli_1_2_centesimi: 15000,
            preventivo_netto_spese_titoli_1_2_centesimi: 15000,
          }
        : {
            consuntivo_spese_titoli_1_2_centesimi: 12000,
            spese_nette_risparmi_centesimi: 12000,
            somme_effettivamente_erogate_centesimi: 10000,
            accantonamenti_centesimi: 2000,
          },
    },
  };
}

it('keeps unmatched chapters outside the 2026 forecast comparison', () => {
  const actual = importedSnapshot(2025, 'rendiconto');
  const forecast = importedSnapshot(2026, 'preventivo');
  forecast.payload.capitoli.spese.push({
    tipo: 'spesa_corrente',
    codice: '1.4',
    denominazione: 'Capitolo nuovo',
    previsione_iniziale_centesimi: 500,
  });
  forecast.payload.quadrature_generali!.preventivo_netto_spese_titoli_1_2_centesimi = 15500;
  render(<SenatoImportedForecast snapshot={forecast} previous={actual} />);
  const chart = screen.getByRole('region', { name: 'Ripartizione delle spese' });
  expect(chart.parentElement?.nextElementSibling).toBe(
    screen.getByRole('region', { name: 'Quadro del preventivo 2026' }),
  );
  const details = openDisclosure('Stanziamenti lordi e confronto con il 2025');
  const table = details.getByRole('table', {
    name: 'Stanziamenti 2026 e consuntivo 2025 per capitolo',
  });
  expect(within(table).getByRole('columnheader', { name: 'Consuntivo 2025' })).toBeTruthy();
  fireEvent.click(within(table).getByRole('button', { name: /Spese correnti/ }));
  const exact = within(table).getByText('Servizi amministrativi').closest('tr')!;
  const unmatched = within(table).getByText('Capitolo nuovo').closest('tr')!;
  expect(within(exact).getByRole('button', { name: /\+25%/ })).toBeTruthy();
  expect(within(unmatched).queryByRole('button')).toBeNull();
});

describe('Senato annual aggregate detail', () => {
  it('shows official totals, only comparable annual changes, source page and missing chapter detail', () => {
    const { latest } = makeOverviewData();
    const document = {
      ...latest.payload,
      serie_senatori: {
        fonte: 'https://senato.example/senatori',
        serie: [
          {
            anno: 2016,
            data: '2016-12-31',
            in_carica_totale: 315,
            senatori_a_vita_inclusi: 6,
            altri_senatori: 309,
          },
        ],
      },
      serie_personale: {
        fonte_url: 'https://senato.example/personale',
        serie: [{ anno: 2016, totale_pubblicato: 775 }],
      },
    };
    const records: SenatoAnnualSeriesRecord[] = [
      {
        esercizio: 2015,
        consuntivo_spese_titoli_I_II_netto_risparmi_euro: '495836663.92',
        consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '512786632.03',
        risparmi_inclusi_nel_lordo_euro: '16949968.11',
        fonte_url: 'https://senato.example/consuntivo-2015.pdf',
        pagina_pdf: 37,
        partite_di_giro_incluse: false,
      },
      {
        esercizio: 2016,
        consuntivo_spese_titoli_I_II_netto_risparmi_euro: '492058195.27',
        consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '498243533.96',
        risparmi_inclusi_nel_lordo_euro: '6185338.69',
        fonte_url: 'https://senato.example/consuntivo-2016.pdf',
        pagina_pdf: 37,
        partite_di_giro_incluse: false,
      },
    ];
    render(
      <SenatoAnnualSeriesDetail
        year={2016}
        document={document}
        record={records[1]}
        previous={records[0]}
        records={records}
        limits={[]}
      />,
    );

    const chart = screen
      .getByRole('heading', { name: 'Ripartizione delle spese' })
      .closest('section')!;
    expect(within(chart).getByText(/Dati di cassa per capitolo non sufficienti/)).toBeTruthy();
    const closure = screen.getByRole('region', { name: 'Chiusura dell’esercizio 2016' });
    const net = within(closure).getByRole('heading', { name: 'Spese nette a rendiconto' });
    expect(within(net.parentElement!).getByText(/492\.058\.195,27/)).toBeTruthy();
    expect(within(closure).getByText(/59\.904\.021,50/)).toBeTruthy();
    expect(within(closure).getAllByText('Importo non separato')).toHaveLength(2);
    const split = within(closure).getByRole('region', { name: 'Come si divide la spesa netta' });
    expect(split.querySelector('[style*="width"]')).toBeNull();
    expect(screen.getAllByText('315')).toHaveLength(2);
    expect(screen.getAllByText('775')).toHaveLength(2);
    const summary = screen.getByRole('region', { name: 'Riepilogo dell’anno' });
    expect(
      within(summary).getByRole('heading', { name: 'Effettivamente pagato' }).closest('article')
        ?.textContent,
    ).toMatch(/N\/D/);
    for (const name of ['Capitoli di spesa', 'Capitoli di entrata']) {
      const section = screen.getByRole('region', { name });
      expect(within(section).getByText('Dettaglio per capitolo non disponibile.')).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Consuntivo 2016 (PDF)' }).getAttribute('href')).toBe(
      'https://senato.example/consuntivo-2016.pdf#page=37',
    );
  });

  it('renders historic chapters without unverified comparisons and marks suspended reconciliations', () => {
    const { latest } = makeOverviewData();
    const document = {
      ...latest.payload,
      capitoli_storici: {
        stato: 'revisione_interna_non_pubblicabile',
        licenza_pdf: 'non_accertata_pubblicazione_non_autorizzata',
        capitoli: [
          {
            esercizio: 2016,
            direzione: 'spese' as const,
            codice: '1.1',
            titolo_bilancio: 1,
            denominazione: 'Capitolo verificato',
            previsione_iniziale_euro: '150.00',
            previsione_definitiva_euro: '145.00',
            consuntivo_euro: '140.00',
            confronto_automatico_ammesso: true,
            confronto_consuntivo_riepilogo: {
              esito: 'uguale',
              colonne_testuali: ['150,00', '145,00', '0,00', '140,00', '5,00'],
            },
            fonte_url: 'https://senato.example/analytic.pdf#page=18',
            pagina_pdf: 18,
            note: 'Importo conservato dopo il riscontro.',
            colonne_malformate: [{ indice: 4, testo_originale: '140,,00' }],
            fonti_denominazione: [
              { url: 'https://senato.example/summary.pdf', pagina_pdf: 7, tipo: 'riepilogo' },
            ],
          },
          {
            esercizio: 2016,
            direzione: 'spese' as const,
            codice: '1.2',
            titolo_bilancio: 1,
            denominazione: 'Capitolo sospeso',
            previsione_iniziale_euro: '200.00',
            previsione_definitiva_euro: '190.00',
            consuntivo_euro: '175.00',
            confronto_automatico_ammesso: false,
            confronto_consuntivo_riepilogo: {
              esito: 'discordante_o_non_interpretabile',
              valore_euro: '180.00',
            },
            fonte_url: 'https://senato.example/analytic.pdf',
            pagina_pdf: 19,
          },
        ],
        esercizi: [
          { esercizio: 2016, copertura: { confronti_automatici_ammessi: 59, sospesi: 4 } },
        ],
      },
    };
    const records: SenatoAnnualSeriesRecord[] = [
      {
        esercizio: 2015,
        consuntivo_spese_titoli_I_II_netto_risparmi_euro: '490.00',
        consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '500.00',
        risparmi_inclusi_nel_lordo_euro: '10.00',
      },
      {
        esercizio: 2016,
        consuntivo_spese_titoli_I_II_netto_risparmi_euro: '480.00',
        consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '490.00',
        risparmi_inclusi_nel_lordo_euro: '10.00',
      },
    ];
    render(
      <SenatoAnnualSeriesDetail
        year={2016}
        document={document}
        record={records[1]!}
        previous={records[0]!}
        records={records}
        limits={[]}
      />,
    );

    expect(screen.queryByText(/i PDF storici non sono autorizzati/)).toBeNull();
    const details = openDisclosure('Stanziamenti, rendiconto lordo e confronti');
    expect(details.getByText(/Verifica dei documenti originali/)).toBeTruthy();
    const chart = screen
      .getByRole('heading', { name: 'Ripartizione delle spese' })
      .closest('section')!;
    expect(chart.parentElement?.nextElementSibling).toBe(
      screen.getByRole('region', { name: 'Chiusura dell’esercizio 2016' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Consuntivo 2016 e confronto con il 2015' }),
    ).toBeTruthy();
    const annual = screen.getByRole('table', { name: 'Capitoli storici del Senato 2016' });
    const comparison = screen.getByRole('table', { name: 'Spese a rendiconto 2015 e 2016' });
    expect(within(annual).getByRole('columnheader', { name: 'Scostamento' })).toBeTruthy();
    expect(within(comparison).getByRole('columnheader', { name: 'Scostamento' })).toBeTruthy();
    fireEvent.click(within(annual).getByRole('button', { name: /Titolo I · Spese correnti/ }));
    expect(within(annual).getByText('Confronto sospeso')).toBeTruthy();
    expect(within(annual).getByText(/−6,67%|-6,67%/)).toBeTruthy();
    const disclosure = within(annual)
      .getByText('Capitolo verificato', { selector: 'summary span' })
      .closest('details')!;
    disclosure.open = true;
    fireEvent(disclosure, new Event('toggle'));
    expect(screen.getByText('Previsione iniziale riportata')).toBeTruthy();
    expect(screen.getByText('Previsione definitiva riportata').closest('tr')).toBeTruthy();
    expect(screen.getByText(/Importo conservato dopo il riscontro/)).toBeTruthy();
    expect(screen.getByText(/140,,00/)).toBeTruthy();
    expect(disclosure.querySelector('a')?.getAttribute('href')).toBe(
      'https://senato.example/analytic.pdf#page=18',
    );
    expect(screen.getByRole('link', { name: 'Riepilogo' }).getAttribute('href')).toBe(
      'https://senato.example/summary.pdf#page=7',
    );
  });
});
