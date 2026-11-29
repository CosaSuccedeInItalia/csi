'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from 'react';

import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';

const destinations = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/comuni', label: 'Elenco comuni', icon: 'list' },
  { href: '/stato', label: 'Stato dei servizi', icon: 'pulse' },
] as const;

const iconPaths = {
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  list: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v6H4zM14 15h6v6h-6z',
  map: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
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
        placeholder="Cerca comuni"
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

function PilotMapTab({ active }: { active: boolean }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  return (
    <Link
      href={`/comuni/015146${query ? `?${query}` : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      Mappa · Milano
    </Link>
  );
}

export function FlowlyShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const theme = useThemePreference();
  const activeTitle =
    pathname === '/'
      ? 'CosaSuccedeInItalia'
      : pathname === '/stato'
        ? 'Stato dei servizi'
        : 'Comuni italiani';
  const activeHome = pathname === '/';
  const activeList = pathname === '/comuni';
  const activeComuneSection = pathname === '/comuni' || pathname.startsWith('/comuni/');
  const activeComuneDetail = /^\/comuni\/\d{6}$/.test(pathname);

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
          aria-label={
            pathname === '/stato'
              ? 'Sezione Stato dei servizi'
              : activeHome
                ? 'Sezione Home'
                : 'Sezione Comuni'
          }
        >
          {pathname === '/stato' ? (
            <Link href="/stato" aria-current="page">
              Panoramica
            </Link>
          ) : activeHome ? (
            <Link href="/" aria-current="page">
              Panoramica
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
              {activeComuneDetail ? (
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
              ) : (
                <Suspense fallback={<Link href="/comuni/015146">Mappa · Milano</Link>}>
                  <PilotMapTab active={pathname === '/comuni/015146'} />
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
