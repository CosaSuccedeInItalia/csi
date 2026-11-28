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
const suggestions = [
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
  const [mode, setMode] = useState<'live' | 'zones'>('live');
  const [panelView, setPanelView] = useState<'explore' | 'offices'>('explore');
  const list = useRef<HTMLUListElement>(null);
  const selectFromMap = useCallback((id: string) => {
    setSelected(id);
    setPanelView('offices');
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
          <legend className="sr-only">Vista mappa</legend>
          {(
            [
              ['live', 'Live'],
              ['zones', 'Zones'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="fleet-tab">
              <input
                className="sr-only"
                type="radio"
                name="map-view"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        <div className="fleet-map-frame">
          <div className="fleet-map-top">
            <span className="fleet-map-title">
              {mode === 'live' ? 'Milano · Live' : 'Municipi di Milano'}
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
            mode={mode}
            districtCount={districts?.length ?? 0}
          />
        </div>
      </div>

      <section aria-labelledby="office-list-heading" className="fleet-office-panel">
        <div className="fleet-office-header">
          <h3 id="office-list-heading" className="font-semibold">
            {name ?? 'Milano'}
          </h3>
          <div className="fleet-panel-switch" role="group" aria-label="Contenuto pannello">
            <button
              type="button"
              aria-pressed={panelView === 'explore'}
              onClick={() => setPanelView('explore')}
            >
              Esplora
            </button>
            <button
              type="button"
              aria-pressed={panelView === 'offices'}
              onClick={() => setPanelView('offices')}
            >
              Sedi <span>{visible.length}</span>
            </button>
          </div>
        </div>

        {panelView === 'explore' ? (
          <div className="fleet-beacon-view">
            <div className="fleet-beacon-center">
              <div className="fleet-beacon-mark" aria-hidden="true">
                <svg viewBox="0 0 88 56" fill="none">
                  <rect x="6" y="7" width="51" height="32" rx="12" />
                  <path d="m19 39-4 9 14-9" />
                  <path d="M21 19h24M21 27h17" />
                  <rect x="40" y="21" width="42" height="27" rx="10" />
                  <path d="m67 48 7 5-1-8M50 31h21M50 38h14" />
                </svg>
              </div>
              <h4>Esplora Milano</h4>
              <p>Trova una sede comunale o inquadra i municipi sulla mappa.</p>
              <button
                type="button"
                className="fleet-beacon-primary"
                onClick={() => {
                  setCategory('all');
                  setSearch('');
                  setPanelView('offices');
                }}
              >
                Mostra tutte le sedi <span aria-hidden="true">↗</span>
              </button>
              <div className="fleet-beacon-suggestions" aria-label="Filtri rapidi per categoria">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.value}
                    type="button"
                    aria-pressed={category === suggestion.value}
                    onClick={() => {
                      setCategory(suggestion.value);
                      setSelected(null);
                      setPanelView('offices');
                    }}
                  >
                    {suggestion.label}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="fleet-office-results">
              <div className="fleet-office-summary" role="status">
                {visible.length === 1 ? '1 sede trovata' : `${visible.length} sedi trovate`}
                {current && <span className="sr-only"> · Selezionata: {current.name}</span>}
              </div>
              {visible.length === 0 ? (
                <p className="fleet-office-empty">Nessuna sede corrisponde alla ricerca.</p>
              ) : (
                <ul ref={list} className="fleet-office-list">
                  {visible.map((office) => (
                    <li key={office.id} data-office-id={office.id}>
                      <button
                        type="button"
                        aria-pressed={current?.id === office.id}
                        aria-label={
                          office.name + ', ' + labels[office.category] + ', ' + office.address
                        }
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
                          <span className="block text-xs text-muted-foreground">
                            {office.address}
                          </span>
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
            </div>
          </>
        )}

        <form
          className="fleet-office-search"
          onSubmit={(event) => {
            event.preventDefault();
            setPanelView('offices');
          }}
        >
          <label htmlFor="office-search" className="sr-only">
            Cerca una sede
          </label>
          <input
            id="office-search"
            type="search"
            placeholder="Cerca tra le sedi comunali"
            value={search}
            onFocus={() => setPanelView('offices')}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelected(null);
            }}
          />
          <div className="fleet-office-search-actions">
            <button
              type="button"
              className="fleet-search-reset"
              aria-label="Mostra tutte le sedi"
              onClick={() => {
                setCategory('all');
                setSearch('');
                setPanelView('offices');
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
            <button
              type="submit"
              className="fleet-search-submit"
              aria-label="Mostra risultati della ricerca"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
