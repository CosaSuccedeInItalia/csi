'use client';

import type { Provincia, Regione } from '@csi/shared';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';

import { ComuneFilters, FilterSelect } from '@/features/comuni/comune-filters';
import {
  comuniHref,
  comuniSearchError,
  DEFAULT_PAGE_SIZE,
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
  type ComuniQuery,
} from '@/lib/comuni-query';

export function ComuneSearch({
  query,
  regioni,
  province,
}: {
  query: ComuniQuery;
  regioni: Regione[];
  province: Provincia[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(query);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(query.regione || query.provincia));
  const [previousQuery, setPreviousQuery] = useState(query);
  if (
    query.q !== previousQuery.q ||
    query.regione !== previousQuery.regione ||
    query.provincia !== previousQuery.provincia ||
    query.sort !== previousQuery.sort ||
    query.direction !== previousQuery.direction
  ) {
    setPreviousQuery(query);
    setDraft(query);
  }

  const error = comuniSearchError(draft.q);
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (error) {
      inputRef.current?.focus();
      return;
    }
    router.push(comuniHref({ ...draft, pageSize: query.pageSize, page: 1 }));
  }

  return (
    <form
      action="/comuni"
      method="get"
      onSubmit={onSubmit}
      className="comune-search-form"
      role="search"
    >
      {query.pageSize !== DEFAULT_PAGE_SIZE && (
        <input type="hidden" name="pageSize" value={query.pageSize} />
      )}
      <p className="comune-directory-breadcrumb">
        <span>Territorio</span>
        <span aria-hidden="true">›</span>
        <strong>Comuni</strong>
      </p>
      <div className="comune-search-field">
        <label htmlFor={inputId} className="sr-only">
          Cerca un comune
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name="q"
          type="search"
          value={draft.q}
          onChange={(event) => {
            const q = event.target.value;
            setDraft((current) => ({ ...current, q }));
          }}
          placeholder="Cerca un comune…"
          autoComplete="off"
          enterKeyHint="search"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          className="comune-search-input"
        />
        <p id={hintId} className="comune-search-hint">
          Da {MIN_QUERY_LENGTH} a {MAX_QUERY_LENGTH} caratteri. Maiuscole e accenti non contano.
        </p>
        <p id={errorId} role="status" className="comune-search-error empty:sr-only">
          {error}
        </p>
      </div>
      <FilterSelect
        id={`${inputId}-sort`}
        label="Ordina per"
        value={draft.sort}
        emptyValue="__default_sort__"
        placeholder="Nome"
        includeEmptyOption={false}
        options={[
          { value: 'nome', label: 'Nome' },
          { value: 'provincia', label: 'Provincia' },
          { value: 'regione', label: 'Regione' },
          { value: 'codiceIstat', label: 'Codice ISTAT' },
        ]}
        onChange={(sort) => {
          const next = {
            ...draft,
            sort: sort as ComuniQuery['sort'],
            direction: 'asc' as const,
            page: 1,
          };
          setDraft(next);
          router.push(comuniHref({ ...next, pageSize: query.pageSize }));
        }}
      />
      <button
        type="button"
        className="comune-filters-toggle"
        aria-expanded={filtersOpen}
        aria-controls="comune-filters-panel"
        onClick={() => setFiltersOpen((open) => !open)}
      >
        Filtri
        {draft.regione || draft.provincia ? (
          <span className="comune-filter-count">Attivi</span>
        ) : null}
      </button>
      <input type="hidden" name="sort" value={draft.sort === 'nome' ? '' : draft.sort} />
      <input
        type="hidden"
        name="direction"
        value={draft.direction === 'asc' ? '' : draft.direction}
      />
      {filtersOpen ? (
        <button type="submit" className="comune-search-submit">
          Applica
        </button>
      ) : null}
      {!filtersOpen ? (
        <button type="submit" className="comune-search-icon" aria-label="Cerca comuni">
          ⌕
        </button>
      ) : null}
      {filtersOpen ? (
        <div id="comune-filters-panel" className="comune-filters-panel">
          <ComuneFilters
            regione={draft.regione}
            provincia={draft.provincia}
            regioni={regioni}
            province={province}
            onRegioneChange={(regione) =>
              setDraft((current) => ({ ...current, regione, provincia: '' }))
            }
            onProvinciaChange={(provincia) => setDraft((current) => ({ ...current, provincia }))}
          />
          {draft.regione || draft.provincia ? (
            <button
              type="button"
              className="comune-filters-clear"
              onClick={() => {
                const next = { ...draft, regione: '', provincia: '', page: 1 };
                setDraft(next);
                router.push(comuniHref({ ...next, pageSize: query.pageSize }));
              }}
            >
              Rimuovi filtri
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
