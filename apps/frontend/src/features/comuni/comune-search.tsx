'use client';

import type { Provincia, Regione } from '@csi/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { ComuneFilters, FilterSelect } from '@/features/comuni/comune-filters';
import {
  comuniHref,
  comuniSearchError,
  DEFAULT_PAGE_SIZE,
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
  type ComuniQuery,
} from '@/lib/comuni-query';

const SEARCH_DELAY = 300;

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
  const filtersMenuRef = useRef<HTMLDivElement>(null);
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  const [draft, setDraft] = useState(query);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [liveHref, setLiveHref] = useState<string | null>(null);
  const [previousQuery, setPreviousQuery] = useState(query);
  const closeFiltersWithoutApply = useCallback(() => {
    setDraft((current) => ({ ...current, regione: query.regione, provincia: query.provincia }));
    setFiltersOpen(false);
  }, [query.regione, query.provincia]);
  if (
    query.q !== previousQuery.q ||
    query.regione !== previousQuery.regione ||
    query.provincia !== previousQuery.provincia ||
    query.sort !== previousQuery.sort ||
    query.direction !== previousQuery.direction
  ) {
    setPreviousQuery(query);
    if (comuniHref(query) !== liveHref) setDraft(query);
    setLiveHref(null);
  }

  const error = comuniSearchError(draft.q);
  const currentHref = comuniHref(query);
  const searchHref = comuniHref({ ...query, q: draft.q, page: 1 });

  useEffect(() => {
    if (composing || error || draft.q.trim() === query.q || searchHref === liveHref) return;
    searchTimer.current = window.setTimeout(() => {
      setLiveHref(searchHref);
      router.replace(searchHref, { scroll: false });
    }, SEARCH_DELAY);
    return () => window.clearTimeout(searchTimer.current);
  }, [composing, draft.q, error, liveHref, query.q, router, searchHref]);

  useEffect(() => {
    if (!filtersOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.comune-select-positioner')) return;
      if (!filtersMenuRef.current?.contains(target)) closeFiltersWithoutApply();
    }
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        (target instanceof Element && target.closest('.comune-select-positioner'))
      )
        return;
      closeFiltersWithoutApply();
      filtersTriggerRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [closeFiltersWithoutApply, filtersOpen]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing) return;
    if (error) {
      inputRef.current?.focus();
      return;
    }
    window.clearTimeout(searchTimer.current);
    const href = comuniHref({ ...draft, pageSize: query.pageSize, page: 1 });
    if (href !== currentHref && href !== liveHref) router.push(href);
    setFiltersOpen(false);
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
        <span className="comune-breadcrumb-icon" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d="M2 3h5l1.5 2H14v8H2z" />
          </svg>
        </span>
        <span>Territorio</span>
        <span aria-hidden="true">›</span>
        <span className="comune-breadcrumb-icon" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d="M2 3h12v10H2zM2 6h12M6 6v7" />
          </svg>
        </span>
        <strong>Comuni</strong>
      </p>
      <div className="comune-toolbar-controls">
        <div className="comune-search-field">
          <label htmlFor={inputId} className="sr-only">
            Cerca un comune
          </label>
          <button type="submit" className="comune-search-icon" aria-label="Cerca comuni">
            <svg aria-hidden="true" viewBox="0 0 20 20">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m13 13 4 4" />
            </svg>
          </button>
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
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            placeholder="Nome o codice ISTAT"
            autoComplete="off"
            enterKeyHint="search"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${hintId} ${errorId}` : hintId}
            className="comune-search-input"
          />
          <p id={hintId} className="comune-search-hint">
            Da {MIN_QUERY_LENGTH} a {MAX_QUERY_LENGTH} caratteri. Esempio di codice ISTAT: 058091.
          </p>
          <p id={errorId} role="status" className="comune-search-error empty:sr-only">
            {error}
          </p>
        </div>
        <FilterSelect
          id={`${inputId}-sort`}
          label="Ordina per"
          leadingIcon="↕"
          fieldClassName="comune-sort-field"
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
            window.clearTimeout(searchTimer.current);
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
        <div className="comune-filter-menu" ref={filtersMenuRef}>
          <button
            ref={filtersTriggerRef}
            type="button"
            className="comune-filters-toggle"
            aria-expanded={filtersOpen}
            aria-controls="comune-filters-panel"
            onClick={() => (filtersOpen ? closeFiltersWithoutApply() : setFiltersOpen(true))}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M2 3h12L9 8v5l-2 1V8z" />
            </svg>
            Filtri
            {query.regione || query.provincia ? (
              <span className="comune-filter-count">Attivi</span>
            ) : null}
          </button>
          {filtersOpen ? (
            <div
              id="comune-filters-panel"
              className="comune-filters-panel"
              role="group"
              aria-label="Filtri territoriali"
            >
              <ComuneFilters
                regione={draft.regione}
                provincia={draft.provincia}
                regioni={regioni}
                province={province}
                onRegioneChange={(regione) =>
                  setDraft((current) => ({ ...current, regione, provincia: '' }))
                }
                onProvinciaChange={(provincia) =>
                  setDraft((current) => ({ ...current, provincia }))
                }
              />
              <div className="comune-filters-actions">
                {draft.regione || draft.provincia ? (
                  <button
                    type="button"
                    className="comune-filters-clear"
                    onClick={() => {
                      window.clearTimeout(searchTimer.current);
                      const next = { ...draft, regione: '', provincia: '', page: 1 };
                      setDraft(next);
                      router.push(comuniHref({ ...next, pageSize: query.pageSize }));
                      setFiltersOpen(false);
                    }}
                  >
                    Rimuovi
                  </button>
                ) : null}
                <button type="submit" className="comune-search-submit">
                  Applica
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <input type="hidden" name="sort" value={draft.sort === 'nome' ? '' : draft.sort} />
      <input
        type="hidden"
        name="direction"
        value={draft.direction === 'asc' ? '' : draft.direction}
      />
    </form>
  );
}
