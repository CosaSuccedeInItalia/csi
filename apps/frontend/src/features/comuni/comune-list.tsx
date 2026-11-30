import type { Comune } from '@csi/shared';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { ComunePageSizeSelect } from '@/features/comuni/comune-page-size-select';
import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';
import type { PageMeta } from '@/lib/territori';

const numberFormat = new Intl.NumberFormat('it-IT');

function comuneDetailHref(codiceIstat: string, query?: ComuniQuery) {
  const listHref = query ? comuniHref(query) : '/comuni';
  return `/comuni/${codiceIstat}${listHref.includes('?') ? listHref.slice(listHref.indexOf('?')) : ''}`;
}

export function ComuneList({ items, query }: { items: Comune[]; query?: ComuniQuery }) {
  return (
    <>
      <div className="comune-directory-table-wrap">
        <table className="comune-directory-table">
          <caption className="sr-only">Elenco dei comuni italiani</caption>
          <thead>
            <tr>
              <SortHeader label="Comune" column="nome" query={query} />
              <SortHeader label="Provincia" column="provincia" query={query} />
              <SortHeader label="Regione" column="regione" query={query} />
              <SortHeader label="Codice ISTAT" column="codiceIstat" query={query} />
              <th scope="col">Azioni</th>
            </tr>
          </thead>
          <tbody>
            {items.map((comune) => (
              <tr key={comune.codiceIstat}>
                <th scope="row">
                  <Link
                    href={comuneDetailHref(comune.codiceIstat, query)}
                    className="comune-directory-name"
                  >
                    {comune.nome}
                  </Link>
                  {comune.nomeAltraLingua ? (
                    <span className="comune-directory-secondary">{comune.nomeAltraLingua}</span>
                  ) : null}
                  {comune.capoluogoProvincia ? (
                    <Badge variant="secondary" className="ms-2 h-auto px-1.5 text-xs">
                      Capoluogo
                    </Badge>
                  ) : null}
                </th>
                <td>
                  {comune.provincia.nome} ({comune.provincia.sigla})
                </td>
                <td>{comune.regione.nome}</td>
                <td className="font-mono text-sm">{comune.codiceIstat}</td>
                <td>
                  <Link
                    href={comuneDetailHref(comune.codiceIstat, query)}
                    className="comune-directory-open"
                    aria-label={`Apri la scheda di ${comune.nome}`}
                  >
                    <span aria-hidden="true">↗</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="comune-directory-mobile">
        {items.map((comune) => (
          <li key={comune.codiceIstat}>
            <article className="fleet-feed-card comune-feed-card">
              <div className="fleet-feed-card-top">
                <span className="fleet-feed-category fleet-feed-category--comune">Comune</span>
                <span className="fleet-feed-detail">{comune.codiceIstat}</span>
              </div>
              <Link
                href={comuneDetailHref(comune.codiceIstat, query)}
                className="fleet-feed-name comune-feed-name"
              >
                {comune.nome}
              </Link>
              {comune.nomeAltraLingua ? (
                <p className="fleet-feed-address">{comune.nomeAltraLingua}</p>
              ) : null}
              <div className="comune-feed-meta">
                <span>
                  {comune.provincia.sigla} · {comune.regione.nome}
                </span>
                {comune.capoluogoProvincia ? (
                  <Badge variant="secondary" className="h-auto px-2 py-0.5 text-xs">
                    Capoluogo
                  </Badge>
                ) : null}
                <Link
                  href={comuneDetailHref(comune.codiceIstat, query)}
                  className="comune-feed-open"
                  aria-label={`Apri la scheda di ${comune.nome}`}
                >
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </>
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
          ? 'Prova con un altro nome o codice ISTAT, oppure togli un filtro.'
          : 'L’elenco è vuoto in questo momento.'}
      </p>
      {filtered ? (
        <Link
          href="/comuni"
          className="mt-4 inline-flex min-h-11 items-center font-semibold underline"
        >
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
  const first = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const last = Math.min(meta.page * meta.pageSize, meta.total);
  const pages = visiblePages(meta.page, meta.totalPages);
  return (
    <nav aria-label="Pagine dei risultati" className="comune-pagination">
      <div className="comune-page-size">
        <span id="page-size-label">Righe per pagina</span>
        <ComunePageSizeSelect query={query} />
      </div>
      <div className="comune-pagination-right">
        <span className="comune-page-range">
          {numberFormat.format(first)}–{numberFormat.format(last)} di{' '}
          {numberFormat.format(meta.total)} comuni
        </span>
        <div className="comune-page-links">
          {meta.page > 1 ? (
            <Link
              href={comuniHref({ ...query, page: meta.page - 1 })}
              className="comune-page-arrow"
              aria-label="Pagina precedente"
            >
              ‹
            </Link>
          ) : (
            <span className="comune-page-arrow" aria-disabled="true">
              ‹
            </span>
          )}
          {pages.map((page, index) =>
            page === null ? (
              <span key={`ellipsis-${index}`} className="comune-page-ellipsis" aria-hidden="true">
                …
              </span>
            ) : page === meta.page ? (
              <span key={page} className="comune-page-number" aria-current="page">
                {page}
              </span>
            ) : (
              <Link
                key={page}
                className="comune-page-number"
                href={comuniHref({ ...query, page })}
                aria-label={`Pagina ${page}`}
              >
                {page}
              </Link>
            ),
          )}
          {meta.page < meta.totalPages ? (
            <Link
              href={comuniHref({ ...query, page: meta.page + 1 })}
              className="comune-page-arrow"
              aria-label="Pagina successiva"
            >
              ›
            </Link>
          ) : (
            <span className="comune-page-arrow" aria-disabled="true">
              ›
            </span>
          )}
        </div>
      </div>
    </nav>
  );
}

function SortHeader({
  label,
  column,
  query,
}: {
  label: string;
  column: ComuniQuery['sort'];
  query?: ComuniQuery;
}) {
  if (!query) return <th scope="col">{label}</th>;
  const active = query.sort === column;
  const direction = active && query.direction === 'asc' ? 'desc' : 'asc';
  const ariaSort = active ? (query.direction === 'asc' ? 'ascending' : 'descending') : 'none';
  return (
    <th scope="col" aria-sort={ariaSort}>
      <Link
        href={comuniHref({ ...query, sort: column, direction, page: 1 })}
        className="comune-sort-link"
      >
        {label}
        <span aria-hidden="true">{active ? (query.direction === 'asc' ? ' ↑' : ' ↓') : ' ↕'}</span>
      </Link>
    </th>
  );
}

function visiblePages(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  return sorted.flatMap((page, index) =>
    index > 0 && page - sorted[index - 1] > 1 ? [null, page] : [page],
  );
}
