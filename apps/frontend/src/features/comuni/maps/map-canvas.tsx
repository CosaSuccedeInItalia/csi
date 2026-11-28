'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { useEffect, useRef, useState } from 'react';
import type { LngLatBoundsLike, Map as LibreMap, Marker as LibreMarker } from 'maplibre-gl';

import type { MunicipalMapData, Office } from './map-data';

type CanvasProps = {
  boundary: MunicipalMapData['boundary'];
  districts?: MunicipalMapData['districts'];
  offices: Office[];
  selected?: string | undefined;
  onSelect: (id: string) => void;
};

function getBounds(boundary: CanvasProps['boundary']): LngLatBoundsLike {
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
  return [west, south, east, north];
}

const fitOptions = {
  padding: { top: 54, right: 35, bottom: 48, left: 35 },
  maxZoom: 14,
  duration: 0,
};

export function MapCanvas({ boundary, districts, offices, selected, onSelect }: CanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<{ map: LibreMap; Marker: typeof LibreMarker } | null>(null);
  const [failed, setFailed] = useState(false);
  const markers = useRef<LibreMarker[]>([]);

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
      .then(({ Map, Marker, setWorkerUrl }) => {
        if (disposed) return;
        setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
        map = new Map({
          container: element,
          bounds: getBounds(boundary),
          fitBoundsOptions: fitOptions,
          renderWorldCopies: false,
          maxPitch: 0,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          scrollZoom: false,
          attributionControl: false,
          style: {
            version: 8,
            sources: {
              boundary: {
                type: 'geojson',
                data: { type: 'Feature', properties: {}, geometry: boundary },
              },
              districts: {
                type: 'geojson',
                data: {
                  type: 'FeatureCollection',
                  features: (districts ?? []).map(({ name, geometry }) => ({
                    type: 'Feature',
                    properties: { name },
                    geometry,
                  })),
                },
              },
            },
            layers: [
              {
                id: 'background',
                type: 'background',
                paint: { 'background-color': '#191b21' },
              },
              {
                id: 'boundary-fill',
                type: 'fill',
                source: 'boundary',
                paint: { 'fill-color': '#262a35' },
              },
              {
                id: 'districts-fill',
                type: 'fill',
                source: 'districts',
                paint: { 'fill-color': '#8671c3', 'fill-opacity': 0.13 },
              },
              {
                id: 'districts-line',
                type: 'line',
                source: 'districts',
                paint: { 'line-color': '#aa96df', 'line-width': 1.4, 'line-opacity': 0.82 },
              },
              {
                id: 'boundary-line',
                type: 'line',
                source: 'boundary',
                paint: { 'line-color': '#b9a9ea', 'line-width': 2.4 },
              },
            ],
          },
        });
        map.getCanvas().setAttribute('aria-label', 'Mappa del confine comunale');
        const instance = map;
        map.once('load', () => {
          window.clearTimeout(timer);
          if (!disposed) setEngine({ map: instance, Marker });
        });
        map.on('error', fail);
        map.on('webglcontextlost', fail);
        return;
      })
      .catch(fail);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [boundary, districts]);

  useEffect(() => {
    if (!engine || failed) return;
    markers.current = offices.map((office) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'office-marker';
      button.dataset.category = office.category;
      button.setAttribute('aria-label', office.name);
      button.onclick = () => onSelect(office.id);
      button.dataset.officeId = office.id;
      return new engine.Marker({ element: button })
        .setLngLat([office.longitude, office.latitude])
        .addTo(engine.map);
    });
    return () => {
      for (const marker of markers.current) marker.remove();
      markers.current = [];
    };
  }, [engine, failed, offices, onSelect]);

  useEffect(() => {
    if (!engine || failed) return;
    for (const marker of markers.current) {
      const button = marker.getElement();
      const active = button.dataset.officeId === selected;
      button.setAttribute('aria-pressed', String(active));
      button.style.zIndex = active ? '2' : '1';
    }
    const office = offices.find((item) => item.id === selected);
    if (office) engine.map.easeTo({ center: [office.longitude, office.latitude], duration: 0 });
  }, [engine, failed, offices, selected]);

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
      ) : engine ? (
        <div className="fleet-map-controls">
          <button
            className="map-control"
            type="button"
            aria-label="Aumenta zoom"
            onClick={() => engine.map.zoomIn({ duration: 0 })}
          >
            +
          </button>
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
            aria-label="Inquadra confine"
            title="Inquadra confine"
            onClick={() => engine.map.fitBounds(getBounds(boundary), fitOptions)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
            </svg>
          </button>
        </div>
      ) : (
        <p className="map-placeholder absolute inset-0" role="status">
          Caricamento della mappa…
        </p>
      )}
    </div>
  );
}
