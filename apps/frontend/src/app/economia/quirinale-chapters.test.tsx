import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { QuirinaleChapter, QuirinaleOutsideChapterItem } from './quirinale-contract';
import { QuirinaleChapterGrid } from './quirinale-chapters';

afterEach(cleanup);

const source = { label: 'Fonte', url: 'https://example.test/a.pdf', page: null };

function chapter(
  code: string,
  titleNumber: number | null,
  categoryNumber: number | null = titleNumber,
): QuirinaleChapter {
  return {
    direction: 'spese',
    code,
    title: `Denominazione completa ${code}`,
    shortTitle: `Voce ${code}`,
    description: 'Descrizione documentata',
    titleNumber,
    categoryNumber,
    plannedAccrualCents: 5000,
    plannedCashCents: null,
    plannedResidualCents: 0,
    consuntivoCents: null,
    paidCents: null,
    source,
    subitems: [
      {
        title: '',
        evidence: 'Lettura diretta',
        plannedAccrualCents: 0,
        plannedCashCents: null,
        plannedResidualCents: 0,
        source,
      },
    ],
  };
}

describe('Quirinale chapter grid', () => {
  it('uses the shared collapsed chapter groups and standard cash columns', async () => {
    render(
      <QuirinaleChapterGrid direction="spese" year={2026} chapters={[chapter('X.1', null)]} />,
    );

    expect(screen.getByRole('heading', { name: 'Capitoli di spesa' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Previsione iniziale di cassa' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Pagamenti effettivi' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Scostamento' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Spese · Altri capitoli/ }).getAttribute('aria-expanded'),
    ).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /Spese · Altri capitoli/ }));
    await waitFor(() => {
      expect(screen.getByText('Voce X.1')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Voce X.1'));
    expect(screen.getByRole('button', { name: 'Spiegazione di Voce X.1' })).toBeTruthy();
  });

  it('shows blank subitem names neutrally and preserves evidence, sources, zeros and missing amounts', async () => {
    render(<QuirinaleChapterGrid direction="spese" year={2026} chapters={[chapter('X.1', 1)]} />);
    fireEvent.click(screen.getByRole('button', { name: /Spese correnti/ }));
    await waitFor(() => expect(screen.getByText('Voce X.1')).toBeTruthy());
    fireEvent.click(screen.getByText('Voce X.1'));

    expect(await screen.findByText('Sottovoce senza denominazione nella fonte')).toBeTruthy();
    expect(await screen.findByText(/Evidenza della sottovoce: Lettura diretta/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Fonte della sottovoce/ }).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText(/0,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('states when an expanded chapter has no available subitems', async () => {
    render(
      <QuirinaleChapterGrid
        direction="spese"
        year={2026}
        chapters={[{ ...chapter('X.2', 1), subitems: [] }]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Spese correnti/ }));
    await waitFor(() => expect(screen.getByText('Voce X.2')).toBeTruthy());
    fireEvent.click(screen.getByText('Voce X.2'));
    expect(await screen.findByText('Sottovoci non disponibili.')).toBeTruthy();
  });

  it('keeps documented extra-budget items outside chapter groups with cash and residual values', async () => {
    const extra: QuirinaleOutsideChapterItem = {
      direction: 'spese',
      title: 'Posta di cassa iniziale',
      amountCents: 10000,
      plannedCashCents: 9000,
      plannedResidualCents: null,
      source,
    };
    render(
      <QuirinaleChapterGrid
        direction="spese"
        year={2026}
        chapters={[]}
        outsideChapterItems={[extra]}
      />,
    );
    expect(screen.getByRole('button', { name: /Poste documentate fuori capitolo/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Poste documentate fuori capitolo/ }));
    await waitFor(() => expect(screen.getByText('Posta di cassa iniziale')).toBeTruthy());
    expect(screen.getByText('Fuori capitolo')).toBeTruthy();
  });

  it('keeps cash-only out-of-chapter items missing in competence instead of rendering zero', async () => {
    const extra: QuirinaleOutsideChapterItem = {
      direction: 'spese',
      title: 'Fondo iniziale di cassa',
      amountCents: null,
      plannedCashCents: 50000,
      plannedResidualCents: null,
      source,
    };
    render(
      <QuirinaleChapterGrid
        direction="spese"
        year={2017}
        chapters={[]}
        outsideChapterItems={[extra]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Poste documentate fuori capitolo/ }));
    await waitFor(() => expect(screen.getByText('Fondo iniziale di cassa')).toBeTruthy());
    fireEvent.click(screen.getByText('Fondo iniziale di cassa'));
    expect(await screen.findByText(/Competenza prevista —/)).toBeTruthy();
    expect(screen.getAllByText(/500,00/).length).toBeGreaterThan(0);
    expect(screen.queryByText('0,00 €')).toBeNull();
  });
});
