'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';

export function DirectoryReturnLink() {
  const searchParams = useSearchParams();
  const query = parseComuniQuery(Object.fromEntries(searchParams.entries()));

  return (
    <Link href={comuniHref(query)} className="font-semibold underline underline-offset-4">
      Torna all’elenco
    </Link>
  );
}
