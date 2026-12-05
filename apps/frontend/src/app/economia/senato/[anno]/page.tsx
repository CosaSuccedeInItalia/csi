import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { SenatoGuide } from '../../senato-guide';
import { loadSenatoAnnualSeriesRecord, loadSenatoSnapshot } from '../../senato-data';
import { SenatoImportedForecast } from '../../senato-forecast';
import {
  SenatoAnnualSeriesDetail,
  SenatoDetailContent,
  SenatoForecast2025Content,
  SenatoHeader,
  SenatoPersonnelSeries,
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
        <SenatoAnnualSeriesDetail
          year={year}
          document={annual.snapshot.payload}
          record={annual.record}
          previous={annual.previous}
          records={annual.records}
          limits={annual.limits}
          header={
            <SenatoHeader
              title={`Bilancio ${year} del Senato della Repubblica`}
              description={`Consuntivo ${year} · Totali ufficiali dei titoli I–II e dettaglio dei capitoli disponibili.`}
              backHref="/economia/senato"
              guide={
                <SenatoGuide
                  importedAt={annual.snapshot.importedAt}
                  contentSha256={annual.snapshot.contentSha256}
                  payload={annual.snapshot.payload}
                />
              }
            />
          }
        />
      );
    }
  }
  const [snapshot, previous] = await Promise.all([
    loadSenatoSnapshot(year),
    loadSenatoSnapshot(year - 1),
  ]);
  if (snapshot?.payload.tipo_documento === 'preventivo') {
    const archive = year === 2025 ? previous : await loadSenatoSnapshot(2024);
    return (
      <SenatoImportedForecast
        snapshot={snapshot}
        people={
          <SenatoPersonnelSeries document={archive?.payload ?? snapshot.payload} year={year} />
        }
        previous={previous}
        header={
          <SenatoHeader
            title={`Bilancio ${year} del Senato della Repubblica`}
            description={`Preventivo ${year} · Spese previste.`}
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={snapshot.importedAt}
                contentSha256={snapshot.contentSha256}
                payload={snapshot.payload}
              />
            }
          />
        }
      />
    );
  }

  const forecast =
    year === 2025 && snapshot?.payload.tipo_documento !== 'rendiconto'
      ? (snapshot ?? previous)
      : null;
  if (forecast?.payload.dettaglio_preventivo_2025) {
    return (
      <SenatoForecast2025Content
        snapshot={forecast}
        previous={previous}
        header={
          <SenatoHeader
            title="Bilancio 2025 del Senato della Repubblica"
            description="Preventivo 2025 · Spese previste. Il catalogo ufficiale non riporta il rendiconto 2025."
            context="Spese dirette per il mandato parlamentare e per il personale dell’Amministrazione. Le pensioni, i vitalizi e il personale esterno sono contabilizzati separatamente."
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={forecast.importedAt}
                contentSha256={forecast.contentSha256}
                payload={forecast.payload}
                forecast2025
              />
            }
          />
        }
      />
    );
  }

  if (snapshot) {
    const archive = year === 2025 ? previous : snapshot;
    const initialForecast = archive?.payload.dettaglio_preventivo_2025;
    const guidePayload =
      year === 2025 && initialForecast?.fonte_url
        ? {
            ...snapshot.payload,
            fonti: [
              ...(snapshot.payload.fonti ?? []),
              {
                id: 'preventivo',
                documento: 'Preventivo 2025',
                url: initialForecast.fonte_url,
                sha256: initialForecast.pdf_sha256,
              },
            ],
          }
        : snapshot.payload;
    return (
      <SenatoDetailContent
        snapshot={snapshot}
        previous={previous}
        archive={archive?.payload}
        header={
          <SenatoHeader
            title={`Bilancio ${snapshot.referenceYear} del Senato della Repubblica`}
            description={`Preventivo e consuntivo ${snapshot.referenceYear} · Spese correnti e in conto capitale nei totali.`}
            backHref="/economia/senato"
            guide={
              <SenatoGuide
                importedAt={snapshot.importedAt}
                contentSha256={snapshot.contentSha256}
                payload={guidePayload}
              />
            }
          />
        }
      />
    );
  }

  notFound();
}
