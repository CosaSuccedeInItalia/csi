'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { useEffect, useRef, useState } from 'react';
import type { LngLatBoundsLike, Map as LibreMap, Marker as LibreMarker } from 'maplibre-gl';

import type { MunicipalMapData, Office } from './map-data';

type CanvasProps = {
  boundary: MunicipalMapData['boundary'];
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

const fitOptions = { padding: 35, maxZoom: 14, duration: 0 };

export function MapCanvas({ boundary, offices, selected, onSelect }: CanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<{ map: LibreMap; Marker: typeof LibreMarker } | null>(null);
  const [failed, setFailed] = useState(false);
  const markers = useRef<LibreMarker[]>([]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let map: LibreMap | undefined;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const colors = () =>
      media.matches
        ? { background: '#141e28', fill: '#223f49', line: '#79d6cb' }
        : { background: '#e5eeec', fill: '#c2dfd9', line: '#075f59' };
    const repaint = () => {
      if (!map?.getLayer('boundary-line')) return;
      const palette = colors();
      map.setPaintProperty('background', 'background-color', palette.background);
      map.setPaintProperty('boundary-fill', 'fill-color', palette.fill);
      map.setPaintProperty('boundary-line', 'line-color', palette.line);
    };
    const fail = () => {
      if (!disposed) setFailed(true);
    };
    const timer = window.setTimeout(fail, 10_000);
    void import('maplibre-gl')
      .then(({ Map, Marker, setWorkerUrl }) => {
        if (disposed) return;
        setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
        const palette = colors();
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
            },
            layers: [
              {
                id: 'background',
                type: 'background',
                paint: { 'background-color': palette.background },
              },
              {
                id: 'boundary-fill',
                type: 'fill',
                source: 'boundary',
                paint: { 'fill-color': palette.fill },
              },
              {
                id: 'boundary-line',
                type: 'line',
                source: 'boundary',
                paint: { 'line-color': palette.line, 'line-width': 2.5 },
              },
            ],
          },
        });
        map.getCanvas().setAttribute('aria-label', 'Mappa del confine comunale');
        const instance = map;
        map.once('load', () => {
          window.clearTimeout(timer);
          repaint();
          if (!disposed) setEngine({ map: instance, Marker });
        });
        map.on('error', fail);
        map.on('webglcontextlost', fail);
        media.addEventListener('change', repaint);
        return;
      })
      .catch(fail);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      media.removeEventListener('change', repaint);
      map?.remove();
    };
  }, [boundary]);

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
    <div className="relative min-w-0 bg-map">
      <div
        ref={container}
        className="h-[22rem] w-full sm:h-[30rem]"
        aria-hidden={failed || !engine}
        inert={failed || !engine}
      />
      {failed ? (
        <p className="map-placeholder absolute inset-0" role="status">
          Mappa interattiva non disponibile. Puoi consultare e filtrare le sedi nell’elenco.
        </p>
      ) : engine ? (
        <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-2">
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
            onClick={() => engine.map.fitBounds(getBounds(boundary), fitOptions)}
          >
            Inquadra confine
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
