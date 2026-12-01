'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';

import { officeEvidenceLabel, OfficeContactsContent, OfficeDetailsContent } from './office-details';
import {
  type HostMunicipalityReference,
  hasOfficeCoordinates,
  getOfficeMapTarget,
  isOfficeDirectoryRecord,
  officeCategoryLabels,
  officeLocationDisclosure,
  officeLocationLabels,
  summarizeOfficeMap,
  type MunicipalMapData,
  type OfficeCategory,
} from './map-data';

const MapCanvas = dynamic(() => import('./map-canvas').then((module) => module.MapCanvas), {
  ssr: false,
  loading: () => (
    <p role="status" className="map-placeholder fleet-map-canvas">
      Caricamento della mappa…
    </p>
  ),
});

export function MapExplorer({
  istatCode,
  boundary,
  offices,
  districts,
  generalContacts,
  sources,
  name,
}: Pick<
  MunicipalMapData,
  'istatCode' | 'boundary' | 'offices' | 'districts' | 'generalContacts' | 'sources'
> & {
  name?: string;
}) {
  const [category, setCategory] = useState<OfficeCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [expandedDetailsOffice, setExpandedDetailsOffice] = useState<string | null>(null);
  const [mode, setMode] = useState<'live' | 'zones'>('live');
  const [panelView, setPanelView] = useState<'explore' | 'feed'>('feed');
  const list = useRef<HTMLUListElement>(null);
  const selectDeepLinkedOffice = useCallback(
    (target: HostMunicipalityReference) => {
      if (target.istatCode !== istatCode || !target.officeId) return;
      const office = offices.find((candidate) => candidate.id === target.officeId);
      if (!office) return;
      setCategory('all');
      setSearch('');
      setSelected(office.id);
      setExpandedDetailsOffice(null);
      setPanelView('feed');
    },
    [istatCode, offices],
  );
  const selectDeepLinkedOfficeRef = useRef(selectDeepLinkedOffice);
  useEffect(() => {
    selectDeepLinkedOfficeRef.current = selectDeepLinkedOffice;
  }, [selectDeepLinkedOffice]);
  const dismissSelection = useCallback(() => {
    if (selected) {
      const selectedOffice = offices.find((office) => office.id === selected);
      const markerId = selectedOffice?.mapTargetId ?? selected;
      window.requestAnimationFrame(() => {
        Array.from(document.querySelectorAll<HTMLButtonElement>('.office-marker'))
          .find((marker) => marker.dataset.officeId === markerId)
          ?.focus();
      });
    }
    setSelected(null);
  }, [offices, selected]);
  const showOfficeDetails = useCallback((id: string) => {
    setSelected(id);
    setExpandedDetailsOffice(id);
    setPanelView('feed');
  }, []);
  const query = search.trim().toLocaleLowerCase('it');
  const visible = offices.filter(
    (office) =>
      (category === 'all' || office.category === category) &&
      (office.name + ' ' + (office.address ?? '') + ' ' + officeLocationDisclosure(office))
        .toLocaleLowerCase('it')
        .includes(query),
  );
  const selectFromMap = useCallback(
    (id: string) => {
      const selectedOffice =
        visible.find((office) => office.id === id) ??
        visible.find((office) => getOfficeMapTarget(office, offices)?.id === id) ??
        offices.find((office) => office.id === id);
      if (!selectedOffice) return;
      setSelected(selectedOffice.id);
      setExpandedDetailsOffice(null);
      setPanelView('feed');
    },
    [offices, visible],
  );
  useEffect(() => {
    const selectFromFragment = () => {
      const prefix = '#sede-';
      if (!window.location.hash.startsWith(prefix)) return;
      let officeId: string;
      try {
        officeId = decodeURIComponent(window.location.hash.slice(prefix.length));
      } catch {
        return;
      }
      selectDeepLinkedOfficeRef.current({ istatCode, name: '', officeId });
    };
    selectFromFragment();
    window.addEventListener('hashchange', selectFromFragment);
    window.addEventListener('popstate', selectFromFragment);
    return () => {
      window.removeEventListener('hashchange', selectFromFragment);
      window.removeEventListener('popstate', selectFromFragment);
    };
  }, [istatCode]);
  const visibleCounts = summarizeOfficeMap(visible, offices);
  const visibleOtherRecordCount =
    visible.length -
    visibleCounts.physicalSiteCount -
    visibleCounts.linkedOfficeCount -
    visibleCounts.directoryRecordCount;
  const current = visible.find((office) => office.id === selected);
  const categories = Array.from(new Set(offices.map((office) => office.category)));
  const suggestions: Array<{ value: OfficeCategory | 'all'; label: string }> = [
    { value: 'all', label: 'Tutte le sedi' },
    ...categories.map((value) => ({ value, label: officeCategoryLabels[value] })),
  ];

  useEffect(() => {
    if (!current) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissSelection();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [current, dismissSelection]);

  useEffect(() => {
    if (!current || panelView !== 'feed') return;
    const panel = list.current;
    const item = Array.from(panel?.children ?? []).find(
      (element) => (element as HTMLElement).dataset.officeId === current.id,
    );
    if (item && panel && panel.scrollHeight > panel.clientHeight) {
      const bounds = panel.getBoundingClientRect();
      const row = item.getBoundingClientRect();
      panel.scrollTop +=
        Math.min(0, row.top - bounds.top) + Math.max(0, row.bottom - bounds.bottom);
    }
  }, [current, panelView]);

  useEffect(() => {
    if (!expandedDetailsOffice || panelView !== 'feed') return;
    const item = Array.from(list.current?.children ?? []).find(
      (element) => (element as HTMLElement).dataset.officeId === expandedDetailsOffice,
    );
    item?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [expandedDetailsOffice, panelView]);

  return (
    <div className="fleet-map-workspace">
      <div className="fleet-map-deck">
        <fieldset className="fleet-tabs">
          <legend className="sr-only">Vista mappa</legend>
          {(
            [
              ['live', 'Live'],
              ...(districts?.length ? ([['zones', 'Zones']] as const) : []),
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="fleet-tab">
              <input
                className="sr-only"
                type="radio"
                name={`map-view-${name ?? 'comune'}`}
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
              {mode === 'live' ? `${name ?? 'Comune'} · Live` : `${name ?? 'Comune'} · Zones`}
            </span>
            <ul aria-label="Legenda" className="fleet-legend">
              {categories.map((category) => (
                <li key={category}>
                  <span className="office-dot" data-category={category} aria-hidden="true" />{' '}
                  {officeCategoryLabels[category]}
                </li>
              ))}
              {!!districts?.length && (
                <li>
                  <span className="fleet-district-key" aria-hidden="true" /> Confini delle zone
                </li>
              )}
            </ul>
          </div>
          <MapCanvas
            boundary={boundary}
            districts={districts}
            offices={visible}
            allOffices={offices}
            selected={current}
            onSelect={selectFromMap}
            onDismiss={dismissSelection}
            onShowDetails={showOfficeDetails}
            mode={mode}
            districtCount={districts?.length ?? 0}
            name={name ?? 'Comune'}
          />
        </div>
      </div>

      <section
        aria-labelledby="office-list-heading"
        className={`fleet-office-panel ${panelView === 'feed' ? 'fleet-office-panel--feed' : ''}`}
      >
        <div className="fleet-office-header">
          <h3 id="office-list-heading" className="font-semibold">
            {name ?? 'Comune'}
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
              aria-pressed={panelView === 'feed'}
              onClick={() => setPanelView('feed')}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 3.5h11v2h-11zm0 3.5h11v2h-11zm0 3.5h7v2h-7z" />
              </svg>{' '}
              Feed <span>{visible.length}</span>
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
              <h4>Esplora {name ?? 'il comune'}</h4>
              <p>Trova una sede comunale o inquadra i confini disponibili sulla mappa.</p>
              <button
                type="button"
                className="fleet-beacon-primary"
                onClick={() => {
                  setCategory('all');
                  setSearch('');
                  setSelected(null);
                  setExpandedDetailsOffice(null);
                  setPanelView('feed');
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
                      setExpandedDetailsOffice(null);
                      setPanelView('feed');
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
          <div className="fleet-office-results">
            <p className="sr-only" role="status">
              {visibleCounts.physicalSiteCount === 1
                ? '1 sede fisica trovata'
                : `${visibleCounts.physicalSiteCount} sedi fisiche trovate`}
              {visibleCounts.directoryRecordCount > 0 &&
                ` · ${visibleCounts.directoryRecordCount} ${visibleCounts.directoryRecordCount === 1 ? 'indice uffici' : 'indici uffici'}`}
              {visibleOtherRecordCount > 0 &&
                ` · ${visibleOtherRecordCount} ${visibleOtherRecordCount === 1 ? 'altra scheda' : 'altre schede'}`}
              {current && <span className="sr-only"> · Selezionata: {current.name}</span>}
            </p>
            {generalContacts && (
              <section className="fleet-feed-card fleet-general-contacts">
                <h4>
                  {generalContacts.contacts.some((contact) => contact.type === 'address')
                    ? 'Indirizzo e recapiti generali del Comune'
                    : 'Recapiti generali del Comune'}
                </h4>
                {officeEvidenceLabel(generalContacts.provenance, generalContacts.verifiedOn) && (
                  <p className="fleet-feed-detail">
                    {officeEvidenceLabel(generalContacts.provenance, generalContacts.verifiedOn)}
                  </p>
                )}
                <OfficeContactsContent
                  contacts={generalContacts.contacts}
                  title="Contatti generali"
                />
              </section>
            )}
            {visible.length === 0 ? (
              <p className="fleet-office-empty">Nessuna sede corrisponde alla ricerca.</p>
            ) : (
              <ul ref={list} className="fleet-office-list fleet-feed-list">
                {visible.map((office) => (
                  <li key={office.id} data-office-id={office.id}>
                    <article
                      id={`sede-${encodeURIComponent(office.id)}`}
                      tabIndex={-1}
                      className="fleet-feed-card"
                    >
                      <div className="fleet-feed-card-top">
                        <span className="fleet-feed-category" data-category={office.category}>
                          {!office.isMainOffice && (
                            <span
                              className="office-dot"
                              data-category={office.category}
                              aria-hidden="true"
                            />
                          )}
                          {isOfficeDirectoryRecord(office)
                            ? 'Indice degli uffici'
                            : officeCategoryLabels[office.category]}
                        </span>
                        <span className="fleet-feed-detail">
                          {office.isMainOffice ? 'Sede principale' : (name ?? 'Comune')}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-pressed={current?.id === office.id}
                        aria-label={`${office.name}, ${isOfficeDirectoryRecord(office) ? 'Indice degli uffici' : officeCategoryLabels[office.category]}, ${officeLocationDisclosure(office)}`}
                        className="fleet-feed-name"
                        onClick={() => selectFromMap(office.id)}
                      >
                        {office.name}
                      </button>
                      {office.provenance && (
                        <p className="fleet-feed-detail fleet-address-provenance">
                          Nome sede ·{' '}
                          {officeEvidenceLabel(office.provenance) ?? 'data non indicata'} ·{' '}
                          <a href={office.provenance.sourceUrl}>Fonte</a>
                        </p>
                      )}
                      {office.address && <p className="fleet-feed-address">{office.address}</p>}
                      {office.addressSourceId && (
                        <p className="fleet-feed-detail fleet-address-provenance">
                          Indirizzo ·{' '}
                          {officeEvidenceLabel(
                            office.addressProvenance,
                            office.addressConsultedOn,
                          ) ?? 'data non indicata'}
                          {' · '}
                          <a
                            aria-label={`Fonte dell'indirizzo di ${office.name}`}
                            href={
                              sources.find((source) => source.id === office.addressSourceId)?.url
                            }
                          >
                            Fonte
                          </a>
                        </p>
                      )}
                      {office.locationPrecision && (
                        <p className="fleet-feed-detail">
                          {officeLocationLabels[office.locationPrecision]}
                        </p>
                      )}
                      <div className="fleet-feed-actions">
                        {hasOfficeCoordinates(office) || getOfficeMapTarget(office, offices) ? (
                          <button
                            type="button"
                            className="fleet-feed-action"
                            aria-pressed={current?.id === office.id}
                            aria-label={`Mostra ${office.name} sulla mappa`}
                            onClick={() => selectFromMap(office.id)}
                          >
                            Mostra sulla mappa
                          </button>
                        ) : null}
                        {office.details && (
                          <button
                            type="button"
                            className="fleet-feed-action"
                            aria-expanded={expandedDetailsOffice === office.id}
                            aria-controls={`office-details-${encodeURIComponent(office.id)}`}
                            onClick={() =>
                              expandedDetailsOffice === office.id
                                ? setExpandedDetailsOffice(null)
                                : showOfficeDetails(office.id)
                            }
                          >
                            Orari e contatti
                          </button>
                        )}
                        {office.url && (
                          <a className="fleet-feed-source" href={office.url}>
                            Scheda ufficiale <span className="sr-only">di {office.name}</span>
                          </a>
                        )}
                      </div>
                      {(office.addressNote ||
                        !office.address ||
                        (!hasOfficeCoordinates(office) &&
                          !getOfficeMapTarget(office, offices))) && (
                        <p className="fleet-office-no-location">
                          {office.addressNote ??
                            (!office.address
                              ? officeLocationDisclosure(office)
                              : 'Coordinate non disponibili: sede consultabile nell’elenco, senza marker.')}
                        </p>
                      )}
                      {office.details && expandedDetailsOffice === office.id && (
                        <OfficeDetailsContent
                          id={`office-details-${encodeURIComponent(office.id)}`}
                          officeName={office.name}
                          details={office.details}
                          location={office.location}
                          onHostMunicipalityNavigate={selectDeepLinkedOffice}
                        />
                      )}
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {panelView === 'explore' && (
          <form
            className="fleet-office-search"
            onSubmit={(event) => {
              event.preventDefault();
              setPanelView('feed');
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
              onChange={(event) => {
                setSearch(event.target.value);
                setSelected(null);
                setExpandedDetailsOffice(null);
              }}
            />
            <div className="fleet-office-search-actions">
              <button
                type="button"
                className="fleet-search-reset"
                aria-label="Azzera ricerca e filtri"
                onClick={() => {
                  setCategory('all');
                  setSearch('');
                  setExpandedDetailsOffice(null);
                  setPanelView('feed');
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
        )}
      </section>
    </div>
  );
}
