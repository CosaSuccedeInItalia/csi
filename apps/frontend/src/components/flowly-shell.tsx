'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from 'react';

import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';

const destinations = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/economia', label: 'Economia e tasse', icon: 'wallet' },
  { href: '/comuni', label: 'Elenco comuni', icon: 'list' },
  { href: '/stato', label: 'Stato dei servizi', icon: 'pulse' },
  { href: '/changelog', label: 'Changelog', icon: 'changelog' },
] as const;

const iconPaths = {
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-5v4h5',
  list: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v6H4zM14 15h6v6h-6z',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
  changelog: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7',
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

function GlobalSearchForm({ query = '' }: { query?: string }) {
  return (
    <form className="flowly-global-search" action="/comuni" method="get" role="search">
      <label className="sr-only" htmlFor="flowly-global-search">
        Cerca un comune
      </label>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </svg>
      <input
        id="flowly-global-search"
        name="q"
        type="search"
        placeholder="Comune o codice ISTAT"
        defaultValue={query}
      />
      <kbd aria-hidden="true">↵</kbd>
    </form>
  );
}

function GlobalSearch() {
  const searchParams = useSearchParams();
  return <GlobalSearchForm query={searchParams.get('q') ?? ''} />;
}

function DirectoryLink({
  children,
  className,
  active,
  label,
  tooltip,
}: {
  children: ReactNode;
  className: string;
  active: boolean;
  label?: string;
  tooltip?: string;
}) {
  const searchParams = useSearchParams();
  const href = comuniHref(parseComuniQuery(Object.fromEntries(searchParams.entries())));

  return (
    <Link
      href={href}
      className={className}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-tooltip={tooltip}
    >
      {children}
    </Link>
  );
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

function MunicipalityMapTab({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const currentPage = `${pathname}${query ? `?${query}` : ''}`;
  return (
    <>
      <Link href={`${currentPage}#municipal-map-workspace`} aria-current="location">
        Mappa
      </Link>
      <Link href={currentPage} aria-current="page">
        Scheda comune
      </Link>
    </>
  );
}

export function FlowlyShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const theme = useThemePreference();
  const activeHome = pathname === '/';
  const activeList = pathname === '/comuni';
  const activeComuneSection = pathname === '/comuni' || pathname.startsWith('/comuni/');
  const activeComuneDetail = /^\/comuni\/\d{6}$/.test(pathname);
  const activeTitle = activeHome
    ? 'CosaSuccedeInItalia'
    : activeComuneSection
      ? 'Comuni italiani'
      : (destinations.find((destination) => destination.href === pathname)?.label ??
        'CosaSuccedeInItalia');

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
          {destinations.map(({ href, label, icon }) => {
            const active = pathname === href || (icon === 'list' && activeComuneSection);
            if (icon === 'list') {
              return (
                <Suspense
                  key={label}
                  fallback={
                    <Link
                      href="/comuni"
                      className="flowly-rail-link"
                      aria-label={label}
                      aria-current={active ? 'page' : undefined}
                      data-tooltip={label}
                    >
                      <Icon name={icon} />
                    </Link>
                  }
                >
                  <DirectoryLink
                    className="flowly-rail-link"
                    label={label}
                    tooltip={label}
                    active={active}
                  >
                    <Icon name={icon} />
                  </DirectoryLink>
                </Suspense>
              );
            }
            return (
              <Link
                key={label}
                href={href}
                className="flowly-rail-link"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                data-tooltip={label}
              >
                <Icon name={icon} />
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flowly-main-surface">
        <header className="flowly-topbar">
          <div className="flowly-section-title" aria-live="polite">
            <span className="flowly-section-mark" aria-hidden="true" />
            <span>{activeTitle}</span>
          </div>
          <div className="flowly-topbar-actions">
            <Suspense fallback={<GlobalSearchForm />}>
              <GlobalSearch />
            </Suspense>
            <ThemeControl />
          </div>
        </header>

        <nav
          className="flowly-page-tabs"
          aria-label={`Sezione ${activeHome ? 'Home' : activeComuneSection ? 'Comuni' : activeTitle}`}
        >
          {!activeComuneSection ? (
            <Link href={pathname} aria-current="page">
              {pathname === '/changelog' ? 'Versioni' : 'Panoramica'}
            </Link>
          ) : (
            <>
              <Suspense
                fallback={
                  <Link href="/comuni" aria-current={activeList ? 'page' : undefined}>
                    Elenco
                  </Link>
                }
              >
                <DirectoryLink className="" active={activeList}>
                  Elenco
                </DirectoryLink>
              </Suspense>
              {activeComuneDetail && (
                <Suspense
                  fallback={
                    <>
                      <Link href={`${pathname}#municipal-map-workspace`} aria-current="location">
                        Mappa
                      </Link>
                      <Link href={pathname} aria-current="page">
                        Scheda comune
                      </Link>
                    </>
                  }
                >
                  <MunicipalityMapTab pathname={pathname} />
                </Suspense>
              )}
            </>
          )}
        </nav>

        <main
          id="contenuto"
          tabIndex={-1}
          className={`flowly-content outline-none${activeComuneDetail ? ' flowly-content--map' : ''}`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
