'use client';

import dynamic from 'next/dynamic';
import { useCallback, useRef, useState } from 'react';

import type { MunicipalMapData, OfficeCategory } from './map-data';

const MapCanvas = dynamic(() => import('./map-canvas').then((module) => module.MapCanvas), {
  ssr: false,
  loading: () => (
    <p role="status" className="map-placeholder fleet-map-canvas">
      Caricamento della mappa…
    </p>
  ),
});

const labels: Record<OfficeCategory, string> = { municipio: 'Municipio', anagrafe: 'Anagrafe' };
const categories = [
  { value: 'all', label: 'Tutte le sedi' },
  { value: 'municipio', label: 'Municipi' },
  { value: 'anagrafe', label: 'Anagrafi' },
] as const;

export function MapExplorer({
  boundary,
  offices,
  districts,
  name,
}: Pick<MunicipalMapData, 'boundary' | 'offices' | 'districts'> & { name?: string }) {
  const [category, setCategory] = useState<OfficeCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const selectFromMap = useCallback((id: string) => {
    setSelected(id);
    const item = Array.from(list.current?.children ?? []).find(
      (element) => (element as HTMLElement).dataset.officeId === id,
    );
    const panel = list.current;
    if (item && panel && panel.scrollHeight > panel.clientHeight) {
      const bounds = panel.getBoundingClientRect();
      const row = item.getBoundingClientRect();
      panel.scrollTop +=
        Math.min(0, row.top - bounds.top) + Math.max(0, row.bottom - bounds.bottom);
    }
  }, []);
  const query = search.trim().toLocaleLowerCase('it');
  const visible = offices.filter(
    (office) =>
      (category === 'all' || office.category === category) &&
      (office.name + ' ' + office.address).toLocaleLowerCase('it').includes(query),
  );
  const current = visible.find((office) => office.id === selected);

  return (
    <div className="fleet-map-workspace">
      <div className="fleet-map-deck">
        <fieldset className="fleet-tabs">
          <legend className="sr-only">Categoria</legend>
          {categories.map(({ value, label }) => (
            <label key={value} className="fleet-tab">
              <input
                className="sr-only"
                type="radio"
                name="office-category"
                value={value}
                checked={category === value}
                onChange={() => {
                  setCategory(value);
                  setSelected(null);
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        <div className="fleet-map-frame">
          <div className="fleet-map-top">
            <span className="fleet-map-title" aria-hidden={name ? true : undefined}>
              {name ?? 'Confini comunali'}
            </span>
            <ul aria-label="Legenda" className="fleet-legend">
              <li>
                <span className="office-dot" data-category="municipio" aria-hidden="true" />{' '}
                Municipio
              </li>
              <li>
                <span className="office-dot" data-category="anagrafe" aria-hidden="true" /> Anagrafe
              </li>
              {!!districts?.length && (
                <li>
                  <span className="fleet-district-key" aria-hidden="true" /> Confini dei municipi
                </li>
              )}
            </ul>
          </div>
          <MapCanvas
            boundary={boundary}
            districts={districts}
            offices={visible}
            selected={current?.id}
            onSelect={selectFromMap}
          />
          <a className="fleet-map-source" href="#fonti-cartografiche">
            Fonti cartografiche
          </a>
        </div>
      </div>

      <section aria-labelledby="office-list-heading" className="fleet-office-panel">
        <div className="fleet-office-header">
          <h3 id="office-list-heading" className="font-semibold">
            Sedi comunali
          </h3>
          <span className="fleet-count" role="status">
            {visible.length === 1 ? '1 sede' : visible.length + ' sedi'}
            {current && <span className="sr-only"> · Selezionata: {current.name}</span>}
          </span>
        </div>
        {visible.length === 0 ? (
          <p className="fleet-office-empty">Nessuna sede corrisponde ai filtri.</p>
        ) : (
          <ul ref={list} className="fleet-office-list">
            {visible.map((office) => (
              <li key={office.id} data-office-id={office.id}>
                <button
                  type="button"
                  aria-pressed={current?.id === office.id}
                  aria-label={office.name + ', ' + labels[office.category] + ', ' + office.address}
                  className="fleet-office-button"
                  onClick={() => setSelected(office.id)}
                >
                  <span
                    className="office-dot mt-1"
                    data-category={office.category}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{office.name}</span>
                    <span className="block text-xs text-muted-foreground">{office.address}</span>
                  </span>
                </button>
                {office.url && (
                  <a
                    className="mx-4 mb-2 inline-block text-xs underline underline-offset-4"
                    href={office.url}
                  >
                    Scheda ufficiale <span className="sr-only">di {office.name}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="fleet-office-search">
          <label htmlFor="office-search" className="sr-only">
            Cerca una sede
          </label>
          <input
            id="office-search"
            type="search"
            placeholder="Cerca una sede o un indirizzo"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelected(null);
            }}
          />
        </div>
      </section>
    </div>
  );
}
