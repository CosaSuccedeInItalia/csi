import type { HealthResponse } from '@csi/shared';
import type { ReactNode } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { BackendHealth, UnreachableReason } from '@/lib/health';

const STATUS_COPY = {
  ok: {
    title: 'Operativo',
    description: 'Il servizio dati risponde.',
  },
  error: {
    title: 'Errore',
    description: 'Il servizio dati è raggiungibile, ma segnala un problema.',
  },
  unreachable: {
    title: 'Non raggiungibile',
    description: 'Non riusciamo a contattare il servizio dati.',
  },
} as const;

const UNREACHABLE_REASON: Record<UnreachableReason, string> = {
  'missing-config': 'Manca la configurazione del servizio dati.',
  'invalid-config': "L'indirizzo del servizio dati non è valido.",
  timeout: 'Il servizio dati non ha risposto in tempo.',
  network: 'Il servizio dati non è raggiungibile.',
  'unexpected-status': 'Il servizio dati ha risposto in modo inatteso.',
  'invalid-payload': 'Il servizio dati ha risposto in un formato non riconosciuto.',
};

const DATABASE_LABEL = {
  ok: 'Disponibile',
  error: 'Non disponibile',
} as const;

const STATUS_CLASS = {
  ok: 'bg-status-ok text-status-ok-foreground',
  error: 'bg-status-error text-status-error-foreground',
  unreachable: 'bg-status-unreachable text-status-unreachable-foreground',
} as const;

export function HealthStatus({ result }: { result: BackendHealth }) {
  const copy = STATUS_COPY[result.state];
  const description =
    result.state === 'unreachable' ? UNREACHABLE_REASON[result.reason] : copy.description;

  return (
    <Card data-state={result.state} className="text-base">
      <CardHeader className={STATUS_CLASS[result.state]}>
        <CardTitle>
          <h2 id="stato-servizio" className="text-2xl font-semibold tracking-tight">
            {copy.title}
          </h2>
        </CardTitle>
        <CardDescription className="text-base text-current">
          <p role="status">{description}</p>
        </CardDescription>
      </CardHeader>
      {result.state === 'unreachable' ? null : <HealthDetails health={result.health} />}
    </Card>
  );
}

function HealthDetails({ health }: { health: HealthResponse }) {
  return (
    <CardContent>
      <dl className="divide-y divide-border">
        <Detail label="Versione">
          <span>{health.version}</span>
        </Detail>
        <Detail label="Ultimo controllo">
          <time dateTime={health.timestamp}>{formatTimestamp(health.timestamp)}</time>
        </Detail>
        <Detail label="Database">{DATABASE_LABEL[health.checks.database]}</Detail>
      </dl>
    </CardContent>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium sm:text-right">{children}</dd>
    </div>
  );
}

export function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Rome',
  }).format(new Date(iso));
}
