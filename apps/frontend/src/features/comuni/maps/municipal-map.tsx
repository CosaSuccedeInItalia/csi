import { formatProvenanceDate } from '@/features/comuni/provenance-note';

import { loadMunicipalMap } from './load-map-data';
import { MapExplorer } from './map-explorer';

export async function MunicipalMap({ istatCode, name }: { istatCode: string; name?: string }) {
  const result = await loadMunicipalMap(istatCode);
  return (
    <section
      id="municipal-map-workspace"
      aria-labelledby="territorio-heading"
      className="space-y-5"
    >
      <h2
        id="territorio-heading"
        className={
          result.state === 'available' ? 'sr-only' : 'text-2xl font-semibold tracking-tight'
        }
      >
        Confini e sedi comunali
      </h2>
      {result.state === 'available' ? (
        <>
          <MapExplorer
            istatCode={istatCode}
            boundary={result.data.boundary}
            districts={result.data.districts}
            generalContacts={result.data.generalContacts}
            name={name}
            offices={result.data.offices}
            sources={result.data.sources}
          />
          <aside
            id="fonti-cartografiche"
            aria-label="Fonti cartografiche"
            className="flowly-map-sources rounded-xl border bg-card p-5 text-sm"
          >
            <h3 className="font-semibold">Fonti cartografiche</h3>
            <p className="mt-1 text-muted-foreground">
              Per ogni sede, la scheda ufficiale rimanda alla pagina del Comune quando disponibile.
              La vignetta segnala le posizioni indicative. Per orari e aperture consulta il Comune.
            </p>
            <p className="mt-1 text-muted-foreground">
              Il confine e l’anagrafica ISTAT possono riferirsi a date diverse. Le date delle sedi
              indicano l’aggiornamento della risorsa.
            </p>
            <p className="mt-2 text-muted-foreground">
              La mappa di contesto usa dati OpenStreetMap. In vista Live gli edifici sono estrusi
              dalle geometrie disponibili; dove manca un’altezza mappata, la resa è schematica.
            </p>
            <ul className="mt-3 space-y-2">
              {result.data.sources.map((source) => (
                <li key={source.id} id={`fonte-mappa-${source.id}`}>
                  {source.kind === 'boundary'
                    ? 'Confine'
                    : source.kind === 'districts'
                      ? 'Suddivisioni interne'
                      : result.data.offices.some((office) => office.locationSourceId === source.id)
                        ? 'Coordinate sedi'
                        : 'Sedi'}{' '}
                  ·{' '}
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
        <p className="flowly-map-sources rounded-xl border bg-card p-5 text-muted-foreground">
          {result.state === 'missing'
            ? 'Per questo comune le sedi e i confini cartografici non sono ancora disponibili.'
            : 'I dati cartografici di questo comune non sono disponibili in questo momento.'}
        </p>
      )}
    </section>
  );
}
