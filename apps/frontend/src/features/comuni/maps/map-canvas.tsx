'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { useEffect, useRef, useState } from 'react';
import type {
  LngLatBoundsLike,
  Map as LibreMap,
  Marker as LibreMarker,
  Popup as LibrePopup,
} from 'maplibre-gl';

import {
  hasOfficeCoordinates,
  getOfficeMapTarget,
  getVisibleOfficeMapTargets,
  officeMapCountsLabel,
  officeCategoryLabels,
  officeLocationDisclosure,
  officeLocationLabels,
  summarizeOfficeMap,
  type MunicipalMapData,
  type Office,
} from './map-data';

type CanvasProps = {
  boundary: MunicipalMapData['boundary'];
  districts?: MunicipalMapData['districts'];
  offices: Office[];
  allOffices: Office[];
  selected?: Office | undefined;
  onSelect: (id: string) => void;
  onDismiss: () => void;
  onShowDetails: (id: string) => void;
  mode: 'live' | 'zones';
  districtCount: number;
  name: string;
};

function getBounds(boundary: CanvasProps['boundary'], offices: Office[]): LngLatBoundsLike {
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
  let west = Infinity,
    south = Infinity,
    east = -Infinity,
    north = -Infinity;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (const [x, y] of ring) {
        west = Math.min(west, x);
        south = Math.min(south, y);
        east = Math.max(east, x);
        north = Math.max(north, y);
      }
    }
  }
  for (const office of offices) {
    if (!hasOfficeCoordinates(office)) continue;
    west = Math.min(west, office.longitude);
    south = Math.min(south, office.latitude);
    east = Math.max(east, office.longitude);
    north = Math.max(north, office.latitude);
  }
  return [west, south, east, north];
}

const fitOptions = {
  padding: { top: 54, right: 35, bottom: 48, left: 35 },
  maxZoom: 13,
  duration: 0,
};

export function createOfficePopup(
  Popup: typeof LibrePopup,
  map: LibreMap,
  office: Office,
  target: Office,
  onDismiss: () => void,
  onShowDetails: (id: string) => void,
) {
  if (!hasOfficeCoordinates(target)) {
    throw new Error('Impossibile ancorare il popup: sede senza coordinate.');
  }

  const content = document.createElement('aside');
  content.className = 'fleet-map-callout';
  content.setAttribute('aria-labelledby', 'fleet-map-callout-title');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'fleet-map-callout-close';
  close.setAttribute('aria-label', 'Chiudi dettagli sede');
  close.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>';
  close.addEventListener('click', onDismiss);

  const category = document.createElement('span');
  category.className = 'fleet-map-callout-category';
  category.dataset.category = office.category;
  category.textContent = officeCategoryLabels[office.category];

  const title = document.createElement('h4');
  title.id = 'fleet-map-callout-title';
  title.textContent = office.name;

  const address = document.createElement('p');
  address.textContent = officeLocationDisclosure(office);

  content.append(close, category, title, address);

  if (target.id !== office.id) {
    const precision = document.createElement('p');
    precision.textContent = `Punto condiviso con ${target.name}${target.locationPrecision ? ` · ${officeLocationLabels[target.locationPrecision]}` : ''}`;
    content.append(precision);
  } else if (office.locationPrecision) {
    const precision = document.createElement('p');
    precision.textContent = officeLocationLabels[office.locationPrecision];
    content.append(precision);
  }

  if (office.details) {
    const details = document.createElement('button');
    details.type = 'button';
    details.className = 'fleet-map-callout-details';
    details.textContent = 'Orari e contatti';
    details.addEventListener('click', () => onShowDetails(office.id));
    content.append(details);
  }

  return new Popup({
    closeButton: false,
    closeOnClick: false,
    closeOnMove: false,
    focusAfterOpen: false,
    maxWidth: 'none',
    // Scalar offsets remain relative to MapLibre's chosen auto-anchor, so
    // the popup keeps a gap from the marker even when it flips at map edges.
    offset: 22,
    className: 'fleet-map-callout-popup',
    padding: { top: 12, right: 12, bottom: 12, left: 12 },
  })
    .setLngLat([target.longitude, target.latitude])
    .setDOMContent(content)
    .addTo(map);
}

export function MapCanvas({
  boundary,
  districts,
  offices,
  allOffices,
  selected,
  onSelect,
  onDismiss,
  onShowDetails,
  mode,
  districtCount,
  name,
}: CanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<{
    map: LibreMap;
    Marker: typeof LibreMarker;
    Popup: typeof LibrePopup;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const markers = useRef<LibreMarker[]>([]);
  const popup = useRef<LibrePopup | null>(null);
  const counts = summarizeOfficeMap(offices, allOffices);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let map: LibreMap | undefined;
    const fail = () => {
      if (!disposed) setFailed(true);
    };
    const timer = window.setTimeout(fail, 10_000);
    void import('maplibre-gl')
      .then(({ Map, Marker, Popup, setWorkerUrl }) => {
        if (disposed) return;
        setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
        const bounds = getBounds(boundary, allOffices);
        map = new Map({
          container: element,
          bounds,
          fitBoundsOptions: { ...fitOptions, maxZoom: mode === 'live' ? 14.7 : 13 },
          ...(mode === 'live' ? { pitch: 64, bearing: -16 } : {}),
          renderWorldCopies: false,
          maxPitch: 65,
          pitchWithRotate: true,
          touchPitch: true,
          scrollZoom: false,
          attributionControl: false,
          style: 'https://tiles.openfreemap.org/styles/dark',
        });
        map
          .getCanvas()
          .setAttribute(
            'aria-label',
            `Mappa OpenStreetMap di ${name}, vista ${mode === 'live' ? '3D obliqua' : 'dall’alto'}`,
          );
        const instance = map;
        map.once('style.load', () => {
          window.clearTimeout(timer);
          if (disposed) return;

          instance.addSource('municipal-boundary', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: boundary },
          });
          const firstSymbol = instance
            .getStyle()
            .layers?.find((layer) => layer.type === 'symbol')?.id;
          instance.addLayer(
            {
              id: 'municipal-boundary-fill',
              type: 'fill',
              source: 'municipal-boundary',
              paint: { 'fill-color': '#36d8c0', 'fill-opacity': 0.025 },
            },
            firstSymbol,
          );
          if (districts?.length) {
            instance.addSource('municipal-districts', {
              type: 'geojson',
              data: {
                type: 'FeatureCollection',
                features: districts.map(({ name: districtName, geometry }, index) => ({
                  type: 'Feature' as const,
                  properties: {
                    name: districtName,
                    accent: index % 2 === 0 ? '#37d8c0' : '#f3bc64',
                  },
                  geometry,
                })),
              },
            });
            instance.addLayer(
              {
                id: 'municipal-districts-fill',
                type: 'fill',
                source: 'municipal-districts',
                paint: {
                  'fill-color': ['get', 'accent'],
                  'fill-opacity': mode === 'zones' ? 0.12 : 0.055,
                },
              },
              firstSymbol,
            );
            instance.addLayer(
              {
                id: 'municipal-districts-line',
                type: 'line',
                source: 'municipal-districts',
                paint: {
                  'line-color': ['get', 'accent'],
                  'line-width': mode === 'zones' ? 1.15 : 0.85,
                  'line-opacity': 0.82,
                  'line-dasharray': [2, 2],
                },
              },
              firstSymbol,
            );
          }
          instance.addLayer(
            {
              id: 'municipal-boundary-line',
              type: 'line',
              source: 'municipal-boundary',
              paint: {
                'line-color': '#37d8c0',
                'line-width': 1.1,
                'line-opacity': 0.8,
                'line-dasharray': [2.5, 2],
              },
            },
            firstSymbol,
          );
          if (mode === 'live') {
            const buildingLayer = instance
              .getStyle()
              .layers?.find(
                (layer) => (layer as { 'source-layer'?: string })['source-layer'] === 'building',
              )?.id;
            instance.addLayer(
              {
                id: 'building-3d-csi',
                type: 'fill-extrusion',
                source: 'openmaptiles',
                'source-layer': 'building',
                minzoom: 12,
                paint: {
                  'fill-extrusion-color': '#514d5a',
                  'fill-extrusion-opacity': 0.96,
                  'fill-extrusion-base': [
                    'coalesce',
                    ['to-number', ['get', 'render_min_height']],
                    0,
                  ],
                  'fill-extrusion-height': ['coalesce', ['to-number', ['get', 'render_height']], 9],
                },
              },
              buildingLayer,
            );
          }
          setEngine({ map: instance, Marker, Popup });
        });
        map.on('error', fail);
        map.on('webglcontextlost', fail);
      })
      .catch(fail);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [allOffices, boundary, districts, mode, name]);

  useEffect(() => {
    if (!engine || failed) return;
    markers.current = getVisibleOfficeMapTargets(offices, allOffices).map((office) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'office-marker';
      button.dataset.category = office.category;
      button.setAttribute(
        'aria-label',
        [
          office.name,
          officeCategoryLabels[office.category],
          officeLocationDisclosure(office),
          office.locationPrecision && officeLocationLabels[office.locationPrecision],
        ]
          .filter(Boolean)
          .join(', '),
      );
      button.onclick = () => onSelect(office.id);
      button.dataset.officeId = office.id;
      button.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="marker-disc" cx="12" cy="12" r="10.25"/><path class="marker-pin" d="M12 17s-3.6-3.3-3.6-6.6a3.6 3.6 0 1 1 7.2 0C15.6 13.7 12 17 12 17Z"/><circle class="marker-core" cx="12" cy="10.4" r="1.15"/></svg>';
      return new engine.Marker({ element: button, anchor: 'center' })
        .setLngLat([office.longitude, office.latitude])
        .addTo(engine.map);
    });
    return () => {
      for (const marker of markers.current) marker.remove();
      markers.current = [];
    };
  }, [allOffices, engine, failed, offices, onSelect]);

  useEffect(() => {
    if (!engine || failed) return;
    for (const marker of markers.current) {
      const button = marker.getElement();
      const active =
        button.dataset.officeId ===
        (selected ? getOfficeMapTarget(selected, allOffices)?.id : undefined);
      button.setAttribute('aria-pressed', String(active));
      button.style.zIndex = active ? '10' : '1';
    }
    const target = selected ? getOfficeMapTarget(selected, allOffices) : undefined;
    if (target && hasOfficeCoordinates(target)) {
      engine.map.easeTo({ center: [target.longitude, target.latitude], zoom: 15.2, duration: 500 });
    }
  }, [allOffices, engine, failed, offices, selected]);

  useEffect(() => {
    const target = selected ? getOfficeMapTarget(selected, allOffices) : undefined;
    if (!engine || failed || !selected || !target) {
      popup.current?.remove();
      popup.current = null;
      return;
    }

    const currentPopup = createOfficePopup(
      engine.Popup,
      engine.map,
      selected,
      target,
      onDismiss,
      onShowDetails,
    );
    popup.current = currentPopup;
    return () => {
      currentPopup.remove();
      if (popup.current === currentPopup) popup.current = null;
    };
  }, [allOffices, engine, failed, onDismiss, onShowDetails, selected]);

  return (
    <div className="fleet-map-canvas relative min-w-0 bg-map">
      <div
        ref={container}
        className="size-full"
        aria-hidden={failed || !engine}
        inert={failed || !engine}
      />
      {failed ? (
        <p className="map-placeholder absolute inset-0" role="status">
          Mappa interattiva non disponibile. Puoi consultare e filtrare le sedi nell’elenco.
        </p>
      ) : !engine ? (
        <p className="map-placeholder absolute inset-0" role="status">
          Caricamento della mappa…
        </p>
      ) : null}
      <div className="fleet-map-footer">
        <span className="fleet-map-counts">
          {officeMapCountsLabel(counts)}
          {districtCount > 0 && <> · {districtCount} zone</>}
        </span>
        <div className="fleet-map-attribution" aria-label="Attribuzione cartografica">
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
          <span aria-hidden="true">·</span>
          <a href="https://openmaptiles.org/">© OpenMapTiles</a>
          <span aria-hidden="true">·</span>
          <a href="https://openfreemap.org/">OpenFreeMap</a>
          <span className="fleet-map-attribution-divider" aria-hidden="true">
            |
          </span>
          <a href="#fonti-cartografiche">Fonti del comune</a>
        </div>
        {engine && !failed && (
          <div className="fleet-map-controls">
            <button
              className="map-control"
              type="button"
              aria-label="Riduci zoom"
              onClick={() => engine.map.zoomOut({ duration: 0 })}
            >
              −
            </button>
            <button
              className="map-control"
              type="button"
              aria-label="Aumenta zoom"
              onClick={() => engine.map.zoomIn({ duration: 0 })}
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
