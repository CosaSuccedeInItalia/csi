'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';

const iconPaths = {
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-5v4h5',
  log: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
  sun: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36 6.36-1.42-1.42M7.05 7.05 5.64 5.64m12.72 0-1.42 1.41M7.05 16.95l-1.41 1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z',
  system: 'M3 4h18v13H3zM8 21h8m-4-4v4',
} as const;

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

type ThemeChoice = 'system' | 'light' | 'dark';
const themeEventName = 'csi-theme-change';

function readThemePreference(): ThemeChoice {
  const storedTheme = window.localStorage.getItem('csi-theme');
  return storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system'
    ? storedTheme
    : 'system';
}

function subscribeThemePreference(onChange: () => void) {
  window.addEventListener(themeEventName, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(themeEventName, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function useThemePreference() {
  return useSyncExternalStore(subscribeThemePreference, readThemePreference, () => 'system');
}

function ThemeControl() {
  const theme = useThemePreference();

  function selectTheme(nextTheme: ThemeChoice) {
    window.localStorage.setItem('csi-theme', nextTheme);
    window.dispatchEvent(new Event(themeEventName));
  }

  return (
    <div className="flowly-theme-control" role="group" aria-label="Tema">
      {(['system', 'light', 'dark'] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          className="flowly-theme-button"
          aria-label={`Tema ${choice === 'system' ? 'di sistema' : choice === 'light' ? 'chiaro' : 'scuro'}`}
          aria-pressed={theme === choice}
          title={`Tema ${choice === 'system' ? 'di sistema' : choice === 'light' ? 'chiaro' : 'scuro'}`}
          onClick={() => selectTheme(choice)}
        >
          <Icon name={choice === 'system' ? 'system' : choice === 'light' ? 'sun' : 'moon'} />
        </button>
      ))}
    </div>
  );
}

export function FlowlyShell({
  children,
  showBudget = false,
  showQuirinale = false,
}: {
  children: ReactNode;
  showBudget?: boolean;
  showQuirinale?: boolean;
}) {
  const pathname = usePathname();
  const theme = useThemePreference();
  const destinations = [
    { href: '/', label: 'Home', icon: 'home' },
    ...(showBudget
      ? [
          {
            href: '/economia',
            label: showQuirinale
              ? 'Bilanci di Camera, Senato e Quirinale'
              : 'Bilanci di Camera e Senato',
            icon: 'wallet',
          } as const,
        ]
      : []),
    { href: '/stato', label: 'Stato dei servizi', icon: 'pulse' },
    { href: '/changelog', label: 'Changelog', icon: 'log' },
  ] as const;
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const senateHref = '/economia/senato';
  const quirinaleHref = '/economia/quirinale';
  const senateActive = isActive(senateHref);
  const quirinaleActive = isActive(quirinaleHref);
  const activeSection = destinations.find(({ href }) => isActive(href));
  const activeTitle =
    activeSection?.href === '/'
      ? 'CosaSuccedeInItalia'
      : activeSection?.href === '/economia'
        ? quirinaleActive
          ? 'Bilancio del Quirinale'
          : senateActive
            ? 'Bilancio del Senato'
            : 'Bilancio della Camera'
        : (activeSection?.label ?? 'CosaSuccedeInItalia');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="flowly-shell">
      <aside className="flowly-rail" aria-label="Navigazione principale">
        <Link
          className="flowly-brand flowly-rail-link"
          href="/"
          aria-label="CosaSuccedeInItalia, pagina iniziale"
          data-tooltip="CosaSuccedeInItalia"
        >
          <span aria-hidden="true">CSI</span>
        </Link>
        <nav className="flowly-rail-nav" aria-label="Accesso rapido">
          {destinations.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              className="flowly-rail-link"
              aria-label={label}
              aria-current={pathname === href && href !== '/economia' ? 'page' : undefined}
              data-active={isActive(href) ? 'true' : undefined}
              data-tooltip={label}
            >
              <Icon name={icon} />
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flowly-main-surface">
        <header className="flowly-topbar">
          <div className="flowly-section-title">
            <span className="flowly-section-mark" aria-hidden="true" />
            <span>{activeTitle}</span>
          </div>
          <div className="flowly-topbar-actions">
            <ThemeControl />
          </div>
        </header>

        {activeSection && (
          <nav className="flowly-page-tabs" aria-label={`Sezione ${activeSection.label}`}>
            {activeSection.href === '/economia' ? (
              <>
                <Link
                  href="/economia"
                  aria-current={
                    senateActive || quirinaleActive
                      ? undefined
                      : pathname === '/economia'
                        ? 'page'
                        : 'location'
                  }
                >
                  Camera
                </Link>
                <Link
                  href={senateHref}
                  aria-current={
                    senateActive ? (pathname === senateHref ? 'page' : 'location') : undefined
                  }
                >
                  Senato
                </Link>
                {showQuirinale && (
                  <Link
                    href={quirinaleHref}
                    aria-current={
                      quirinaleActive
                        ? pathname === quirinaleHref
                          ? 'page'
                          : 'location'
                        : undefined
                    }
                  >
                    Quirinale
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={activeSection.href}
                aria-current={pathname === activeSection.href ? 'page' : undefined}
              >
                {activeSection.href === '/changelog' ? 'Versioni' : 'Panoramica'}
              </Link>
            )}
          </nav>
        )}

        <main id="contenuto" tabIndex={-1} className="flowly-content outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
