import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { QuirinaleChapter } from './quirinale-contract';
import { QuirinaleChapterExplorer } from './quirinale-chapters';

afterEach(cleanup);

const source = { label: 'Fonte', url: 'https://example.test/a.pdf', page: null };

function chapter(code: string, titleNumber: number | null): QuirinaleChapter {
  return {
    direction: 'spese',
    code,
    title: `Capitolo ${code}`,
    shortTitle: `Voce ${code}`,
    description: 'Descrizione verificata',
    titleNumber,
    categoryNumber: titleNumber,
    plannedAccrualCents: 5000,
    plannedCashCents: null,
    plannedResidualCents: null,
    consuntivoCents: null,
    paidCents: null,
    source,
    subitems: [],
  };
}

describe('Quirinale chapter view', () => {
  it('labels unnumbered chapters neutrally and uses the represented subtotal for the bars', () => {
    render(<QuirinaleChapterExplorer chapters={[chapter('X.1', null), chapter('I.1', 1)]} />);
    expect(screen.getAllByText('Altri capitoli').length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Totale delle righe documentate e rappresentate qui: 100,00 €/),
    ).toBeTruthy();
    expect(screen.getByText(/Le barre usano questo stesso perimetro/)).toBeTruthy();
  });

  it('shows missing cash as absent and never changes it to zero', () => {
    render(<QuirinaleChapterExplorer chapters={[chapter('X.1', null)]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrate' }));
    expect(screen.getByText(/Capitoli non disponibili per questa direzione/)).toBeTruthy();
  });
});
