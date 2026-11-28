import { ComuneFilters } from '@/features/comuni/comune-filters';
import {
  ComuneList,
  EmptyResults,
  LoadError,
  Pagination,
  ResultSummary,
} from '@/features/comuni/comune-list';
import { ProvenanceNote } from '@/features/comuni/provenance-note';
import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';
import { listComuni, listProvince, listRegioni } from '@/lib/territori';

export async function ComuneBrowser({ query }: { query: ComuniQuery }) {
  const [regioni, province, comuni] = await Promise.all([
    listRegioni(),
    query.regione ? listProvince(query.regione) : Promise.resolve(null),
    listComuni(query),
  ]);

  if (!comuni.ok || !regioni.ok || (province !== null && !province.ok)) {
    return <LoadError href={comuniHref(query)} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <ComuneFilters
        query={query}
        regioni={regioni.data}
        province={province?.ok ? province.data : []}
      />
      <ResultSummary meta={comuni.data.meta} query={query} />
      {comuni.data.items.length === 0 ? (
        <EmptyResults query={query} />
      ) : (
        <ComuneList items={comuni.data.items} />
      )}
      <Pagination meta={comuni.data.meta} query={query} />
      <ProvenanceNote provenance={comuni.provenance} />
    </div>
  );
}
