import Link from 'next/link';
import { redirect } from 'next/navigation';

import { comuniHref, parseComuniQuery } from '@/lib/comuni-query';

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const raw = await searchParams;
  if (['q', 'regione', 'provincia', 'page', 'pageSize'].some((key) => key in raw)) {
    redirect(comuniHref(parseComuniQuery(raw)));
  }
  return (
    <div className="flowly-home-page">
      <section className="flowly-home-intro" aria-labelledby="home-title">
        <h1 id="home-title">CosaSuccedeInItalia</h1>
        <p>Dati pubblici sui comuni italiani, consultabili per nome, regione e provincia.</p>
        <div className="flowly-home-actions">
          <Link href="/comuni" className="flowly-home-primary">
            Esplora i comuni <span aria-hidden="true">→</span>
          </Link>
          <Link href="/comuni/015146" className="flowly-home-secondary">
            Apri la mappa di Milano
          </Link>
        </div>
      </section>
    </div>
  );
}
