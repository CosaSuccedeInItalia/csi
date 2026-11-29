import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Map as LibreMap, Popup as LibrePopup } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';

import { createOfficePopup } from './map-canvas';
import { municipalMapSchema, type Office } from './map-data';

class PopupStub {
  static instances: PopupStub[] = [];
  readonly options: unknown;
  coordinates: [number, number] | undefined;
  content: HTMLElement | undefined;
  map: unknown;
  removed = false;

  constructor(options: unknown) {
    this.options = options;
    PopupStub.instances.push(this);
  }

  setLngLat(coordinates: [number, number]) {
    this.coordinates = coordinates;
    return this;
  }

  setDOMContent(content: HTMLElement) {
    this.content = content;
    return this;
  }

  addTo(map: unknown) {
    this.map = map;
    return this;
  }

  remove() {
    this.removed = true;
    return this;
  }
}

const office: Office = {
  id: 'anagrafe-tibaldi',
  name: 'Servizi anagrafici - Municipio 5',
  category: 'anagrafe',
  address: 'viale Tibaldi 41',
  longitude: 9.183193999677986,
  latitude: 45.444604000168425,
  sourceId: 'offices',
  details: {
    contacts: [
      {
        type: 'phone',
        label: 'Telefono',
        value: '020202',
        sourceUrl: 'https://example.org/contatti',
      },
    ],
  },
};

describe('popup sede sulla mappa', () => {
  it('ancora una sola vignetta al punto selezionato e conserva le azioni accessibili', () => {
    PopupStub.instances = [];
    const onDismiss = vi.fn();
    const onShowDetails = vi.fn();
    const map = {} as LibreMap;

    createOfficePopup(
      PopupStub as unknown as typeof LibrePopup,
      map,
      office,
      onDismiss,
      onShowDetails,
    );

    expect(PopupStub.instances).toHaveLength(1);
    const popup = PopupStub.instances[0];
    expect(popup?.coordinates).toEqual([office.longitude, office.latitude]);
    expect(popup?.map).toBe(map);
    expect(popup?.options).toMatchObject({
      closeButton: false,
      closeOnClick: false,
      closeOnMove: false,
      offset: 22,
      className: 'fleet-map-callout-popup',
    });
    expect(popup?.content).toHaveTextContent('Servizi anagrafici - Municipio 5');
    expect(popup?.content).toHaveTextContent('Anagrafe');
    expect(popup?.content).toHaveTextContent('viale Tibaldi 41');

    popup?.content?.querySelector<HTMLButtonElement>('.fleet-map-callout-close')?.click();
    popup?.content?.querySelector<HTMLButtonElement>('.fleet-map-callout-details')?.click();

    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onShowDetails).toHaveBeenCalledExactlyOnceWith(office.id);
  });

  it('mantiene la categoria e la coordinata corrette tra le due sedi vicine di Tibaldi 41', () => {
    PopupStub.instances = [];
    const mapData = municipalMapSchema.parse(
      JSON.parse(
        readFileSync(path.join(process.cwd(), 'src/features/comuni/maps/data/015146.json'), 'utf8'),
      ),
    );
    const municipality = mapData.offices.find(
      (candidate) => candidate.id === 'milano-ds1299-viale-tibaldi-41',
    );
    const registry = mapData.offices.find(
      (candidate) => candidate.id === 'milano-ds549-viale-tibaldi-41',
    );
    expect(municipality).toBeDefined();
    expect(registry).toBeDefined();

    createOfficePopup(
      PopupStub as unknown as typeof LibrePopup,
      {} as LibreMap,
      registry!,
      vi.fn(),
      vi.fn(),
    );

    const popup = PopupStub.instances[0];
    expect(PopupStub.instances).toHaveLength(1);
    expect(popup?.coordinates).toEqual([registry!.longitude!, registry!.latitude!]);
    expect(popup?.content?.querySelector('.fleet-map-callout-category')).toHaveTextContent(
      'Anagrafe',
    );
    expect(popup?.content).toHaveTextContent('viale Tibaldi 41');
    expect(Math.abs(municipality!.longitude! - registry!.longitude!)).toBeLessThan(0.00001);
    expect(Math.abs(municipality!.latitude! - registry!.latitude!)).toBeLessThan(0.00001);
  });
});
