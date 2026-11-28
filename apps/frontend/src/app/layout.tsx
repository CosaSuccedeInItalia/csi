import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PortalNavigation } from '@/components/portal-navigation';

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
      <body className="antialiased">
        <a className="skip-link" href="#contenuto">
          Vai al contenuto
        </a>
        <div className="fleet-shell">
          <PortalNavigation />
          <main id="contenuto" tabIndex={-1} className="fleet-main min-w-0 outline-none">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
