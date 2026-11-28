import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ComuneDetail } from '@/features/comuni/comune-detail';
import { LoadError } from '@/features/comuni/comune-list';
import { MunicipalMap } from '@/features/comuni/maps/municipal-map';
import { getComune } from '@/lib/territori';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DetailProps = {
  params: Promise<{ codiceIstat: string }>;
};

export async function generateMetadata({ params }: DetailProps): Promise<Metadata> {
  const { codiceIstat } = await params;
  const result = await getComune(codiceIstat);
  if (!result.ok) {
    if (result.kind === 'not-found') {
      notFound();
    }
    return { title: 'Comune' };
  }
  return { title: result.data.nome };
}

export default async function ComunePage({ params }: DetailProps) {
  const { codiceIstat } = await params;
  const result = await getComune(codiceIstat);
  if (!result.ok) {
    if (result.kind === 'not-found') {
      notFound();
    }
    return <LoadError href={`/comuni/${codiceIstat}`} />;
  }
  return (
    <ComuneDetail comune={result.data} provenance={result.provenance}>
      <MunicipalMap istatCode={result.data.codiceIstat} name={result.data.nome} />
    </ComuneDetail>
  );
}
