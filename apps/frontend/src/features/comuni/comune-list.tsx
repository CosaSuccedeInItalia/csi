import type { Comune } from '@csi/shared';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';
import type { PageMeta } from '@/lib/territori';

const numberFormat = new Intl.NumberFormat('it-IT');

export function ComuneList({ items }: { items: Comune[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((comune) => (
        <li key={comune.codiceIstat}>
          <Link
            href={`/comuni/${comune.codiceIstat}`}
            className="flex h-full flex-col gap-1 rounded-xl border bg-card px-4 py-4 hover:border-input hover:bg-accent"
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold">{comune.nome}</span>
              {comune.capoluogoProvincia ? (
                <Badge variant="secondary" className="h-auto px-2 py-0.5 text-sm">
                  Capoluogo
                </Badge>
              ) : null}
            </span>
            {comune.nomeAltraLingua ? (
              <span className="text-sm text-muted-foreground">{comune.nomeAltraLingua}</span>
            ) : null}
            <span className="text-muted-foreground">
              {comune.provincia.sigla} · {comune.regione.nome}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ResultSummary({ meta, query }: { meta: PageMeta; query: ComuniQuery }) {
  const subject = meta.total === 1 ? 'comune' : 'comuni';
  return (
    <p role="status" className="text-base">
      {meta.total === 0 ? 'Nessun comune' : `${numberFormat.format(meta.total)} ${subject}`}
      {query.q.trim().length >= 2 ? ` per «${query.q.trim()}»` : ''}
    </p>
  );
}

export function EmptyResults({ query }: { query: ComuniQuery }) {
  const filtered = query.q.trim().length >= 2 || query.regione !== '' || query.provincia !== '';
  return (
    <div className="rounded-xl bg-muted px-4 py-6">
      <h2 className="text-lg font-semibold">Nessun comune trovato</h2>
      <p className="mt-2 text-muted-foreground">
        {filtered
          ? 'Prova con un altro nome oppure togli un filtro.'
          : 'L’elenco è vuoto in questo momento.'}
      </p>
      {filtered ? (
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold underline">
          Mostra tutti i comuni
        </Link>
      ) : null}
    </div>
  );
}

export function LoadError({ href }: { href: string }) {
  return (
    <div className="rounded-xl bg-status-error px-4 py-6 text-status-error-foreground" role="alert">
      <h2 className="text-lg font-semibold">Non riusciamo a caricare i comuni</h2>
      <p className="mt-2">Il servizio dati non ha risposto. Puoi riprovare tra poco.</p>
      <Link href={href} className="mt-4 inline-flex min-h-11 items-center font-semibold underline">
        Riprova
      </Link>
    </div>
  );
}

export function Pagination({ meta, query }: { meta: PageMeta; query: ComuniQuery }) {
  if (meta.totalPages <= 1) {
    return null;
  }
  const previous = meta.page > 1 ? comuniHref({ ...query, page: meta.page - 1 }) : null;
  const next = meta.page < meta.totalPages ? comuniHref({ ...query, page: meta.page + 1 }) : null;

  return (
    <nav
      aria-label="Pagine dei risultati"
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      {previous ? (
        <Link href={previous} className="inline-flex min-h-12 items-center font-semibold underline">
          Pagina precedente
        </Link>
      ) : (
        <span className="text-muted-foreground">Pagina precedente</span>
      )}
      <p>
        Pagina {numberFormat.format(meta.page)} di {numberFormat.format(meta.totalPages)}
      </p>
      {next ? (
        <Link href={next} className="inline-flex min-h-12 items-center font-semibold underline">
          Pagina successiva
        </Link>
      ) : (
        <span className="text-muted-foreground">Pagina successiva</span>
      )}
    </nav>
  );
}
