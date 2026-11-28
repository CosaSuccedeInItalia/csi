import { Suspense } from 'react';

import { ComuneBrowser } from '@/features/comuni/comune-browser';
import { ComuneSearch } from '@/features/comuni/comune-search';
import { parseComuniQuery } from '@/lib/comuni-query';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const query = parseComuniQuery(await searchParams);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-prose flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Comuni d’Italia
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Cerca un comune per nome, oppure scegli la regione e la provincia. I dati arrivano
          dall’elenco ufficiale ISTAT.
        </p>
      </div>
      <ComuneSearch query={query} />
      <Suspense fallback={<p role="status">Stiamo caricando i comuni…</p>}>
        <ComuneBrowser query={query} />
      </Suspense>
    </div>
  );
}
