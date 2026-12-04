import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ChapterGrid } from './chapter-grid';

afterEach(cleanup);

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
