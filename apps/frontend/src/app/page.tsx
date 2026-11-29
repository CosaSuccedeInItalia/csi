import Link from 'next/link';
import { redirect } from 'next/navigation';

import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const areas = [
  {
    title: 'Economia e tasse',
    topics: 'Entrate, spese e debito',
    icon: 'wallet',
    accent: 'economy',
    available: false,
  },
  {
    title: 'Politica',
    topics: 'Eletti, attività e decisioni',
    icon: 'temple',
    accent: 'politics',
    available: false,
  },
  {
    title: 'Sanità',
    topics: 'Costi, strutture e servizi',
    icon: 'heart',
    accent: 'health',
    available: false,
  },
  {
    title: 'Istruzione',
    topics: 'Scuole e investimenti',
    icon: 'book',
    accent: 'education',
    available: false,
  },
  {
    title: 'Opere pubbliche',
    topics: 'Cantieri, costi e ritardi',
    icon: 'crane',
    accent: 'works',
    available: false,
  },
  {
    title: 'Appalti pubblici',
    topics: 'Contratti e aggiudicatari',
    icon: 'buildings',
    accent: 'contracts',
    available: false,
  },
  {
    title: 'Territorio',
    topics: 'Comuni e qualità della vita',
    icon: 'pin',
    accent: 'territory',
    available: true,
  },
  {
    title: 'Ambiente',
    topics: 'Inquinamento e risorse',
    icon: 'leaf',
    accent: 'environment',
    available: false,
  },
  {
    title: 'Popolazione e lavoro',
    topics: 'Demografia e occupazione',
    icon: 'group',
    accent: 'society',
    available: false,
  },
  {
    title: 'Giustizia e sicurezza',
    topics: 'Criminalità e tribunali',
    icon: 'scales',
    accent: 'justice',
    available: false,
  },
] as const;

export default async function HomePage({ searchParams }: HomePageProps) {
  const raw = await searchParams;
  if (['q', 'regione', 'provincia', 'page', 'pageSize'].some((key) => key in raw)) {
    redirect(comuniHref(parseComuniQuery(raw)));
  }

  return (
    <div className="flowly-overview">
      <header className="flowly-overview-heading">
        <h1>CosaSuccedeInItalia</h1>
        <p>
          Piattaforma nazionale indipendente e open source che rende accessibili i dati pubblici.
        </p>
      </header>

      <section className="flowly-overview-areas" aria-labelledby="overview-areas-title">
        <div className="flowly-overview-section-heading">
          <h2 id="overview-areas-title">I pilastri della piattaforma</h2>
          <p>Il territorio è il primo pilastro consultabile.</p>
        </div>
        <div className="flowly-overview-grid">
          {areas.map((area) => (
            <article
              className={`flowly-overview-area${area.available ? ' is-available' : ''}`}
              key={area.title}
            >
              <div className="flowly-overview-area-top">
                <span className={`flowly-overview-icon is-${area.accent}`} aria-hidden="true">
                  <AreaIcon name={area.icon} />
                </span>
                {area.available ? (
                  <span className="flowly-overview-status">Disponibile</span>
                ) : null}
              </div>
              <h3>{area.title}</h3>
              <p>{area.topics}</p>
              {area.available ? (
                <Link className="flowly-overview-card-link" href="/comuni">
                  Esplora i comuni <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className="flowly-overview-bottom" aria-label="Contenuti disponibili e fonti">
        <article className="flowly-overview-panel" aria-labelledby="overview-today-title">
          <header className="flowly-overview-panel-heading">
            <div>
              <h2 id="overview-today-title">Disponibile oggi</h2>
              <p>Elenco territoriale e mappa comunale</p>
            </div>
            <span className="flowly-overview-icon" aria-hidden="true">
              <AreaIcon name="available" />
            </span>
          </header>
          <div className="flowly-overview-actions">
            <Link href="/comuni">
              <AreaIcon name="territory" />
              <span>Elenco dei comuni</span>
              <span className="flowly-overview-action-arrow" aria-hidden="true">
                →
              </span>
            </Link>
            <Link href="/comuni/015146">
              <AreaIcon name="map" />
              <span>Mappa di Milano</span>
              <span className="flowly-overview-action-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </article>

        <article className="flowly-overview-panel" aria-labelledby="overview-sources-title">
          <header className="flowly-overview-panel-heading">
            <div>
              <h2 id="overview-sources-title">Fonti pubbliche</h2>
              <p>Fonte, data e licenza accompagnano i dati.</p>
            </div>
            <span className="flowly-overview-icon" aria-hidden="true">
              <AreaIcon name="sources" />
            </span>
          </header>
          <p className="flowly-overview-source-copy">
            L’attribuzione completa è indicata nelle rispettive pagine.
          </p>
          <div className="flowly-overview-source-links">
            <a
              href="https://www.istat.it/classificazione/elenco-dei-comuni-italiani/"
              target="_blank"
              rel="noopener noreferrer"
            >
              ISTAT <span aria-hidden="true">↗</span>
            </a>
            <a href="https://dati.comune.milano.it/" target="_blank" rel="noopener noreferrer">
              Open Data del Comune di Milano <span aria-hidden="true">↗</span>
            </a>
          </div>
        </article>
      </section>
    </div>
  );
}

const iconPaths = {
  territory: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V10Z',
  wallet:
    'M4 6h16a1 1 0 0 1 1 1v13H5a2 2 0 0 1-2-2V6Zm0 0V5a2 2 0 0 1 2-2h13v3m2 5h-5a2 2 0 0 0 0 4h5v-4Zm-5 2h.01',
  temple: 'M3 21h18M5 18V9m7 9V9m7 9V9M3 6l9-4 9 4v2H3V6Z',
  heart:
    'M20.8 8.7c0 5.2-8.8 11-8.8 11S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z',
  book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Zm0 0V22m4-15h8m-8 4h8',
  crane: 'M3 21h18M5 21V5m0 1h14l-3 3m3-3v4m-4 11v-8m-4 8v-5m-4 5v-2',
  buildings: 'M3 21h18M5 18V7l7-4 7 4v11M9 9h1m4 0h1m-6 4h1m4 0h1m-6 5v-3h4v3',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  leaf: 'M20 4c-8 0-14 4-14 11 0 3 2 5 5 5 7 0 9-8 9-16ZM4 21c2-5 6-8 11-11',
  group:
    'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4v2',
  scales: 'M12 3v18m-6 0h12M5 7h14m-14 0 3-4 3 4m5 0 3-4 3 4M5 7l-3 8h6L5 7Zm14 0-3 8h6l-3-8Z',
  available: 'M5 12h14m-7-7 7 7-7 7',
  map: 'M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  sources: 'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
} as const;

type AreaIconName = keyof typeof iconPaths;

function AreaIcon({ name }: { name: AreaIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}
