import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { FlowlyShell } from '@/components/flowly-shell';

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
