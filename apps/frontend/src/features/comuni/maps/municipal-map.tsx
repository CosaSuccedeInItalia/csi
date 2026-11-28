import { formatProvenanceDate } from '@/features/comuni/provenance-note';

import { loadMunicipalMap } from './load-map-data';
import { MapExplorer } from './map-explorer';

export async function MunicipalMap({ istatCode }: { istatCode: string }) {
  const result = await loadMunicipalMap(istatCode);
  return (
    <section aria-labelledby="territorio-heading" className="space-y-5">
      <h2 id="territorio-heading" className="text-2xl font-semibold tracking-tight">
        Confini e sedi comunali
      </h2>
      {result.state === 'available' ? (
        <>
          <MapExplorer boundary={result.data.boundary} offices={result.data.offices} />
          <aside aria-label="Fonti cartografiche" className="rounded-xl border bg-card p-5 text-sm">
            <h3 className="font-semibold">Fonti cartografiche</h3>
            <p className="mt-1 text-muted-foreground">
              Sono mostrate le sedi pubblicate dalle fonti indicate. La data del confine può
              differire da quella dell’anagrafica ISTAT.
            </p>
            <ul className="mt-3 space-y-2">
              {result.data.sources.map((source) => (
                <li key={source.id} id={`fonte-mappa-${source.id}`}>
                  {source.kind === 'boundary' ? 'Confine' : 'Sedi'} ·{' '}
                  <a className="underline underline-offset-4" href={source.url}>
                    {source.name}
                  </a>
                  {' · '}
                  <a className="underline underline-offset-4" href={source.licenseUrl}>
                    {source.license}
                  </a>
                  {' · '}
                  {source.referenceDate
                    ? formatProvenanceDate(source.referenceDate)
                    : 'Data non indicata'}
                </li>
              ))}
            </ul>
          </aside>
        </>
      ) : (
        <p className="rounded-xl border bg-card p-5 text-muted-foreground">
          {result.state === 'missing'
            ? 'Per questo comune i dati cartografici non sono ancora disponibili.'
            : 'Al momento non riusciamo a mostrare i dati cartografici di questo comune.'}
        </p>
      )}
    </section>
  );
}
