import { redirect } from 'next/navigation';

import {
  ComuneList,
  EmptyResults,
  LoadError,
  Pagination,
  ResultSummary,
} from '@/features/comuni/comune-list';
import { ComuneSearch } from '@/features/comuni/comune-search';
import { ProvenanceNote } from '@/features/comuni/provenance-note';
import { comuniHref, comuniSearchError, type ComuniQuery } from '@/lib/comuni-query';
import { listComuni, listProvince, listRegioni } from '@/lib/territori';

export async function ComuneBrowser({ query }: { query: ComuniQuery }) {
  const [regioni, province, comuni] = await Promise.all([
    listRegioni(),
    listProvince(),
    comuniSearchError(query.q) ? null : listComuni(query),
  ]);

  if (comuni?.ok) {
    const lastPage = Math.max(1, comuni.data.meta.totalPages);
    if (query.page > lastPage) {
      redirect(comuniHref({ ...query, page: lastPage }));
    }
  }

  return (
    <div className="comune-directory-view">
      <section className="comune-directory-panel" aria-label="Directory dei comuni">
        <ComuneSearch
          query={query}
          regioni={regioni.ok ? regioni.data : []}
          province={province.ok ? province.data : []}
        />
        {(!regioni.ok || !province.ok || comuni?.ok === false) && (
          <LoadError href={comuniHref(query)} />
        )}
        {regioni.ok && province.ok && comuni?.ok && (
          <>
            <ResultSummary meta={comuni.data.meta} query={query} />
            {comuni.data.items.length === 0 ? (
              <EmptyResults query={query} />
            ) : (
              <ComuneList items={comuni.data.items} query={query} />
            )}
            <Pagination meta={comuni.data.meta} query={query} />
          </>
        )}
      </section>
      {regioni.ok && province.ok && comuni?.ok && <ProvenanceNote provenance={comuni.provenance} />}
    </div>
  );
}
