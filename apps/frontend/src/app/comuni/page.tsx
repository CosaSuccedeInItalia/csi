import { Suspense } from 'react';

import { ComuneBrowser } from '@/features/comuni/comune-browser';
import { parseComuniQuery } from '@/lib/comuni-query';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type ComuniPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ComuniIndexPage({ searchParams }: ComuniPageProps) {
  const query = parseComuniQuery(await searchParams);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Elenco dei comuni</h1>
      <Suspense fallback={<p role="status">Stiamo caricando i comuni…</p>}>
        <ComuneBrowser query={query} />
      </Suspense>
    </div>
  );
}
