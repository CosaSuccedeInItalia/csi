import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AnnualVariation, BudgetGapVariation } from './annual-variation';
import { SpendingChart } from './spending-chart';

afterEach(cleanup);

it('bases the share and the total on the official amount when chapter coverage is partial', () => {
  render(
    <SpendingChart
      items={[{ code: '1.1', name: 'Personale', title: 'I', amount: 31800 }]}
      priorItems={[{ code: '1.1', name: 'Personale', title: 'I', amount: 48800 }]}
      officialTotal={48800}
      forecast={false}
      year={2023}
    />,
  );
  expect(screen.getByText('Totale ufficiale')).toBeInTheDocument();
  expect(screen.getByText(/Quota senza dettaglio verificato/)).toBeInTheDocument();
  expect(screen.getByText(/copre il 65,16% del totale ufficiale/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Funzionamento, variazione/ })).toBeNull();
});

it('distinguishes a missing amount, a zero reference and an unchanged amount', () => {
  const { rerender } = render(
    <AnnualVariation year={2025} label="Spesa" previous={null} current={0} />,
  );
  expect(screen.getByText('N/D')).toHaveAccessibleName('Dato non disponibile');
  rerender(<AnnualVariation year={2025} label="Spesa" previous={0} current={100} />);
  expect(screen.getByRole('button', { name: /non calcolabile su base zero/ })).toHaveTextContent(
    'n.c.',
  );
  rerender(<AnnualVariation year={2025} label="Spesa" previous={100} current={100} />);
  expect(screen.getByRole('button', { name: /0%/ })).toHaveTextContent('0%');
});

it('compares the size of the gap even when spending crosses the budget', () => {
  render(<BudgetGapVariation year={2025} current={-12000} previous={10000} />);
  const badge = screen.getByRole('button', { name: /Distanza dal preventivo/ });
  expect(badge).toHaveTextContent('+20%');
  expect(badge).toHaveClass('text-muted-foreground');
  expect(screen.getByText('Divario più ampio')).toBeInTheDocument();
});
