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
  BudgetPeopleCard: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <article>
      <h3>{title}</h3>
      {children}
    </article>
  ),
}));

import { SenatoAnnualSeriesDetail, SenatoOverviewContent } from './senato-views';

afterEach(cleanup);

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

    const table = screen.getByRole('table', {
      name: 'Serie annuale del bilancio del Senato dal 2015 al 2025',
    });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(10);
    expect(
      within(table).getByRole('link', { name: 'Apri il bilancio del Senato 2025' }),
    ).toBeTruthy();
    expect(
      within(table).getByRole('link', { name: 'Apri il bilancio del Senato 2024' }),
    ).toBeTruthy();
    for (const year of Array.from({ length: 9 }, (_, index) => 2015 + index)) {
      expect(
        within(table).getByRole('link', { name: `Apri il bilancio del Senato ${year}` }),
      ).toBeTruthy();
    }
    expect(within(table).getByRole('columnheader', { name: /Spese nette/ })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: /Spese lorde/ })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: /Risparmi inclusi/ })).toBeTruthy();
    expect(within(table).getAllByLabelText(/Partite di giro/).length).toBeGreaterThan(0);
  });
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

    expect(screen.getByText('Spese nette · titoli I–II')).toBeTruthy();
    expect(screen.getByText(/492\.058\.195,27/)).toBeTruthy();
    expect(screen.getAllByText('315')).toHaveLength(2);
    expect(screen.getAllByText('775')).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: /Spese nette, variazione rispetto al 2015/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Dettaglio per capitolo non disponibile' }),
    ).toBeTruthy();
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
            confronto_consuntivo_riepilogo: { esito: 'uguale' },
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

    expect(
      screen.getByText(
        /Anteprima interna: i PDF storici non sono autorizzati per la pubblicazione/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        '59 consuntivi riscontrati · 4 confronti sospesi. Le sottovoci candidate sono escluse.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Scostamento' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Titolo I · Spese correnti/ }));
    expect(screen.getByText('Confronto sospeso')).toBeTruthy();
    const disclosure = screen.getAllByText('Dettagli')[0]!.closest('details')!;
    disclosure.open = true;
    fireEvent(disclosure, new Event('toggle'));
    expect(screen.getByText('Previsione iniziale · non verificata')).toBeTruthy();
    expect(screen.getByText('Previsione definitiva · non verificata')).toBeTruthy();
    expect(screen.getByText(/Importo conservato dopo il riscontro/)).toBeTruthy();
    expect(screen.getByText(/140,,00/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Prospetto analitico' }).getAttribute('href')).toBe(
      'https://senato.example/analytic.pdf#page=18',
    );
    expect(screen.getByRole('link', { name: 'Riepilogo' }).getAttribute('href')).toBe(
      'https://senato.example/summary.pdf#page=7',
    );
  });
});
