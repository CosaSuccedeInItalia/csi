'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, type FormEvent } from 'react';

import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';

const DEBOUNCE_MS = 300;

export function ComuneSearch({ query }: { query: ComuniQuery }) {
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const [value, setValue] = useState(query.q);
  const [syncedQ, setSyncedQ] = useState(query.q);
  if (query.q !== syncedQ) {
    setSyncedQ(query.q);
    setValue(query.q);
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const trimmed = value.trim();
      if (trimmed.length === 1 && query.q.trim().length < 2) {
        return;
      }
      const nextQ = trimmed.length >= 2 ? trimmed : '';
      const currentQ = query.q.trim().length >= 2 ? query.q.trim() : '';
      if (nextQ === currentQ) {
        return;
      }
      router.replace(comuniHref({ ...query, q: nextQ, page: 1 }), { scroll: false });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [query, router, value]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    const nextQ = trimmed.length >= 2 ? trimmed : '';
    router.push(comuniHref({ ...query, q: nextQ, page: 1 }));
  }

  return (
    <form action="/" method="get" onSubmit={onSubmit} className="flex flex-col gap-3" role="search">
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="font-medium">
          Cerca un comune
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={inputId}
            name="q"
            type="search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Ad esempio Roma"
            autoComplete="off"
            enterKeyHint="search"
            aria-describedby={hintId}
            className="min-h-12 w-full rounded-lg border border-border bg-card px-3 text-base"
          />
          <button
            type="submit"
            className="min-h-12 rounded-lg bg-primary px-5 font-semibold text-primary-foreground sm:w-auto"
          >
            Cerca
          </button>
        </div>
        <p id={hintId} className="text-sm text-muted-foreground">
          {value.trim().length === 1
            ? 'Scrivi almeno un’altra lettera.'
            : 'Almeno due lettere. Maiuscole e accenti non contano.'}
        </p>
      </div>
    </form>
  );
}
