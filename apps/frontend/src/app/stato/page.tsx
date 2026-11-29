import { connection } from 'next/server';
import Link from 'next/link';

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
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex max-w-prose flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Stato del servizio dati
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Pagina tecnica: dice se il servizio che fornisce i dati risponde. L’elenco dei comuni è
          nell’{' '}
          <Link href="/comuni" className="font-medium underline underline-offset-4">
            elenco dei comuni
          </Link>
          .
        </p>
      </div>
      <HealthStatus result={result} />
    </div>
  );
}
