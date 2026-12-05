import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { FlowlyShell } from '@/components/flowly-shell';
import { isQuirinalePreviewEnabled } from './economia/quirinale-data';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'CosaSuccedeInItalia',
    template: '%s · CosaSuccedeInItalia',
  },
  description: 'Portale di informazione pubblica.',
};

export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it" className="h-full" data-theme="system">
      <body className="antialiased">
        <a className="skip-link" href="#contenuto">
          Vai al contenuto
        </a>
        <FlowlyShell showBudget showQuirinale={isQuirinalePreviewEnabled()}>
          {children}
        </FlowlyShell>
      </body>
    </html>
  );
}
