import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Comuni italiani · CosaSuccedeInItalia',
    template: '%s · CosaSuccedeInItalia',
  },
  description: 'Cerca i comuni italiani per nome, regione e provincia. Dati ISTAT.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it" className="h-full">
      <body className="flex min-h-full flex-col antialiased">
        <a className="skip-link" href="#contenuto">
          Vai al contenuto
        </a>
        <header className="border-t-4 border-t-primary border-b border-b-border bg-card">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-page py-2.5 sm:px-8">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight"
            >
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-lg bg-primary text-xs text-primary-foreground"
              >
                CSI
              </span>
              CosaSuccedeInItalia
            </Link>
            <nav aria-label="Sezioni" className="flex flex-wrap gap-1 text-sm">
              <Link
                href="/comuni"
                className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold hover:bg-accent"
              >
                Comuni
              </Link>
              <Link
                href="/stato"
                className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold hover:bg-accent"
              >
                Stato dei servizi
              </Link>
            </nav>
          </div>
        </header>
        <main
          id="contenuto"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-page py-7 outline-none sm:px-8 sm:py-10"
        >
          {children}
        </main>
        <footer className="border-t border-border">
          <div className="mx-auto w-full max-w-7xl px-page py-5 text-sm text-muted-foreground sm:px-8">
            <p>CosaSuccedeInItalia. La fonte dei dati è indicata nella pagina dei comuni.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
