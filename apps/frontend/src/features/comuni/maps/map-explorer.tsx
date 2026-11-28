'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';

import type { MunicipalMapData, OfficeCategory } from './map-data';

const MapCanvas = dynamic(() => import('./map-canvas').then((module) => module.MapCanvas), {
  ssr: false,
  loading: () => (
    <p role="status" className="map-placeholder">
      Caricamento della mappa…
    </p>
  ),
});

const labels: Record<OfficeCategory, string> = { municipio: 'Municipio', anagrafe: 'Anagrafe' };

export function MapExplorer({ boundary, offices }: Pick<MunicipalMapData, 'boundary' | 'offices'>) {
  const [category, setCategory] = useState<OfficeCategory | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const select = useCallback((id: string) => setSelected(id), []);
  const visible =
    category === 'all' ? offices : offices.filter((office) => office.category === category);
  const current = visible.find((office) => office.id === selected);

  return (
    <div className="grid min-w-0 overflow-hidden rounded-2xl border bg-card lg:grid-cols-[minmax(0,1fr)_minmax(18rem,23rem)]">
      <div className="contents">
        <div className="border-b p-4 sm:px-5 lg:col-span-2">
          <label htmlFor="office-category" className="mr-3 text-sm font-semibold">
            Categoria
          </label>
          <select
            id="office-category"
            value={category}
            className="min-h-11 max-w-full rounded-lg border border-input bg-card px-3"
            onChange={(event) => {
              const value = event.target.value;
              setCategory(value === 'municipio' || value === 'anagrafe' ? value : 'all');
              setSelected(null);
            }}
          >
            <option value="all">Tutte le sedi</option>
            <option value="municipio">Municipi</option>
            <option value="anagrafe">Anagrafi</option>
          </select>
        </div>
        <MapCanvas boundary={boundary} offices={visible} selected={current?.id} onSelect={select} />
      </div>
      <section
        aria-labelledby="office-list-heading"
        className="min-w-0 border-t p-4 sm:p-5 lg:border-l lg:border-t-0"
      >
        <h3 id="office-list-heading" className="text-lg font-semibold">
          Sedi comunali
        </h3>
        <p role="status" className="mt-1 text-sm text-muted-foreground">
          {visible.length === 1 ? '1 sede' : `${visible.length} sedi`}
          {current ? ` · Selezionata: ${current.name}` : ''}
        </p>
        {visible.length === 0 ? (
          <p className="mt-4">Nessuna sede disponibile per questo filtro.</p>
        ) : (
          <ul className="mt-4 space-y-2 lg:max-h-[23rem] lg:overflow-y-auto lg:p-1">
            {visible.map((office) => (
              <li key={office.id} className="rounded-xl border bg-background">
                <button
                  type="button"
                  aria-pressed={current?.id === office.id}
                  aria-label={`${office.name}, ${labels[office.category]}, ${office.address}`}
                  className="block w-full rounded-xl p-3 text-left hover:bg-muted aria-pressed:bg-accent aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-ring"
                  onClick={() => select(office.id)}
                >
                  <span className="block text-sm font-medium">
                    <span
                      className="office-dot mr-2"
                      data-category={office.category}
                      aria-hidden="true"
                    />
                    {labels[office.category]}
                  </span>
                  <span className="mt-1 block font-semibold">{office.name}</span>
                  <span className="block text-sm text-muted-foreground">{office.address}</span>
                </button>
                {office.url && (
                  <a
                    className="mx-3 mb-3 inline-block text-sm underline underline-offset-4"
                    href={office.url}
                  >
                    Scheda ufficiale <span className="sr-only">di {office.name}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
