import type { Comune, Regione } from '@csi/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { loadMunicipalMap } from '@/features/comuni/maps/load-map-data';
import { ProvenanceNote } from '@/features/comuni/provenance-note';
import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';
import { listComuni, listProvince, listRegioni } from '@/lib/territori';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const numberFormat = new Intl.NumberFormat('it-IT');
const homeQuery = { q: '', regione: '', provincia: '', page: 1, pageSize: 5 };

export default async function HomePage({ searchParams }: HomePageProps) {
  const raw = await searchParams;
  if (['q', 'regione', 'provincia', 'page', 'pageSize'].some((key) => key in raw)) {
    redirect(comuniHref(parseComuniQuery(raw)));
  }

  const [comuniResult, regioniResult, provinceResult, milanoMap] = await Promise.all([
    listComuni(homeQuery),
    listRegioni(),
    listProvince(),
    loadMunicipalMap('015146'),
  ]);

  const regionDistribution =
    regioniResult.ok && provinceResult.ok
      ? regioniResult.data.map((regione) => ({
          ...regione,
          total: provinceResult.data.filter(
            (provincia) => provincia.regioneCodice === regione.codice,
          ).length,
        }))
      : null;
  const topRegions = regionDistribution
    ? [...regionDistribution]
        .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'it'))
        .slice(0, 5)
    : null;
  const alphabeticalComuni = comuniResult.ok
    ? [...comuniResult.data.items]
        .sort(
          (a, b) =>
            a.nome.localeCompare(b.nome, 'it') || a.codiceIstat.localeCompare(b.codiceIstat),
        )
        .slice(0, 5)
    : null;
  const cityOfficeCount = milanoMap.state === 'available' ? milanoMap.data.offices.length : null;
  const ripartitionCounts = regioniResult.ok
    ? [
        ...regioniResult.data.reduce((counts, region) => {
          counts.set(region.ripartizione, (counts.get(region.ripartizione) ?? 0) + 1);
          return counts;
        }, new Map<string, number>()),
      ].sort(([a], [b]) => a.localeCompare(b, 'it'))
    : null;
  const officeCategoryCounts =
    milanoMap.state === 'available'
      ? milanoMap.data.offices.reduce(
          (counts, office) => {
            counts[office.category] += 1;
            return counts;
          },
          { municipio: 0, anagrafe: 0 },
        )
      : null;

  return (
    <div className="flowly-dashboard-page">
      <header className="flowly-dashboard-heading">
        <h1>Panoramica dei comuni italiani</h1>
        <p>Dati ISTAT per esplorare comuni e unità sovracomunali.</p>
      </header>

      <section className="flowly-dashboard-metrics" aria-label="Riepilogo dei dati territoriali">
        <MetricCard
          label="Comuni"
          value={comuniResult.ok ? formatNumber(comuniResult.data.meta.total) : '—'}
          context={comuniResult.ok ? 'nell’elenco ISTAT' : 'dati non disponibili'}
          icon="community"
          action="Apri elenco"
          href="/comuni"
          details={
            comuniResult.ok ? (
              <CompactNames names={comuniResult.data.items.slice(0, 3).map(({ nome }) => nome)} />
            ) : (
              <span>Elenco ISTAT non disponibile</span>
            )
          }
        />
        <MetricCard
          label="Regioni"
          value={regioniResult.ok ? formatNumber(regioniResult.data.length) : '—'}
          context={regioniResult.ok ? 'nel territorio nazionale' : 'dati non disponibili'}
          icon="region"
          href="#regioni"
          action="Esplora regioni"
          details={
            ripartitionCounts ? (
              <CompactBreakdown
                items={ripartitionCounts.map(([name, total]) => ({ name, total }))}
              />
            ) : (
              <span>Ripartizioni non disponibili</span>
            )
          }
        />
        <MetricCard
          label="Province"
          value={provinceResult.ok ? formatNumber(provinceResult.data.length) : '—'}
          context={provinceResult.ok ? 'unità sovracomunali ISTAT' : 'dati non disponibili'}
          icon="layers"
          action="Vedi distribuzione"
          href="#distribuzione"
          details={
            topRegions ? (
              <MiniBars
                items={topRegions.slice(0, 3).map(({ nome, total }) => ({ name: nome, total }))}
              />
            ) : (
              <span>Distribuzione non disponibile</span>
            )
          }
        />
        <MetricCard
          label="Sedi a Milano"
          value={cityOfficeCount === null ? '—' : formatNumber(cityOfficeCount)}
          context={cityOfficeCount === null ? 'dato non disponibile' : 'sedi nella mappa comunale'}
          icon="mapPin"
          href="/comuni/015146"
          action="Apri mappa"
          details={
            officeCategoryCounts ? (
              <CompactBreakdown
                items={[
                  { name: 'Municipi', total: officeCategoryCounts.municipio },
                  { name: 'Anagrafi', total: officeCategoryCounts.anagrafe },
                ]}
              />
            ) : (
              <span>Dati delle sedi non disponibili</span>
            )
          }
        />
      </section>

      <section className="flowly-dashboard-insights" aria-label="Dati per regione">
        <RegionChart
          distribution={regionDistribution}
          provinceTotal={provinceResult.ok ? provinceResult.data.length : null}
        />
        <RegionList regions={topRegions} />
      </section>

      <section className="flowly-dashboard-table-card" aria-labelledby="home-comuni-title">
        <div className="flowly-dashboard-table-toolbar">
          <div>
            <h2 id="home-comuni-title">Comuni in ordine alfabetico</h2>
            <p>
              {comuniResult.ok
                ? `${formatNumber(comuniResult.data.meta.total)} comuni disponibili`
                : 'Elenco non disponibile'}
            </p>
          </div>
          <div className="flowly-dashboard-table-actions">
            <form action="/comuni" method="get" role="search" className="flowly-dashboard-search">
              <label className="sr-only" htmlFor="home-comune-search">
                Cerca nell’elenco dei comuni
              </label>
              <input
                id="home-comune-search"
                name="q"
                type="search"
                placeholder="Cerca un comune"
                minLength={2}
                maxLength={100}
              />
              <button type="submit" aria-label="Cerca comuni">
                <Icon name="search" />
              </button>
            </form>
            <Link className="flowly-dashboard-all" href="/comuni">
              Tutti i comuni <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>

        {alphabeticalComuni && alphabeticalComuni.length > 0 ? (
          <div className="flowly-dashboard-table-scroll">
            <table className="flowly-dashboard-table">
              <caption className="sr-only">
                Prime cinque schede comunali in ordine alfabetico
              </caption>
              <thead>
                <tr>
                  <th scope="col">Comune</th>
                  <th scope="col">Provincia</th>
                  <th scope="col">Regione</th>
                  <th scope="col">Codice ISTAT</th>
                  <th scope="col">
                    <span className="sr-only">Scheda</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {alphabeticalComuni.map((comune) => (
                  <ComuneRow key={comune.codiceIstat} comune={comune} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flowly-dashboard-empty" role="alert">
            <p>Non è stato possibile caricare l’elenco dei comuni.</p>
            <Link href="/comuni">Apri l’elenco completo</Link>
          </div>
        )}
        {comuniResult.ok ? (
          <div className="flowly-dashboard-provenance">
            <ProvenanceNote provenance={comuniResult.provenance} />
          </div>
        ) : null}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  context,
  icon,
  href,
  action,
  details,
}: {
  label: string;
  value: string;
  context: string;
  icon: IconName;
  href: string;
  action: string;
  details: ReactNode;
}) {
  return (
    <article className="flowly-dashboard-metric">
      <div className="flowly-dashboard-metric-top">
        <h2>{label}</h2>
        <span aria-hidden="true">
          <Icon name={icon} />
        </span>
      </div>
      <p className="flowly-dashboard-metric-value">{value}</p>
      <p className="flowly-dashboard-metric-context">{context}</p>
      <div className="flowly-dashboard-metric-breakdown">{details}</div>
      <Link href={href} className="flowly-dashboard-metric-action">
        {action} <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}

function RegionChart({
  distribution,
  provinceTotal,
}: {
  distribution: Array<Regione & { total: number }> | null;
  provinceTotal: number | null;
}) {
  const maximum = distribution ? Math.max(...distribution.map(({ total }) => total), 1) : 1;

  return (
    <article id="distribuzione" className="flowly-dashboard-card flowly-dashboard-chart-card">
      <header className="flowly-dashboard-card-header">
        <div>
          <h2>Distribuzione territoriale</h2>
          <p>
            {provinceTotal === null
              ? 'Unità sovracomunali ISTAT per regione'
              : `${formatNumber(provinceTotal)} unità sovracomunali ISTAT per regione`}
          </p>
        </div>
        <span className="flowly-dashboard-header-icon" aria-hidden="true">
          <Icon name="chart" />
        </span>
      </header>
      {distribution ? (
        <>
          <figure className="flowly-region-chart" aria-labelledby="region-chart-caption">
            <figcaption id="region-chart-caption" className="sr-only">
              Numero di unità sovracomunali per ognuna delle regioni italiane
            </figcaption>
            <div
              className="flowly-region-chart-plot"
              role="img"
              aria-label={distribution
                .map(
                  (region) => `${region.nome}: ${formatNumber(region.total)} unità sovracomunali`,
                )
                .join('; ')}
            >
              {distribution.map((region) => (
                <div
                  className="flowly-region-column"
                  key={region.codice}
                  title={`${region.nome}: ${formatNumber(region.total)}`}
                  aria-hidden="true"
                >
                  <span className="flowly-region-value">{region.total}</span>
                  <span
                    className="flowly-region-bar"
                    aria-hidden="true"
                    style={{
                      height: `${Math.max((region.total / maximum) * 100, region.total > 0 ? 4 : 0)}%`,
                    }}
                  />
                  <span className="flowly-region-label">{region.nome}</span>
                </div>
              ))}
            </div>
          </figure>
          <details className="flowly-region-details">
            <summary>Leggi i valori per regione</summary>
            <ul>
              {distribution.map((region) => (
                <li key={region.codice}>
                  <span>{region.nome}</span>
                  <strong>{formatNumber(region.total)}</strong>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className="flowly-dashboard-fallback" role="status">
          Distribuzione regionale non disponibile in questo momento.
        </p>
      )}
    </article>
  );
}

function RegionList({ regions }: { regions: Array<Regione & { total: number }> | null }) {
  return (
    <article id="regioni" className="flowly-dashboard-card flowly-dashboard-region-card">
      <header className="flowly-dashboard-card-header">
        <div>
          <h2>Esplora per regione</h2>
          <p>Regioni con più unità sovracomunali</p>
        </div>
        <span className="flowly-dashboard-header-icon" aria-hidden="true">
          <Icon name="region" />
        </span>
      </header>
      {regions ? (
        regions.length > 0 ? (
          <ul className="flowly-dashboard-region-list">
            {regions.map((region) => (
              <li key={region.codice}>
                <Link href={`/comuni?regione=${encodeURIComponent(region.codice)}`}>
                  <span className="flowly-dashboard-region-icon" aria-hidden="true">
                    <Icon name="region" />
                  </span>
                  <span className="flowly-dashboard-region-name">{region.nome}</span>
                  <span className="flowly-dashboard-region-count">
                    {formatNumber(region.total)}
                  </span>
                  <span className="flowly-dashboard-region-arrow" aria-hidden="true">
                    ↗
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flowly-dashboard-fallback">Nessuna regione disponibile.</p>
        )
      ) : (
        <p className="flowly-dashboard-fallback" role="status">
          Dati regionali non disponibili in questo momento.
        </p>
      )}
    </article>
  );
}

function CompactNames({ names }: { names: string[] }) {
  if (names.length === 0) return <span>Nessuna scheda disponibile</span>;
  return (
    <ul className="flowly-dashboard-name-list" aria-label="Prime schede in ordine alfabetico">
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

function CompactBreakdown({ items }: { items: Array<{ name: string; total: number }> }) {
  return (
    <ul className="flowly-dashboard-compact-breakdown">
      {items.map(({ name, total }) => (
        <li key={name}>
          <span>{name}</span>
          <strong>{formatNumber(total)}</strong>
        </li>
      ))}
    </ul>
  );
}

function MiniBars({ items }: { items: Array<{ name: string; total: number }> }) {
  const maximum = Math.max(...items.map(({ total }) => total), 1);
  return (
    <ul
      className="flowly-dashboard-mini-bars"
      aria-label="Unità sovracomunali nelle principali regioni"
    >
      {items.map(({ name, total }) => (
        <li key={name}>
          <span>{name}</span>
          <span className="flowly-dashboard-mini-track" aria-hidden="true">
            <span style={{ width: `${(total / maximum) * 100}%` }} />
          </span>
          <strong>{formatNumber(total)}</strong>
        </li>
      ))}
    </ul>
  );
}

function ComuneRow({ comune }: { comune: Comune }) {
  return (
    <tr>
      <th scope="row">
        <Link href={`/comuni/${comune.codiceIstat}`}>{comune.nome}</Link>
        {comune.nomeAltraLingua ? (
          <span className="flowly-dashboard-alt-name">{comune.nomeAltraLingua}</span>
        ) : null}
        {comune.capoluogoProvincia ? (
          <Badge variant="secondary" className="mt-1 h-auto px-2 py-0.5 text-xs">
            Capoluogo
          </Badge>
        ) : null}
      </th>
      <td>
        {comune.provincia.nome} ({comune.provincia.sigla})
      </td>
      <td>{comune.regione.nome}</td>
      <td className="flowly-dashboard-code">{comune.codiceIstat}</td>
      <td>
        <Link
          href={`/comuni/${comune.codiceIstat}`}
          aria-label={`Apri la scheda di ${comune.nome}`}
        >
          <Icon name="arrow" />
        </Link>
      </td>
    </tr>
  );
}

type IconName = 'community' | 'region' | 'layers' | 'mapPin' | 'chart' | 'search' | 'arrow';

const iconPaths: Record<IconName, string> = {
  community: 'M3 21h18M5 21V7l8-4v18m-8-12h3m-3 4h3m-3 4h3m5-8h3m-3 4h3m-3 4h3M16 9h3v12',
  region: 'M12 3a9 9 0 1 0 9 9h-9V3Zm0 0v6h9a9 9 0 0 0-9-6Z',
  layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5',
  mapPin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  chart: 'M4 19V5m0 14h17M8 16v-5h3v5m3 0V7h3v9m3 0V3h3v13',
  search: 'M17 17l4 4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

function formatNumber(value: number) {
  return numberFormat.format(value);
}
