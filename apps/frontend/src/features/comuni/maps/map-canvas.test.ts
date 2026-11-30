import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Map as LibreMap, Popup as LibrePopup } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';

import { createOfficePopup } from './map-canvas';
import {
  isOfficeDirectoryRecord,
  municipalMapSchema,
  officeMapCountsLabel,
  getVisibleOfficeMapTargets,
  summarizeOfficeMap,
  type Office,
} from './map-data';
import { officeEvidenceLabel } from './office-details';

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

  it('mostra la precisione del segnaposto accanto all’indirizzo', () => {
    PopupStub.instances = [];
    createOfficePopup(
      PopupStub as unknown as typeof LibrePopup,
      {} as LibreMap,
      { ...office, locationPrecision: 'street' },
      office,
      vi.fn(),
      vi.fn(),
    );

    expect(PopupStub.instances[0]?.content).toHaveTextContent('viale Tibaldi 41');
    expect(PopupStub.instances[0]?.content).toHaveTextContent('Posizione indicativa sulla via');
  });

  it('distingue un ingresso documentato dal solo punto civico', () => {
    PopupStub.instances = [];
    createOfficePopup(
      PopupStub as unknown as typeof LibrePopup,
      {} as LibreMap,
      { ...office, locationPrecision: 'entrance' },
      office,
      vi.fn(),
      vi.fn(),
    );

    expect(PopupStub.instances[0]?.content).toHaveTextContent('Ingresso mappato');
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

describe('conteggi mappa con servizi senza sede dichiarata', () => {
  it('separa sedi fisiche, marker e servizi che la pagina non colloca', () => {
    const directory: Office = {
      id: 'serrata-indice',
      name: 'Uffici',
      category: 'ufficio',
      sourceId: 'serrata-source',
      location: {
        status: 'not_declared',
        sourceUrl: 'https://example.org/uffici',
        provenance: { level: 'manual_reviewed', sourceUrl: 'https://example.org/uffici' },
      },
      details: {
        services: [
          {
            id: 'anagrafe',
            name: 'Ufficio Demografico',
            sourceUrl: 'https://example.org/uffici',
            location: {
              status: 'not_declared',
              sourceUrl: 'https://example.org/uffici',
              provenance: {
                level: 'manual_reviewed',
                sourceUrl: 'https://example.org/uffici',
              },
            },
          },
        ],
      },
    };

    expect(isOfficeDirectoryRecord(directory)).toBe(true);
    expect(summarizeOfficeMap([office, directory])).toEqual({
      physicalSiteCount: 1,
      markerCount: 1,
      linkedOfficeCount: 0,
      directoryRecordCount: 1,
      servicesWithoutDeclaredLocation: 1,
    });
    expect(officeMapCountsLabel(summarizeOfficeMap([directory]))).toBe(
      '0 sedi fisiche · 0 con marker · 1 servizio senza sede dichiarata',
    );
    expect(
      officeMapCountsLabel({
        physicalSiteCount: 1,
        markerCount: 1,
        linkedOfficeCount: 0,
        directoryRecordCount: 0,
        servicesWithoutDeclaredLocation: 2,
      }),
    ).toBe('1 sede fisica · 1 con marker · 2 servizi senza sede dichiarata');
  });

  it('conta una sede canonica anche se il filtro mostra solo un ufficio collegato', () => {
    const canonical: Office = {
      id: 'sede-principale',
      name: 'Comune',
      category: 'municipio',
      address: 'Via Roma 1',
      longitude: 8,
      latitude: 45,
      sourceId: 'offices',
    };
    const linked: Office = {
      id: 'ufficio-collegato',
      name: 'Ufficio Tributi',
      category: 'ufficio',
      address: 'Via Roma 1',
      mapTargetId: 'sede-principale',
      sourceId: 'offices',
    };
    const counts = summarizeOfficeMap([linked]);
    expect(counts).toMatchObject({ physicalSiteCount: 1, markerCount: 1, linkedOfficeCount: 1 });
    expect(officeMapCountsLabel(counts)).toBe('1 sede fisica · 1 con marker · 1 ufficio collegato');
    expect(getVisibleOfficeMapTargets([linked], [canonical, linked])).toEqual([canonical]);
  });

  it('accorpa relazioni di sede provate sulla stessa pagina luogo e sullo stesso indirizzo', () => {
    const makeRelatedOffice = (id: string, address: string, sourceSection: string): Office => ({
      id,
      name: id,
      category: 'ufficio',
      address,
      sourceId: 'official-places',
      location: {
        status: 'declared',
        value: address,
        sourceUrl: 'https://comune.example.it/vivere-il-comune/luoghi/palazzo/residenza/',
        sourceSection,
        provenance: {
          level: 'manual_reviewed',
          sourceUrl: 'https://comune.example.it/vivere-il-comune/luoghi/palazzo/residenza/',
        },
      },
    });
    const first = makeRelatedOffice(
      'segreteria',
      "Via Sant'Anna, 21, Ravenna, RA, 48121",
      'Indirizzo della sede principale collegata',
    );
    const second = makeRelatedOffice(
      'protocollo',
      'VIA SANT’ANNA 21 RAVENNA RA 48121',
      'Georeferenziazione della sede collegata',
    );

    expect(summarizeOfficeMap([first, second], [first, second])).toMatchObject({
      physicalSiteCount: 1,
      markerCount: 0,
    });
    expect(summarizeOfficeMap([second], [first, second])).toMatchObject({
      physicalSiteCount: 1,
      markerCount: 0,
    });
  });

  it('mantiene separati civici, pagine generiche e pagine luogo che dichiarano più indirizzi', () => {
    const makePlace = (
      id: string,
      address: string,
      sourceUrl: string,
      sourceSection = 'Georeferenziazione della sede collegata',
    ): Office => ({
      id,
      name: id,
      category: 'ufficio',
      address,
      sourceId: 'official-places',
      location: {
        status: 'declared',
        value: address,
        sourceUrl,
        sourceSection,
        provenance: { level: 'manual_reviewed', sourceUrl },
      },
    });
    const placeUrl = 'https://comune.example.it/schedaLuogo/21';
    const first = makePlace('ufficio-a', 'Via Roma 10, Ravenna', placeUrl);
    const samePageDifferentCivic = makePlace('ufficio-b', 'Via Roma 12, Ravenna', placeUrl);
    const genericUrl = 'https://comune.example.it/amministrazione/uffici';
    const genericA = makePlace('generico-a', 'Via Roma 20, Ravenna', genericUrl);
    const genericB = makePlace('generico-b', 'Via Roma 20, Ravenna', genericUrl);
    const differentPlacePage = makePlace(
      'place-c',
      'Via Roma 30, Ravenna',
      'https://comune.example.it/schedaLuogo/30',
    );
    const differentPlacePageSameAddress = makePlace(
      'place-d',
      'Via Roma 30, Ravenna',
      'https://comune.example.it/schedaLuogo/31',
    );

    expect(
      summarizeOfficeMap([first, samePageDifferentCivic], [first, samePageDifferentCivic])
        .physicalSiteCount,
    ).toBe(2);
    expect(summarizeOfficeMap([genericA, genericB], [genericA, genericB]).physicalSiteCount).toBe(
      2,
    );
    expect(
      summarizeOfficeMap(
        [differentPlacePage, differentPlacePageSameAddress],
        [differentPlacePage, differentPlacePageSameAddress],
      ).physicalSiteCount,
    ).toBe(2);

    const anotherLocationOnSamePage = makePlace('other-location', 'Via Roma 99, Ravenna', placeUrl);
    expect(
      summarizeOfficeMap(
        [
          makePlace('same-page-a', 'Via Roma 40, Ravenna', placeUrl),
          makePlace('same-page-b', 'VIA ROMA, 40 RAVENNA', placeUrl),
        ],
        [
          makePlace('same-page-a', 'Via Roma 40, Ravenna', placeUrl),
          makePlace('same-page-b', 'VIA ROMA, 40 RAVENNA', placeUrl),
          anotherLocationOnSamePage,
        ],
      ).physicalSiteCount,
    ).toBe(2);
  });

  it('mantiene marker e target espliciti quando il gruppo di indirizzo è selezionato da solo', () => {
    const sourceUrl = 'https://comune.example.it/schedaLuogo/21';
    const address = 'Via Roma 1, Ravenna';
    const canonical: Office = {
      id: 'sede-canonica',
      name: 'Sede principale',
      category: 'sede-comunale',
      address,
      longitude: 12,
      latitude: 44,
      sourceId: 'official-places',
      location: {
        status: 'declared',
        value: address,
        sourceUrl,
        provenance: { level: 'manual_reviewed', sourceUrl },
      },
    };
    const linked: Office = {
      id: 'ufficio-collegato-con-indirizzo-dichiarato',
      name: 'Ufficio collegato',
      category: 'ufficio',
      address,
      mapTargetId: canonical.id,
      sourceId: 'official-places',
      location: {
        status: 'declared',
        value: address,
        sourceUrl,
        sourceSection: 'Georeferenziazione della sede collegata',
        provenance: { level: 'manual_reviewed', sourceUrl },
      },
    };

    const counts = summarizeOfficeMap([linked], [canonical, linked]);
    expect(counts).toMatchObject({ physicalSiteCount: 1, markerCount: 1, linkedOfficeCount: 1 });
    expect(getVisibleOfficeMapTargets([linked], [canonical, linked])).toEqual([canonical]);
  });
});

describe('etichette di provenienza automatica', () => {
  it('distingue la riconferma automatica dalla verifica manuale', () => {
    expect(
      officeEvidenceLabel({
        level: 'direct_reconfirmed',
        sourceUrl: 'https://example.org/ufficio',
        verifiedOn: '2026-11-29',
        verificationMethod: 'automatic_exact_comparison',
      }),
    ).toBe('Riconfermato automaticamente il 29 novembre 2026');
  });
});
