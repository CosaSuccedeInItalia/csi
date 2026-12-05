import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BudgetFlowCard } from './budget-flow-card';
import { budgetDifference, StandardBudgetHistory, undisclosed } from './standard-budget';

afterEach(cleanup);

describe('common institutional cash basis', () => {
  it('does not turn a missing amount into zero or mask a negative forecast cash flow', () => {
    expect(budgetDifference(0, 0)).toBe(0);
    expect(budgetDifference(4, null)).toBeNull();
    expect(budgetDifference(null, 4)).toBeNull();
    render(
      <BudgetFlowCard
        forecast={{ income: { cents: 25065420000 }, spending: { cents: 30914444900 } }}
        actual={{ income: undisclosed, spending: undisclosed }}
      />,
    );
    expect(screen.getByText(/-58\.490\.249,00/)).toBeTruthy();
    expect(screen.getAllByText('Dato non disponibile')).toHaveLength(3);
    expect(screen.queryByText('In pareggio')).toBeNull();
  });

  it('separates deviation from forecast from missing payment data in the historical table', () => {
    render(
      <StandardBudgetHistory
        rows={[
          { year: 2026, plannedSpending: { cents: 10000 }, paid: undisclosed },
          { year: 2025, plannedSpending: { cents: 10000 }, paid: { cents: 8000 } },
        ]}
      />,
    );
    expect(screen.getByText('Dato non disponibile')).toBeTruthy();
    expect(screen.getByText(/-20,00/)).toBeTruthy();
    expect(screen.getAllByText('N/D').length).toBeGreaterThan(0);
  });
});
