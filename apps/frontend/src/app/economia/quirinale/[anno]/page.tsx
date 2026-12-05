import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import {
  isQuirinalePreviewEnabled,
  loadQuirinaleHistory,
  loadQuirinaleYear,
} from '../../quirinale-data';
import type { QuirinaleYearDetail } from '../../quirinale-contract';
import { QuirinaleAnnualDetail } from '../../quirinale-views';

type Props = { params: Promise<{ anno: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { anno } = await params;
  return { title: `Bilancio ${anno} del Quirinale` };
}

export default async function QuirinaleYearPage({ params }: Props) {
  if (!isQuirinalePreviewEnabled()) notFound();
  const { anno } = await params;
  if (!/^20(?:1[6-9]|2[0-6])$/.test(anno)) notFound();
  let snapshot: QuirinaleYearDetail | null;
  const history = loadQuirinaleHistory().catch(() => null);
  try {
    snapshot = await loadQuirinaleYear(Number(anno));
  } catch {
    return (
      <section className="camera-budget-panel" role="alert">
        <h1 className="text-lg font-semibold">Bilancio {anno} del Quirinale</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Non è stato possibile leggere i dati di anteprima.
        </p>
      </section>
    );
  }
  if (!snapshot) notFound();
  return <QuirinaleAnnualDetail snapshot={snapshot} history={(await history) ?? []} />;
}
