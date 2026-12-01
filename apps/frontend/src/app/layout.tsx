import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'CosaSuccedeInItalia',
    template: '%s · CosaSuccedeInItalia',
  },
  description: 'Portale di informazione pubblica.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it" className="h-full">
      <body className="flex min-h-full flex-col antialiased">
        <a className="skip-link" href="#contenuto">
          Vai al contenuto
        </a>
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-page py-4 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              CosaSuccedeInItalia
            </Link>
            <nav aria-label="Sezioni" className="flex flex-wrap gap-4 text-sm">
              <Link href="/economia" className="font-medium underline-offset-4 hover:underline">
                Bilancio della Camera
              </Link>
              <Link href="/stato" className="font-medium underline-offset-4 hover:underline">
                Stato dei servizi
              </Link>
            </nav>
          </div>
        </header>
        <main
          id="contenuto"
          tabIndex={-1}
          className="mx-auto w-full max-w-3xl flex-1 px-page py-8 outline-none sm:py-12 has-[.camera-budget]:max-w-7xl"
        >
          {children}
        </main>
        <footer className="border-t border-border">
          <div className="mx-auto w-full max-w-3xl px-page py-6 text-sm text-muted-foreground">
            <p>CosaSuccedeInItalia.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
