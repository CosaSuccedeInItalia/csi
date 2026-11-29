import { render, screen } from '@testing-library/react';
import { usePathname, useSearchParams } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FlowlyShell } from './flowly-shell';

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
}));

describe('FlowlyShell', () => {
  beforeEach(() => {
    vi.mocked(usePathname).mockReturnValue('/comuni/015146');
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);
  });

  it('keeps the map and its feed inside the shared Flowly shell', () => {
    const { container } = render(
      <FlowlyShell>
        <section aria-label="Mappa e Feed Milano">Contenuto della mappa</section>
      </FlowlyShell>,
    );

    const shell = container.querySelector('.flowly-shell');
    expect(shell).not.toBeNull();
    expect(screen.getByRole('complementary', { name: 'Navigazione principale' })).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Sezione Comuni' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Mappa' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('main')).toHaveClass('flowly-content--map');
    expect(screen.getByRole('main').parentElement).toHaveClass('flowly-main-surface');
    expect(screen.getByText('Contenuto della mappa')).toBeVisible();
  });

  it('preserves the active directory query on both the Elenco tab and rail link', () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('q=Milano') as never);

    render(
      <FlowlyShell>
        <section>Dettaglio comune</section>
      </FlowlyShell>,
    );

    expect(screen.getByRole('link', { name: 'Elenco' })).toHaveAttribute(
      'href',
      '/comuni?q=Milano',
    );
    expect(screen.getByRole('link', { name: 'Elenco comuni' })).toHaveAttribute(
      'href',
      '/comuni?q=Milano',
    );
  });
});
