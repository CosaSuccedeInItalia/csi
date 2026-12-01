import { connection } from 'next/server';

import { HealthStatus } from '@/features/health/health-status';
import { getBackendHealth } from '@/lib/health';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Stato dei servizi',
  description: 'Controllo tecnico: verifica se il servizio dati della piattaforma risponde.',
};

export default async function StatoPage() {
  await connection();
  const result = await getBackendHealth();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-prose flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Stato del servizio dati
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Verifica se il servizio dati della piattaforma risponde.
        </p>
      </div>
      <HealthStatus result={result} />
    </div>
  );
}
