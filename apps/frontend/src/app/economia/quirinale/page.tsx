import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import {
  isQuirinalePreviewEnabled,
  loadQuirinaleHistory,
  loadQuirinaleYear,
} from '../quirinale-data';
import type { QuirinaleHistoryEntry } from '../quirinale-contract';
import { QuirinaleOverview, QuirinaleUnavailable } from '../quirinale-views';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bilancio del Quirinale',
  description: 'Previsioni ufficiali del Quirinale, storico e fonti.',
};

export default async function QuirinaleOverviewPage() {
  if (!isQuirinalePreviewEnabled()) notFound();
  let history: QuirinaleHistoryEntry[] | null;
  try {
    history = await loadQuirinaleHistory();
  } catch {
    return (
      <section className="camera-budget-panel" role="alert">
        <h1 className="text-lg font-semibold">Bilancio del Quirinale</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Non è stato possibile leggere i dati di anteprima.
        </p>
      </section>
    );
  }
  if (!history) return <QuirinaleUnavailable />;
  const latest = [...history].sort((a, b) => b.referenceYear - a.referenceYear)[0];
  let latestDetail = null;
  if (latest) {
    try {
      latestDetail = await loadQuirinaleYear(latest.referenceYear);
    } catch {
      // The history remains useful if its latest detailed document is temporarily unavailable.
    }
  }
  return <QuirinaleOverview history={history} latestDetail={latestDetail} />;
}
