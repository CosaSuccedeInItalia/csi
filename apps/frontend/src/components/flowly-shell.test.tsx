import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pathname = vi.hoisted(() => ({ value: '/economia/senato' }));

vi.mock('next/navigation', () => ({
  usePathname: () => pathname.value,
}));

import { FlowlyShell } from './flowly-shell';

afterEach(() => {
  cleanup();
});

function renderAt(path: string) {
  pathname.value = path;
  return render(<FlowlyShell showBudget>Senato</FlowlyShell>);
}

describe('Flowly economy navigation', () => {
  it('marks only Senato current on its overview and keeps the economy rail active', () => {
    renderAt('/economia/senato');
    const section = screen.getByRole('navigation', { name: 'Sezione Bilanci di Camera e Senato' });
    expect(within(section).getByRole('link', { name: 'Senato' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(section.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: 'Bilanci di Camera e Senato' }).getAttribute('data-active'),
    ).toBe('true');
    expect(
      screen.getByRole('link', { name: 'Bilanci di Camera e Senato' }).getAttribute('aria-current'),
    ).toBeNull();
  });

  it('shows the Quirinale tab only when its runtime preview is enabled', () => {
    pathname.value = '/economia/quirinale';
    const { rerender } = render(<FlowlyShell showBudget>content</FlowlyShell>);
    const section = screen.getByRole('navigation', { name: 'Sezione Bilanci di Camera e Senato' });
    expect(within(section).queryByRole('link', { name: 'Quirinale' })).toBeNull();
    rerender(
      <FlowlyShell showBudget showQuirinale>
        content
      </FlowlyShell>,
    );
    const enabledSection = screen.getByRole('navigation', {
      name: 'Sezione Bilanci di Camera, Senato e Quirinale',
    });
    expect(
      within(enabledSection).getByRole('link', { name: 'Quirinale' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(enabledSection.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(screen.getByText('Bilancio del Quirinale')).toBeTruthy();
  });

  it('marks the Quirinale section as the current location on annual detail routes', () => {
    pathname.value = '/economia/quirinale/2024';
    render(
      <FlowlyShell showBudget showQuirinale>
        content
      </FlowlyShell>,
    );
    const section = screen.getByRole('navigation', {
      name: 'Sezione Bilanci di Camera, Senato e Quirinale',
    });
    expect(
      within(section).getByRole('link', { name: 'Quirinale' }).getAttribute('aria-current'),
    ).toBe('location');
    expect(section.querySelectorAll('[aria-current]')).toHaveLength(1);
  });

  it.each([
    ['/economia/senato/2024', 'Senato'],
    ['/economia/2025', 'Camera'],
  ])('keeps only the institution tabs on %s and activates %s', (path, active) => {
    renderAt(path);
    const section = screen.getByRole('navigation', { name: 'Sezione Bilanci di Camera e Senato' });
    const tabs = within(section).getAllByRole('link');
    expect(tabs.map((link) => link.textContent)).toEqual(['Camera', 'Senato']);
    expect(section.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(within(section).getByRole('link', { name: active }).getAttribute('aria-current')).toBe(
      'location',
    );
  });

  it('keeps the existing Camera route and current tab', () => {
    renderAt('/economia');
    const section = screen.getByRole('navigation', { name: 'Sezione Bilanci di Camera e Senato' });
    expect(within(section).getByRole('link', { name: 'Camera' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(section.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(screen.getByText('Bilancio della Camera')).toBeTruthy();
  });
});
