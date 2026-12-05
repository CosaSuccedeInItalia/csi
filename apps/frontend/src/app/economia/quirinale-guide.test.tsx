import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { QuirinaleGuide, quirinaleSourceHref } from './quirinale-guide';

describe('Quirinale sources guide', () => {
  it('links to the cited PDF page even when the source URL has no page fragment', () => {
    const url = 'https://www.quirinale.it/allegati_statici/bilancio_archivio/bilancio_2024.pdf';
    const source = { label: 'Cassa prevista spese', url, page: 11 };

    expect(quirinaleSourceHref(source)).toBe(`${url}#page=11`);
    expect(quirinaleSourceHref({ ...source, page: null })).toBe(url);
  });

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
