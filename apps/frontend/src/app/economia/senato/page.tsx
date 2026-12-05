import type { Metadata } from 'next';

import { SenatoGuide } from '../senato-guide';
import { loadSenatoArchive } from '../senato-data';
import { SenatoHeader, SenatoOverviewContent, SenatoUnavailable } from '../senato-views';

export const metadata: Metadata = {
  title: 'Bilancio del Senato',
  description:
    'Storico dei preventivi, consuntivi e pagamenti del Senato, con fonti e dettaglio annuale.',
};

export const dynamic = 'force-dynamic';

export default async function SenatoOverviewPage() {
  const archive = await loadSenatoArchive();
  const latest = archive.latest ?? archive.years.at(-1) ?? null;
  if (!latest) return <SenatoUnavailable />;

  return (
    <SenatoOverviewContent
      latest={latest}
      history={archive.history}
      years={archive.years}
      header={
        <SenatoHeader
          title="Come spende il Senato della Repubblica"
          description="Preventivi, consuntivi e fonti ufficiali disponibili per ciascun esercizio."
          guide={
            <SenatoGuide
              importedAt={latest.importedAt}
              contentSha256={latest.contentSha256}
              payload={latest.payload}
            />
          }
        />
      }
    />
  );
}
