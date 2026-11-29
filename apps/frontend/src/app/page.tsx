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
    title: 'Territorio e comuni',
    topics: 'Anagrafiche, confini e sedi',
    icon: 'territory',
    available: true,
  },
  {
    title: 'Economia e lavoro',
    topics: 'Redditi, fisco, lavoro, casa e costo della vita',
    icon: 'economy',
    available: false,
  },
  {
    title: 'Istituzioni e spesa pubblica',
    topics: 'Politica, bilanci, appalti e opere',
    icon: 'institutions',
    available: false,
  },
  {
    title: 'Salute, istruzione e servizi',
    topics: 'Sanità, scuola, servizi, diritti e agevolazioni',
    icon: 'services',
    available: false,
  },
  {
    title: 'Ambiente e mobilità',
    topics: 'Ambiente, energia e trasporti',
    icon: 'mobility',
    available: false,
  },
  {
    title: 'Società e cultura',
    topics: 'Popolazione, giustizia, sicurezza, turismo e cultura',
    icon: 'society',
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
          <h2 id="overview-areas-title">Esplora gli ambiti</h2>
          <p>
            La consultazione parte da Territorio e comuni. Gli altri ambiti fanno parte del
            progetto.
          </p>
        </div>
        <div className="flowly-overview-grid">
          {areas.map((area) => (
            <article
              className={`flowly-overview-area${area.available ? ' is-available' : ''}`}
              key={area.title}
            >
              <div className="flowly-overview-area-top">
                <span className="flowly-overview-icon" aria-hidden="true">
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
            I dati hanno ambiti e provenienze distinti. L’attribuzione completa è indicata nelle
            rispettive pagine.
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

function AreaIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    territory: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V10Z',
    economy: 'M3 3v18h18M7 14l4-4 4 3 6-7M17 6h4v4',
    institutions: 'M3 21h18M5 18V9m7 9V9m7 9V9M3 6l9-4 9 4v2H3V6Z',
    services: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-4-11 3 3 5-6',
    mobility: 'M3 17h2m14 0h2M5 17l1.5-6h11L19 17m-14 0v2h3v-2h8v2h3v-2m-13-6 1-4h8l1 4',
    society:
      'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4v2',
    available: 'M5 12h14m-7-7 7 7-7 7',
    map: 'M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
    sources: 'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] ?? paths.territory} />
    </svg>
  );
}
