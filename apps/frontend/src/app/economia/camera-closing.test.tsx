import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { CameraClosing } from './camera-closing';
import type { BudgetYear } from './camera-data';
import history from './camera-storico.json';

vi.mock('server-only', () => ({}));

afterEach(cleanup);

const entry: BudgetYear = history.find(({ anno }) => anno === 2025)!;

it('shows the accounting bridge and cash change from the selected year', () => {
  render(<CameraClosing entry={entry} />);
  const surplus = screen.getByRole('region', { name: 'Avanzo di amministrazione finale' });
  expect(within(surplus).getByText(/496\.700\.139,72/)).toBeInTheDocument();
  expect(within(surplus).getByText(/^-41\.193,72/)).toBeInTheDocument();
  expect(within(surplus).getByRole('link', { name: /pagina 10/ })).toHaveAttribute(
    'href',
    entry.fonteConsuntivo + '#page=10',
  );
  expect(screen.getByText(/^\+95\.680\.478,48/)).toBeInTheDocument();
  expect(screen.getByText(/^\+95\.869\.729,80/)).toBeInTheDocument();
  expect(screen.getByText(/^-189\.251,32/)).toBeInTheDocument();
  expect(screen.queryByText('Differenza fra i prospetti')).toBeNull();
  const payable = screen.getByRole('region', { name: 'Da pagare' });
  expect(within(payable).getByText(/99\.217\.686,42/)).toBeInTheDocument();
  expect(within(payable).getByText(/340\.744\.112,01/)).toBeInTheDocument();
  const receivable = screen.getByRole('region', { name: 'Da incassare' });
  expect(within(receivable).getByText(/41\.235\.778,84/)).toBeInTheDocument();
  expect(within(receivable).getByText(/11\.923\.213,85/)).toBeInTheDocument();
});

it('reconciles 2024 with the published payments total when the detailed figures differ', () => {
  const prior = history.find(({ anno }) => anno === 2024)!;
  render(<CameraClosing entry={prior} />);
  const cash = screen.getByRole('region', { name: 'Fondo di cassa a fine anno' });
  expect(within(cash).getByText(/differisce dalla somma dei capitoli/)).toHaveTextContent('0,40');
  expect(within(cash).getByRole('link', { name: /pagina 53/ })).toHaveAttribute(
    'href',
    prior.fonteConsuntivo + '#page=53',
  );
  expect(within(cash).getByRole('link', { name: /pagina 55/ })).toBeVisible();
  expect(within(cash).getByText(/\+82\.891\.540,01/)).toBeVisible();
  expect(within(cash).queryByText('Differenza fra i prospetti')).toBeNull();
});

it('keeps the previous-year amount unavailable when the breakdown does not add up', () => {
  render(
    <CameraClosing
      entry={{
        ...entry,
        chiusura: { ...entry.chiusura, residuiPassiviNuovi: 12000, residuiPassiviFinali: 10000 },
      }}
    />,
  );
  const payable = screen.getByRole('region', { name: 'Da pagare' });
  expect(within(payable).getByText('Dato non disponibile')).toBeInTheDocument();
  expect(payable.querySelector('[style*="width"]')).toBeNull();
});

it('keeps the existing forecast panel when there is no final account', () => {
  const forecast = history.find(({ anno }) => anno === 2026)!;
  render(<CameraClosing entry={forecast} />);
  expect(
    screen.getByRole('heading', { name: 'Da quali risorse parte il preventivo' }),
  ).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Da pagare' })).toBeNull();
});
