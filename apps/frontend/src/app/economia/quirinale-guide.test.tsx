import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { QuirinaleGuide } from './quirinale-guide';

describe('Quirinale sources guide', () => {
  it('uses the institutional catalog and omits the Camera-only comparison guide', () => {
    render(
      <QuirinaleGuide
        importedAt="2026-12-05T10:00:00Z"
        sources={[
          {
            label: 'Archivio ufficiale',
            url: 'https://www.quirinale.it/it/pagine/archivio-bilanci-10',
            page: null,
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guida e fonti' }));
    expect(screen.getByRole('link', { name: /Archivio ufficiale/ })).toBeTruthy();
    expect(screen.queryByText('Scostamenti e risparmi')).toBeNull();
  });
});
