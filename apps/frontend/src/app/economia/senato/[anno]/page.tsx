import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SenatoGuide } from '../../senato-guide';
import { loadSenatoSnapshot } from '../../senato-data';
import { formatDate } from '../../senato-model';
import { SenatoDetailContent, SenatoForecast2025Content } from '../../senato-views';

type Props = { params: Promise<{ anno: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { anno } = await params;
  return { title: `Bilancio ${anno} del Senato` };
}

export default async function SenatoYearPage({ params }: Props) {
  const { anno } = await params;
  if (!/^\d{4}$/.test(anno)) notFound();
  const year = Number(anno);
  const snapshot = await loadSenatoSnapshot(year);

  if (snapshot) {
    if (year === 2025 && snapshot.payload.dettaglio_preventivo_2025) {
      return (
        <div className="camera-budget senato-budget">
          <header className="camera-budget-heading">
            <Link href="/economia/senato" className="text-sm underline underline-offset-4">
              ← Storico Senato
            </Link>
            <h1>Preventivo iniziale 2025 del Senato</h1>
            <p>
              Documento previsionale. Importato il{' '}
              <time dateTime={snapshot.importedAt}>{formatDate(snapshot.importedAt)}</time>.
            </p>
          </header>
          <SenatoGuide importedAt={snapshot.importedAt} payload={snapshot.payload} />
          <SenatoForecast2025Content snapshot={snapshot} />
        </div>
      );
    }
    return (
      <div className="camera-budget senato-budget">
        <header className="camera-budget-heading">
          <Link href="/economia/senato" className="text-sm underline underline-offset-4">
            ← Storico Senato
          </Link>
          <h1>Bilancio {snapshot.referenceYear} del Senato della Repubblica</h1>
          <p>
            Importato il{' '}
            <time dateTime={snapshot.importedAt}>{formatDate(snapshot.importedAt)}</time> ·
            riferimento {snapshot.referenceYear}.
          </p>
        </header>
        <SenatoGuide importedAt={snapshot.importedAt} payload={snapshot.payload} />
        <SenatoDetailContent snapshot={snapshot} />
      </div>
    );
  }

  if (year === 2025) {
    const latest = await loadSenatoSnapshot();
    if (latest?.payload.dettaglio_preventivo_2025) {
      return (
        <div className="camera-budget senato-budget">
          <header className="camera-budget-heading">
            <Link href="/economia/senato" className="text-sm underline underline-offset-4">
              ← Storico Senato
            </Link>
            <h1>Preventivo iniziale 2025 del Senato</h1>
            <p>
              Documento previsionale importato il{' '}
              <time dateTime={latest.importedAt}>{formatDate(latest.importedAt)}</time>.
            </p>
          </header>
          <SenatoForecast2025Content snapshot={latest} />
        </div>
      );
    }
  }

  notFound();
}
