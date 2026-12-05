import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ChapterDisclosure, ChapterGrid } from './chapter-grid';

afterEach(cleanup);

it('keeps the published forecast on the group row without inventing a variance', () => {
  render(
    <ChapterGrid
      year={2026}
      beforeLabel="Previsione iniziale di cassa"
      afterLabel="Pagamenti effettivi"
      requireCompleteGroup
      showComparableSubtotal
      groups={[
        {
          id: 'corrente',
          label: 'Spese correnti',
          rows: [
            {
              code: '10',
              label: 'Stipendi',
              anchor: 'stipendi',
              before: 150,
              after: null,
              content: 'Stipendi',
            },
          ],
        },
        {
          id: 'capitale',
          label: 'Spese in conto capitale',
          publishedBefore: 250,
          rows: [
            {
              code: '30',
              label: 'Investimenti',
              anchor: 'investimenti',
              before: null,
              after: null,
              content: 'Investimenti',
            },
          ],
        },
      ]}
    />,
  );
  const amounts = (label: RegExp) =>
    Array.from(
      screen.getByRole('button', { name: label }).closest('tr')!.querySelectorAll('td'),
    ).map((cell) => cell.textContent);
  expect(amounts(/Spese correnti/)).toEqual([
    'N/D',
    expect.stringContaining('150,00'),
    'N/D',
    'N/D',
  ]);
  expect(amounts(/Spese in conto capitale/)).toEqual([
    'N/D',
    expect.stringContaining('250,00'),
    'N/D',
    'N/D',
  ]);
});

it('allows a verified comparison of group totals when chapter payments are unavailable', () => {
  render(
    <ChapterGrid
      year={2024}
      beforeLabel="Previsione iniziale di cassa"
      afterLabel="Pagamenti effettivi"
      requireCompleteGroup
      showComparableSubtotal
      groups={[
        {
          id: 'corrente',
          label: 'Spese correnti',
          publishedBefore: 100,
          publishedAfter: 80,
          rows: [
            {
              code: '10',
              label: 'Stipendi',
              anchor: 'stipendi',
              before: 100,
              after: null,
              content: 'Stipendi',
            },
          ],
        },
      ]}
    />,
  );
  expect(screen.getByText(/^-20,00/)).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Stipendi' } });
  expect(screen.queryByText(/^-20,00/)).toBeNull();
});

describe('ChapterGrid single-value mode', () => {
  it('renders forecast values without comparison columns or deviation filters', () => {
    render(
      <ChapterGrid
        year={2025}
        beforeLabel=""
        afterLabel="Previsione iniziale"
        singleValueLabel="Previsione iniziale"
        groups={[
          {
            id: 'articoli',
            label: 'Articoli del preventivo',
            rows: [
              {
                code: 'A.1',
                anchor: 'senato-2025-articolo-A-1',
                label: 'Spese di funzionamento',
                before: null,
                after: 1250,
                content: <span>Spese di funzionamento</span>,
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Previsione iniziale' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Rapporto al riferimento' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Scostamento' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Filtra per scostamento' })).toBeNull();
    expect(screen.getByText(/1250,00/)).toBeTruthy();
  });
});

it('uses a definitive group reference even if a chapter has no initial forecast', () => {
  render(
    <ChapterGrid
      year={2024}
      beforeLabel="Previsione"
      afterLabel="Consuntivo"
      requireCompleteGroup
      showComparableSubtotal
      groups={[
        {
          id: 'corrente',
          label: 'Spese correnti',
          rows: [
            {
              code: '1.1',
              anchor: 'chapter-1-1',
              label: 'Emolumenti',
              before: 150,
              after: 100,
              groupReference: { amount: 125, label: 'Definitiva' },
              content: <span>Emolumenti</span>,
            },
            {
              code: '1.21',
              anchor: 'chapter-1-21',
              label: 'Capitolo soppresso',
              before: null,
              after: 0,
              groupReference: { amount: 0, label: 'Definitiva' },
              content: <span>Capitolo soppresso</span>,
            },
          ],
        },
      ]}
    />,
  );
  expect(screen.getByText('Definitiva')).toBeTruthy();
  expect(screen.getByText(/125,00/)).toBeTruthy();
  expect(screen.getByText(/^-25,00/)).toBeTruthy();
});

it('colors higher revenue green and higher spending red at each level', () => {
  render(
    <ChapterGrid
      year={2024}
      beforeLabel="Previsione"
      afterLabel="Consuntivo"
      groups={[
        {
          id: 'entrate',
          label: 'Entrate',
          income: true,
          rows: [
            {
              code: 'E.1',
              anchor: 'entrata-1',
              label: 'Trasferimenti',
              before: 100,
              after: 120,
              content: (
                <ChapterDisclosure>
                  <summary>Trasferimenti</summary>
                </ChapterDisclosure>
              ),
              breakdown: {
                label: 'Sottovoci',
                items: [{ name: 'Contributi', before: 50, after: 40, description: 'Contributi' }],
              },
            },
          ],
        },
        {
          id: 'spese',
          label: 'Spese',
          rows: [
            {
              code: 'S.1',
              anchor: 'spesa-1',
              label: 'Servizi',
              before: 100,
              after: 120,
              content: <span>Servizi</span>,
            },
          ],
        },
      ]}
    />,
  );

  const income = screen.getByRole('button', { name: /Entrate/ });
  const spending = screen.getByRole('button', { name: /Spese/ });
  expect(income.closest('tr')?.lastElementChild?.className).toContain('bg-emerald-500/10');
  expect(spending.closest('tr')?.lastElementChild?.className).toContain('bg-red-500/10');
  fireEvent.click(income);
  fireEvent.click(spending);
  expect(screen.getByRole('button', { name: /Trasferimenti, variazione/ }).className).toContain(
    'border-green-500/30',
  );
  expect(screen.getByRole('button', { name: /Servizi, variazione/ }).className).toContain(
    'border-red-500/30',
  );

  const disclosure = screen.getByText('Trasferimenti').closest('details')!;
  disclosure.open = true;
  fireEvent(disclosure, new Event('toggle'));
  const article = screen.getByRole('row', { name: /Contributi/ });
  expect(
    within(article).getByRole('button', { name: /Contributi, variazione/ }).className,
  ).toContain('border-red-500/30');
});
