'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';

import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';
import type { Provincia, Regione } from '@csi/shared';

export function ComuneFilters({
  query,
  regioni,
  province,
}: {
  query: ComuniQuery;
  regioni: Regione[];
  province: Provincia[];
}) {
  const router = useRouter();
  const regioneId = useId();
  const provinciaId = useId();

  function go(next: Partial<ComuniQuery>) {
    router.push(comuniHref({ ...query, ...next, page: 1 }));
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <label htmlFor={regioneId} className="font-medium">
          Regione
        </label>
        <select
          id={regioneId}
          name="regione"
          value={query.regione}
          onChange={(event) => go({ regione: event.target.value, provincia: '' })}
          className="min-h-12 rounded-lg border border-border bg-card px-3 text-base"
        >
          <option value="">Tutte le regioni</option>
          {regioni.map((regione) => (
            <option key={regione.codice} value={regione.codice}>
              {regione.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={provinciaId} className="font-medium">
          Provincia
        </label>
        <select
          id={provinciaId}
          name="provincia"
          value={query.provincia}
          disabled={query.regione === ''}
          onChange={(event) => go({ provincia: event.target.value })}
          className="min-h-12 rounded-lg border border-border bg-card px-3 text-base disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">
            {query.regione === '' ? 'Scegli prima una regione' : 'Tutte le province'}
          </option>
          {province.map((provincia) => (
            <option key={provincia.codice} value={provincia.codice}>
              {provincia.nome} ({provincia.sigla})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
