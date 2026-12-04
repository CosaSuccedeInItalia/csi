import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SenatoHistoryEntry, SenatoSnapshot } from './senato-data';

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

import { SenatoOverviewContent } from './senato-views';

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
    expect(
      within(table).queryByRole('link', { name: 'Apri il bilancio del Senato 2023' }),
    ).toBeNull();
    expect(within(table).getByRole('columnheader', { name: /Spese nette/ })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: /Spese lorde/ })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: /Risparmi inclusi/ })).toBeTruthy();
    expect(within(table).getAllByLabelText(/Partite di giro/).length).toBeGreaterThan(0);
  });
});
