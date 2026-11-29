import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { FlowlyShell } from '@/components/flowly-shell';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'CosaSuccedeInItalia',
    template: '%s · CosaSuccedeInItalia',
  },
  description: 'Dati pubblici sui comuni italiani. Consulta elenco, schede e mappa.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it" className="h-full" data-theme="system">
      <body className="antialiased">
        <a className="skip-link" href="#contenuto">
          Vai al contenuto
        </a>
        <FlowlyShell>{children}</FlowlyShell>
      </body>
    </html>
  );
}
