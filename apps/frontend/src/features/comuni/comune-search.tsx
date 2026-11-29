'use client';

import type { Provincia, Regione } from '@csi/shared';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';

import { ComuneFilters } from '@/features/comuni/comune-filters';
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
  const [previousQuery, setPreviousQuery] = useState(query);
  if (
    query.q !== previousQuery.q ||
    query.regione !== previousQuery.regione ||
    query.provincia !== previousQuery.provincia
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
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-6"
      role="search"
    >
      {query.pageSize !== DEFAULT_PAGE_SIZE && (
        <input type="hidden" name="pageSize" value={query.pageSize} />
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="font-medium">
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
          placeholder="Ad esempio Roma"
          autoComplete="off"
          enterKeyHint="search"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          className="min-h-12 w-full rounded-lg border border-input bg-card px-3 text-base"
        />
        <p id={hintId} className="text-sm text-muted-foreground">
          Da {MIN_QUERY_LENGTH} a {MAX_QUERY_LENGTH} caratteri. Maiuscole e accenti non contano.
        </p>
        <p
          id={errorId}
          role="status"
          className="text-sm font-medium text-destructive empty:sr-only"
        >
          {error}
        </p>
      </div>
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
      <button
        type="submit"
        className="min-h-12 rounded-lg bg-primary px-5 font-semibold text-primary-foreground sm:self-start"
      >
        Cerca
      </button>
    </form>
  );
}
