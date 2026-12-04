import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { SenatoGuide } from '../../senato-guide';
import { loadSenatoAnnualSeriesRecord, loadSenatoSnapshot } from '../../senato-data';
import {
  SenatoAnnualSeriesDetail,
  SenatoDetailContent,
  SenatoForecast2025Content,
  SenatoHeader,
} from '../../senato-views';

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
  if (year >= 2015 && year <= 2023) {
    const annual = await loadSenatoAnnualSeriesRecord(year);
    if (annual) {
      return (
        <div className="camera-budget senato-budget">
          <SenatoHeader
            title={`Bilancio ${year} del Senato della Repubblica`}
            description={`Consuntivo aggregato dell’esercizio ${year}, secondo il totale ufficiale per i titoli I–II. La fonte non riporta il dettaglio per capitolo.`}
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={annual.snapshot.importedAt}
                contentSha256={annual.snapshot.contentSha256}
                payload={annual.snapshot.payload}
              />
            }
          />
          <SenatoAnnualSeriesDetail
            year={year}
            document={annual.snapshot.payload}
            record={annual.record}
            previous={annual.previous}
            records={annual.records}
            limits={annual.limits}
          />
        </div>
      );
    }
  }
  const [snapshot, previous] = await Promise.all([
    loadSenatoSnapshot(year),
    year === 2025 ? Promise.resolve(null) : loadSenatoSnapshot(year - 1),
  ]);

  if (snapshot) {
    if (year === 2025 && snapshot.payload.dettaglio_preventivo_2025) {
      return (
        <div className="camera-budget senato-budget">
          <SenatoHeader
            title="Preventivo iniziale 2025 del Senato"
            description="Documento previsionale. Consuntivo e pagamenti non sono disponibili in questa scheda."
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={snapshot.importedAt}
                contentSha256={snapshot.contentSha256}
                payload={snapshot.payload}
              />
            }
          />
          <SenatoForecast2025Content snapshot={snapshot} />
        </div>
      );
    }
    return (
      <div className="camera-budget senato-budget">
        <SenatoHeader
          title={`Bilancio ${snapshot.referenceYear} del Senato della Repubblica`}
          description={`Preventivo e consuntivo dell’esercizio ${snapshot.referenceYear}, nei perimetri riportati dalle fonti.`}
          backHref="/economia/senato"
          guide={
            <SenatoGuide
              importedAt={snapshot.importedAt}
              contentSha256={snapshot.contentSha256}
              payload={snapshot.payload}
            />
          }
        />
        <SenatoDetailContent snapshot={snapshot} previous={previous} />
      </div>
    );
  }

  if (year === 2025) {
    const latest = await loadSenatoSnapshot();
    if (latest?.payload.dettaglio_preventivo_2025) {
      return (
        <div className="camera-budget senato-budget">
          <SenatoHeader
            title="Preventivo iniziale 2025 del Senato"
            description="Documento previsionale. Consuntivo e pagamenti non sono disponibili in questa scheda."
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={latest.importedAt}
                contentSha256={latest.contentSha256}
                payload={latest.payload}
              />
            }
          />
          <SenatoForecast2025Content snapshot={latest} />
        </div>
      );
    }
  }

  notFound();
}
