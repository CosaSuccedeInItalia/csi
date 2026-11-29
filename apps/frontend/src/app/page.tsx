import { Suspense } from 'react';

import { ComuneBrowser } from '@/features/comuni/comune-browser';
import { parseComuniQuery } from '@/lib/comuni-query';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const query = parseComuniQuery(await searchParams);

  return (
    <div className="flex flex-col gap-6">
      <div className="flowly-page-heading">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">
          Comuni d’Italia
        </h1>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
          Cerca per nome, regione o provincia. I dati arrivano dall’elenco ufficiale ISTAT.
        </p>
      </div>
      <Suspense fallback={<p role="status">Stiamo caricando i comuni…</p>}>
        <ComuneBrowser query={query} />
      </Suspense>
    </div>
  );
}
