import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadMunicipalMap } from './load-map-data';
import {
  hasOfficeCoordinates,
  getOfficeMapTarget,
  municipalMapSchema,
  type MunicipalMapData,
  type Office,
} from './map-data';
import { MunicipalMap } from './municipal-map';

vi.mock('server-only', () => ({}));
vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));
vi.mock('next/dynamic', () => ({
  default: () =>
    function TestCanvas({
      offices,
      allOffices,
      selected,
      onSelect,
      onDismiss,
      onShowDetails,
    }: {
      offices: Office[];
      allOffices: Office[];
      selected?: Office;
      onSelect: (id: string) => void;
      onDismiss: () => void;
      onShowDetails: (id: string) => void;
    }) {
      return (
        <div>
          {allOffices
            .filter((office) =>
              offices.some((visible) => getOfficeMapTarget(visible, allOffices)?.id === office.id),
            )
            .filter(hasOfficeCoordinates)
            .map((office) => (
              <button
                type="button"
                key={office.id}
                className="office-marker"
                data-office-id={office.id}
                aria-pressed={
                  office.id ===
                  (selected ? getOfficeMapTarget(selected, allOffices)?.id : undefined)
                }
                onClick={() => onSelect(office.id)}
              >
                Mappa: {office.name}
              </button>
            ))}
          {selected && (
            <aside aria-label="Dettagli sede sulla mappa">
              <h2>{selected.name}</h2>
              <p>{selected.address}</p>
              <button type="button" onClick={onDismiss}>
                Chiudi dettagli sede
              </button>
              {selected.details && (
                <button type="button" onClick={() => onShowDetails(selected.id)}>
                  Orari e contatti sulla mappa
                </button>
              )}
            </aside>
          )}
        </div>
      );
    },
}));

const source = {
  url: 'https://example.org/data',
  license: 'Licenza di prova',
  licenseUrl: 'https://example.org/license',
  referenceDate: '2026-01-01',
};
const fixture: MunicipalMapData = {
  istatCode: '999999',
  boundary: {
    type: 'Polygon',
    coordinates: [
      [
        [9, 45],
        [10, 45],
        [10, 46],
        [9, 45],
      ],
    ],
  },
  offices: [
    {
      id: 'a',
      name: 'Centro',
      category: 'municipio',
      address: 'Indirizzo di prova',
      longitude: 9.5,
      latitude: 45.2,
      sourceId: 'offices',
    },
    {
      id: 'b',
      name: 'Nord',
      category: 'anagrafe',
      address: 'Indirizzo di prova',
      longitude: 9.5,
      latitude: 45.3,
      sourceId: 'offices',
      url: 'https://example.org/office',
    },
    {
      id: 'service-c',
      name: 'Ufficio Cultura',
      category: 'ufficio',
      address: 'Strada San Giuseppe Benedetto Cottolengo 12',
      mapTargetId: 'a',
      sourceId: 'offices',
      details: {
        contacts: [
          {
            type: 'phone',
            label: 'Telefono',
            value: '011 123456',
            sourceUrl: 'https://example.org/office',
          },
        ],
      },
    },
  ],
  sources: [
    { ...source, id: 'boundary', kind: 'boundary', name: 'Confine di prova' },
    { ...source, id: 'offices', kind: 'offices', name: 'Sedi di prova', referenceDate: null },
  ],
};

describe('cartografia comunale', () => {
  beforeEach(() => {
    vi.mocked(readFile).mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('legge solo il file richiesto e rifiuta codici incoerenti', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    await expect(loadMunicipalMap('999999')).resolves.toMatchObject({ state: 'available' });
    expect(readFile).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/[/\\]999999\.json$/),
      'utf8',
    );
    await expect(loadMunicipalMap('015146')).resolves.toEqual({ state: 'unavailable' });
    await expect(loadMunicipalMap('../015146')).resolves.toEqual({ state: 'missing' });
    expect(readFile).toHaveBeenCalledTimes(2);
  });

  it('distingue il file non presente dai dati non leggibili', async () => {
    vi.mocked(readFile).mockRejectedValueOnce(Object.assign(new Error(), { code: 'ENOENT' }));
    await expect(loadMunicipalMap('058091')).resolves.toEqual({ state: 'missing' });

    vi.mocked(readFile).mockResolvedValueOnce('{json non valido');
    await expect(loadMunicipalMap('058091')).resolves.toEqual({ state: 'unavailable' });

    vi.mocked(readFile).mockRejectedValueOnce(new Error('EACCES'));
    await expect(loadMunicipalMap('058091')).resolves.toEqual({ state: 'unavailable' });
  });

  it('usa il dataset Milano incluso e il directory override per gli altri comuni', async () => {
    const configuredDir = path.resolve(process.cwd(), 'external-municipal-maps');
    vi.stubEnv('CSI_MUNICIPAL_MAP_DIR', configuredDir);
    vi.mocked(readFile).mockImplementation(async (filePath) => {
      const data = String(filePath).endsWith('015146.json')
        ? { ...fixture, istatCode: '015146' }
        : fixture;
      return JSON.stringify(data);
    });

    await expect(loadMunicipalMap('015146')).resolves.toMatchObject({ state: 'available' });
    await expect(loadMunicipalMap('999999')).resolves.toMatchObject({ state: 'available' });

    expect(readFile).toHaveBeenNthCalledWith(
      1,
      path.join(process.cwd(), 'src/features/comuni/maps/data', '015146.json'),
      'utf8',
    );
    expect(readFile).toHaveBeenNthCalledWith(2, path.join(configuredDir, '999999.json'), 'utf8');
  });

  it('valida il dataset Milano completo e conserva fonti e sedi rettificate', () => {
    const actual = municipalMapSchema.parse(
      JSON.parse(
        readFileSync(path.join(process.cwd(), 'src/features/comuni/maps/data/015146.json'), 'utf8'),
      ),
    );
    const municipio1 = actual.offices.find(
      (office) => office.id === 'milano-ds1299-via-guglielmo-marconi-2',
    );
    const anagrafeConAppuntamento = actual.offices.find(
      (office) =>
        office.category === 'anagrafe' &&
        office.details?.openingHours?.some((group) => group.appointmentRequired),
    );
    const accessHours = actual.offices.filter((office) =>
      office.details?.openingHours?.some((group) => !/telefonate/i.test(group.label)),
    );
    const telephoneHours = actual.offices.flatMap(
      (office) =>
        office.details?.openingHours?.filter((group) => /telefonate/i.test(group.label)) ?? [],
    );

    expect(actual.offices).toHaveLength(22);
    expect(actual.offices.filter((office) => office.details?.contacts?.length)).toHaveLength(22);
    expect(accessHours).toHaveLength(20);
    expect(accessHours.filter((office) => office.category === 'anagrafe')).toHaveLength(13);
    expect(accessHours.filter((office) => office.category === 'municipio')).toHaveLength(7);
    expect(telephoneHours).toHaveLength(3);
    expect(municipio1).toMatchObject({
      name: 'Municipio 1 - Centro storico',
      address: 'Via Dogana 2',
      locationSourceId: 'milano-ds634',
    });
    expect(anagrafeConAppuntamento?.details?.openingHours?.[0]?.sourceUrl).toMatch(/^https:\/\//);
    expect(anagrafeConAppuntamento?.details?.contacts?.[0]?.value).toBe('020202');
  });

  it('sincronizza la selezione, filtra le sedi e mostra le fonti', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    fireEvent.click(screen.getByRole('button', { name: 'Mappa: Nord' }));
    expect(
      screen.getByRole('complementary', { name: 'Dettagli sede sulla mappa' }),
    ).toHaveTextContent('Indirizzo di prova');
    expect(screen.getByRole('button', { name: /Nord, Anagrafe/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Dettagli sede sulla mappa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mappa: Nord' }));
    fireEvent.click(screen.getByRole('button', { name: /Centro, Municipio/ }));
    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anagrafe' }));
    expect(screen.queryByRole('button', { name: /Centro/ })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('1 sede');
    expect(screen.getByRole('link', { name: 'Scheda ufficiale di Nord' })).toHaveAttribute(
      'href',
      'https://example.org/office',
    );
    expect(screen.getByText(/1 gennaio 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Data non indicata/)).toBeInTheDocument();
  });

  it('apre con la vista Live e mantiene la lista completa disponibile', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    expect(screen.getByRole('radio', { name: 'Live' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Zones' })).toBeNull();
    expect(screen.getByRole('button', { name: /Feed/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Mostra Nord sulla mappa' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Feed/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca una sede' }), {
      target: { value: 'Nord' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mostra risultati della ricerca' }));
    expect(screen.getByRole('button', { name: /^Feed/ })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Nord, Anagrafe/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Centro, Municipio/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    fireEvent.click(screen.getByRole('button', { name: 'Azzera ricerca e filtri' }));
    fireEvent.click(screen.getByRole('button', { name: /^Feed/ }));
    expect(screen.getByRole('button', { name: /Centro, Municipio/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nord, Anagrafe/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Zones' })).toBeNull();
  });

  it('associa una scheda senza coordinate al marker condiviso e apre la sua scheda', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Ufficio Cultura' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mostra risultati della ricerca' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 sede fisica trovata');
    expect(screen.queryByRole('button', { name: /Centro, Municipio/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mostra Ufficio Cultura sulla mappa' }));
    const canonicalMarker = screen.getByRole('button', { name: 'Mappa: Centro' });
    expect(canonicalMarker).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('complementary', { name: 'Dettagli sede sulla mappa' }),
    ).toHaveTextContent('Ufficio Cultura');
    expect(screen.getByRole('button', { name: 'Orari e contatti' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    expect(document.activeElement).toBe(canonicalMarker);
  });

  it('apre dal marker canonico la scheda visibile anche se il filtro ne nasconde il nome', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Ufficio Cultura' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mostra risultati della ricerca' }));

    const canonicalMarker = screen.getByRole('button', { name: 'Mappa: Centro' });
    fireEvent.click(canonicalMarker);

    expect(canonicalMarker).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('complementary', { name: 'Dettagli sede sulla mappa' }),
    ).toHaveTextContent('Ufficio Cultura');
    fireEvent.keyDown(window, { key: 'Escape' });
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    expect(document.activeElement).toBe(canonicalMarker);
  });

  it('restituisce il focus al marker dopo la chiusura della vignetta', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    const marker = screen.getByRole('button', { name: 'Mappa: Centro' });
    fireEvent.click(screen.getByRole('button', { name: 'Mostra Centro sulla mappa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi dettagli sede' }));
    expect(document.activeElement).toBe(marker);
    frame.mockRestore();
  });

  it('mantiene consultabili le sedi senza coordinate e mostra solo filtri presenti', async () => {
    const noLocationData: MunicipalMapData = {
      ...fixture,
      offices: [
        {
          ...fixture.offices[0]!,
          id: 'ufficio-protocollo',
          name: 'Ufficio Protocollo',
          category: 'ufficio',
          longitude: undefined,
          latitude: undefined,
        },
      ],
    };
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(noLocationData));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(screen.getByText('Ufficio Protocollo')).toBeInTheDocument();
    expect(screen.getByText(/Coordinate non disponibili/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mappa: Ufficio Protocollo' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Mostra Ufficio Protocollo sulla mappa' }),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }));
    expect(screen.getByRole('button', { name: 'Ufficio' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Municipio' })).toBeNull();
  });

  it('mostra dettagli verificati con fonti e collegamenti e li apre dal callout', async () => {
    const detailedFixture: MunicipalMapData = {
      ...fixture,
      offices: fixture.offices.map((office) =>
        office.id === 'b'
          ? {
              ...office,
              details: {
                verifiedOn: '2026-02-12',
                openingHours: [
                  {
                    label: 'Sportello anagrafico',
                    schedule: ['Lun–ven 08:30–15:30 (riga 28)'],
                    appointmentRequired: true,
                    bookingUrl: 'https://example.org/appuntamento',
                    sourceUrl: 'https://example.org/orari',
                  },
                ],
                contacts: [
                  {
                    type: 'phone',
                    label: 'Telefono centralino',
                    value: '+39 02 0202',
                    sourceUrl: 'https://example.org/telefono',
                  },
                  {
                    type: 'phone',
                    label: 'Polizia Locale',
                    value: '089 831301 int. 7',
                    sourceUrl: 'https://example.org/telefono-interno',
                  },
                  {
                    type: 'email',
                    label: 'Email ufficio',
                    value: 'anagrafe@example.org',
                    sourceUrl: 'https://example.org/email',
                  },
                  {
                    type: 'pec',
                    label: 'PEC protocollo',
                    value: 'protocollo@example.org',
                    sourceUrl: 'https://example.org/pec',
                  },
                  {
                    type: 'website',
                    label: 'Pagina dell’ufficio',
                    value: 'https://example.org/sedi',
                    sourceUrl: 'https://example.org/sito',
                  },
                ],
              },
            }
          : office,
      ),
    };
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(detailedFixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode }));

    expect(screen.queryByRole('group', { name: 'Orari e contatti di Nord' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Orari e contatti' })[0]).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mappa: Nord' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orari e contatti sulla mappa' }));

    const details = screen.getByRole('group', { name: 'Orari e contatti di Nord' });
    expect(details).toHaveTextContent('Verificato il 12 febbraio 2026');
    expect(details).toHaveTextContent('Sportello anagrafico');
    expect(details).toHaveTextContent('Lun–ven 08:30–15:30');
    expect(details).not.toHaveTextContent('(riga 28)');
    expect(
      detailedFixture.offices.find((office) => office.id === 'b')?.details?.openingHours?.[0]
        ?.schedule,
    ).toEqual(['Lun–ven 08:30–15:30 (riga 28)']);
    expect(details).toHaveTextContent('Accesso su appuntamento');
    expect(screen.getByRole('link', { name: 'Prenota un appuntamento' })).toHaveAttribute(
      'href',
      'https://example.org/appuntamento',
    );
    expect(screen.getByRole('link', { name: '+39 02 0202' })).toHaveAttribute(
      'href',
      'tel:+39020202',
    );
    expect(screen.getByRole('link', { name: '089 831301 int. 7' })).toHaveAttribute(
      'href',
      'tel:089831301;ext=7',
    );
    expect(screen.getByRole('link', { name: 'anagrafe@example.org' })).toHaveAttribute(
      'href',
      'mailto:anagrafe@example.org',
    );
    expect(screen.getByRole('link', { name: 'protocollo@example.org' })).toHaveAttribute(
      'href',
      'mailto:protocollo@example.org',
    );
    expect(screen.getByRole('link', { name: 'Pagina dell’ufficio' })).toHaveAttribute(
      'href',
      'https://example.org/sedi',
    );
    expect(document.querySelector('button[aria-controls="office-details-b"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('mantiene distinti recapiti generali, sede principale e servizi con provenienza', async () => {
    const data: MunicipalMapData = {
      ...fixture,
      generalContacts: {
        verifiedOn: '2026-11-29',
        contacts: [
          {
            type: 'phone',
            label: 'Centralino generale',
            value: '+39 011 011 999',
            sourceUrl: 'https://example.org/centralino',
            consultedOn: '2026-11-29',
          },
        ],
      },
      offices: [
        {
          ...fixture.offices[0]!,
          longitude: undefined,
          latitude: undefined,
          isMainOffice: true,
          addressSourceId: 'office-page',
          addressConsultedOn: '2026-11-29',
          details: {
            openingHours: [
              {
                label: 'Orario allo sportello',
                schedule: ['Lun–ven 09:00–13:00'],
                sourceUrl: 'https://example.org/orari',
                consultedOn: '2026-11-29',
                reviewNote: {
                  value: 'La pagina contatti riporta 09:00–12:00.',
                  sourceUrl: 'https://example.org/contatti',
                  consultedOn: '2026-11-29',
                },
              },
            ],
            services: [
              {
                id: 'protocollo',
                name: 'Ufficio protocollo',
                sourceUrl: 'https://example.org/protocollo',
                consultedOn: '2026-11-29',
                location: {
                  status: 'not_declared',
                  sourceUrl: 'https://example.org/protocollo',
                  sourceSection: 'Ubicazione',
                  provenance: {
                    level: 'manual_reviewed',
                    acquiredOn: '2026-11-29',
                    verifiedOn: '2026-11-30',
                    date: '2026-11-29',
                    sourceUrl: 'https://example.org/protocollo',
                    sourceSection: 'Ubicazione',
                    acquisitionMethod: 'direct_http',
                    verificationMethod: 'official_page_via_web',
                  },
                },
                contacts: [
                  {
                    type: 'email',
                    label: 'Ufficio protocollo',
                    value: 'protocollo@example.org',
                    sourceUrl: 'https://example.org/protocollo',
                    consultedOn: '2026-11-29',
                  },
                ],
                access: [
                  {
                    value: 'Accesso su appuntamento telefonico.',
                    sourceUrl: 'https://example.org/protocollo',
                    consultedOn: '2026-11-29',
                  },
                ],
              },
            ],
          },
        },
      ],
      sources: [
        ...fixture.sources,
        { ...source, id: 'office-page', kind: 'offices', name: 'Scheda sede' },
      ],
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Torino' }));

    expect(screen.getByText('Sede principale')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Fonte dell'indirizzo di Centro" })).toHaveAttribute(
      'href',
      'https://example.org/data',
    );
    expect(screen.getByText(/Centralino generale/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mostra Comune di prova sulla mappa' })).toBeNull();
    fireEvent.click(document.querySelector('button[aria-controls="office-details-a"]')!);
    const details = screen.getByRole('group', { name: 'Orari e contatti di Centro' });
    expect(details).toHaveTextContent('Ufficio protocollo');
    expect(details).toHaveTextContent('protocollo@example.org');
    expect(details).toHaveTextContent('Accesso su appuntamento telefonico.');
    expect(details).toHaveTextContent(
      'La pagina consultata non indica una sede per questo servizio.',
    );
    expect(details).toHaveTextContent(
      'Verificato tramite pagina istituzionale il 30 novembre 2026',
    );
    expect(screen.getByRole('link', { name: 'Fonte della sede' })).toHaveAttribute(
      'href',
      'https://example.org/protocollo',
    );
    expect(details).toHaveTextContent('Orario in attesa di riconciliazione');
    expect(screen.getByRole('link', { name: 'Fonte alternativa' })).toHaveAttribute(
      'href',
      'https://example.org/contatti',
    );
    expect(details).toHaveTextContent('29 novembre 2026');
    expect(screen.getByRole('link', { name: 'Scheda ufficiale del servizio' })).toHaveAttribute(
      'href',
      'https://example.org/protocollo',
    );
  });

  it('mostra una sede acquisita senza inventare indirizzo o marker', async () => {
    const data: MunicipalMapData = {
      ...fixture,
      offices: [
        {
          ...fixture.offices[0]!,
          address: undefined,
          longitude: undefined,
          latitude: undefined,
          location: {
            status: 'not_declared',
            sourceUrl: 'https://example.org/ufficio',
            sourceSection: 'Contatti',
            provenance: {
              level: 'official_page_acquired',
              acquiredOn: '2026-11-29',
              sourceUrl: 'https://example.org/ufficio',
              sourceSection: 'Contatti',
            },
          },
        },
      ],
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(
      screen.getByRole('button', {
        name: 'Centro, Municipio, Indirizzo non riportato nella pagina consultata',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Indirizzo non riportato nella pagina consultata')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mappa: Centro' })).toBeNull();
  });

  it('collega alla scheda del comune ospitante e non piazza marker fuori comune', async () => {
    const hostMunicipality = {
      istatCode: '001001',
      name: 'Baldissero Torinese',
      officeId: 'sede-comunale-ospitante',
    };
    const sharedOffice = {
      ...fixture.offices[0]!,
      location: {
        status: 'declared' as const,
        value: 'Via Roma, 1',
        sourceUrl: 'https://example.org/sede',
        provenance: {
          level: 'manual_reviewed' as const,
          sourceUrl: 'https://example.org/sede',
          verifiedOn: '2026-11-30',
        },
        hostMunicipality,
      },
      details: {
        openingHours: [
          {
            label: 'Orari',
            schedule: ['Lunedì 09:00–12:00'],
            sourceUrl: 'https://example.org/orari',
          },
        ],
      },
    };
    const wronglyLocated: MunicipalMapData = {
      ...fixture,
      offices: [sharedOffice],
    };
    expect(municipalMapSchema.safeParse(wronglyLocated).success).toBe(false);

    const data: MunicipalMapData = {
      ...wronglyLocated,
      offices: [
        {
          ...sharedOffice,
          longitude: undefined,
          latitude: undefined,
        },
      ],
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(screen.queryByRole('button', { name: 'Mappa: Centro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Orari e contatti' }));
    expect(
      screen.getByRole('link', {
        name: 'Mostra la sede sulla mappa del Comune di Baldissero Torinese',
      }),
    ).toHaveAttribute('href', '/comuni/001001#sede-sede-comunale-ospitante');
  });

  it('seleziona il marker del deep link iniziale e lascia prevalere una scelta successiva', async () => {
    window.history.replaceState(null, '', '/comuni/999999#sede-a');
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Centro' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mappa: Nord' }));
    expect(screen.getByRole('button', { name: 'Mappa: Nord' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    window.history.replaceState(null, '', '/');
  });

  it('seleziona il marker del link intra-route e ripristina quello del frammento al ritorno', async () => {
    const data: MunicipalMapData = {
      ...fixture,
      offices: [
        {
          ...fixture.offices[0]!,
          location: {
            status: 'declared',
            value: 'Via Roma, 1',
            sourceUrl: 'https://example.org/sede',
            provenance: {
              level: 'manual_reviewed',
              sourceUrl: 'https://example.org/sede',
            },
            hostMunicipality: {
              istatCode: fixture.istatCode,
              name: 'prova',
              officeId: 'b',
            },
          },
          details: {
            openingHours: [
              {
                label: 'Orari',
                schedule: ['Lunedì 09:00–12:00'],
                sourceUrl: 'https://example.org/orari',
              },
            ],
          },
        },
        fixture.offices[1]!,
      ],
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orari e contatti' }));
    const hostLink = screen.getByRole('link', {
      name: 'Mostra la sede sulla mappa del Comune di prova',
    });
    hostLink.addEventListener('click', (event) => event.preventDefault(), { once: true });
    fireEvent.click(hostLink);
    expect(screen.getByRole('button', { name: 'Mappa: Nord' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Nord' })).toBeInTheDocument();

    await act(async () => {
      window.history.replaceState(null, '', '/comuni/999999#sede-a');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    window.history.replaceState(null, '', '/');
  });

  it('ignora frammenti sede inesistenti', async () => {
    window.history.replaceState(null, '', '/comuni/999999#sede-absente');
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(fixture));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(screen.getByRole('button', { name: 'Mappa: Centro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.queryByRole('complementary', { name: 'Dettagli sede sulla mappa' })).toBeNull();
    window.history.replaceState(null, '', '/');
  });

  it('mostra indirizzo e fonte dell’ente nei recapiti generali senza alterare la scheda', async () => {
    const data: MunicipalMapData = {
      ...fixture,
      generalContacts: {
        contacts: [
          {
            type: 'address',
            label: 'Indirizzo del Comune',
            value: 'Piazza Martiri della Libertà, 2',
            sourceUrl: 'https://comune.example.org/contatti',
            consultedOn: '2026-11-29',
            provenance: {
              level: 'manual_reviewed',
              date: '2026-11-29',
              sourceUrl: 'https://comune.example.org/contatti',
            },
            qualification: 'Indirizzo riportato nella pagina istituzionale dei contatti.',
          },
        ],
      },
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Bruzolo' }));

    expect(
      screen.getByRole('heading', { name: 'Indirizzo e recapiti generali del Comune' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Piazza Martiri della Libertà, 2' })).toHaveAttribute(
      'href',
      'https://comune.example.org/contatti',
    );
    expect(screen.getByRole('link', { name: 'Fonte' })).toHaveAttribute(
      'href',
      'https://comune.example.org/contatti',
    );
    expect(screen.getByText(/Indirizzo riportato nella pagina istituzionale/)).toBeInTheDocument();
    expect(screen.getByText(/Verificato il 29 novembre 2026/)).toBeInTheDocument();
  });

  it('mantiene gli href dei recapiti generali sui valori visibili e separa le qualifiche', async () => {
    const sourceUrl = 'https://comune.example.org/contatti';
    const data: MunicipalMapData = {
      ...fixture,
      generalContacts: {
        contacts: [
          {
            type: 'phone',
            label: 'Centralino',
            value: '0823875080',
            sourceUrl,
            qualification:
              ' · Soggetto ISTAT: Teano (061091). Evidenza: Centralino unico: 0823875080',
          },
          {
            type: 'phone',
            label: 'Telefono interno',
            value: '089 831301',
            sourceUrl,
            qualification: 'int. 7',
          },
          {
            type: 'email',
            label: 'E-mail',
            value: 'comune@example.org',
            sourceUrl,
            qualification: 'Recapito del Comune',
          },
          {
            type: 'pec',
            label: 'PEC',
            value: 'comune@pec.example.org',
            sourceUrl,
            qualification: 'Domicilio digitale dell’ente',
          },
        ],
      },
    };
    expect(municipalMapSchema.safeParse(data).success).toBe(true);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Teano' }));

    expect(screen.getByRole('link', { name: '0823875080' })).toHaveAttribute(
      'href',
      'tel:0823875080',
    );
    expect(screen.getByText(/Soggetto ISTAT: Teano \(061091\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '089 831301' })).toHaveAttribute(
      'href',
      'tel:089831301;ext=7',
    );
    expect(screen.getByRole('link', { name: 'comune@example.org' })).toHaveAttribute(
      'href',
      'mailto:comune@example.org',
    );
    expect(screen.getByRole('link', { name: 'comune@pec.example.org' })).toHaveAttribute(
      'href',
      'mailto:comune@pec.example.org',
    );
  });

  it('distingue la riconferma automatica dei recapiti generali dalla verifica manuale', async () => {
    const data: MunicipalMapData = {
      ...fixture,
      generalContacts: {
        verifiedOn: '2026-11-29',
        provenance: {
          level: 'direct_reconfirmed',
          sourceUrl: 'https://comune.example.org/contatti',
          verifiedOn: '2026-11-29',
          verificationMethod: 'automatic_exact_comparison',
        },
        contacts: [
          {
            type: 'phone',
            label: 'Centralino',
            value: '+39 0122 123456',
            sourceUrl: 'https://comune.example.org/contatti',
            consultedOn: '2026-11-29',
            provenance: {
              level: 'direct_reconfirmed',
              sourceUrl: 'https://comune.example.org/contatti',
              verifiedOn: '2026-11-29',
              verificationMethod: 'automatic_exact_comparison',
            },
          },
        ],
      },
    };
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(data));
    render(await MunicipalMap({ istatCode: fixture.istatCode, name: 'Comune di prova' }));

    expect(
      screen.getAllByText('Riconfermato automaticamente il 29 novembre 2026').length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Verificati il/)).toBeNull();
  });

  it('richiede URL HTTPS e impedisce dettagli completamente vuoti', () => {
    const details = {
      verifiedOn: '2026-02-12',
      contacts: [
        {
          type: 'phone' as const,
          label: 'Centralino',
          value: '+39 02 0202',
          sourceUrl: 'https://example.org/contatti',
        },
      ],
    };
    const withValidDetails: MunicipalMapData = {
      ...fixture,
      offices: fixture.offices.map((office) =>
        office.id === 'b' ? { ...office, details } : office,
      ),
    };
    expect(municipalMapSchema.safeParse(withValidDetails).success).toBe(true);
    const officeWithoutCoordinates: Office = {
      ...fixture.offices[0]!,
      id: 'ufficio-senza-marker',
      category: 'ufficio',
      longitude: undefined,
      latitude: undefined,
    };
    const locatedMunicipalSeat: Office = {
      ...fixture.offices[0]!,
      id: 'sede-comunale',
      category: 'sede-comunale',
    };
    expect(
      municipalMapSchema.safeParse({
        ...fixture,
        offices: [...fixture.offices, officeWithoutCoordinates, locatedMunicipalSeat],
      }).success,
    ).toBe(true);
    expect(
      municipalMapSchema.safeParse({
        ...fixture,
        offices: [...fixture.offices, { ...officeWithoutCoordinates, longitude: 9.2 }],
      }).success,
    ).toBe(false);
    const withLocationSource: MunicipalMapData = {
      ...fixture,
      sources: [
        ...fixture.sources,
        { ...source, id: 'location', kind: 'offices', name: 'Coordinate uffici' },
      ],
      offices: fixture.offices.map((office) =>
        office.id === 'b' ? { ...office, locationSourceId: 'location' } : office,
      ),
    };
    expect(municipalMapSchema.safeParse(withLocationSource).success).toBe(true);
    expect(
      municipalMapSchema.safeParse({
        ...withLocationSource,
        offices: withLocationSource.offices.map((office) =>
          office.id === 'b' ? { ...office, locationSourceId: office.sourceId } : office,
        ),
      }).success,
    ).toBe(false);
    const entranceSource: MunicipalMapData = {
      ...withLocationSource,
      offices: withLocationSource.offices.map((office) =>
        office.id === 'b' ? { ...office, locationPrecision: 'entrance' as const } : office,
      ),
    };
    expect(municipalMapSchema.safeParse(entranceSource).success).toBe(true);
    expect(
      municipalMapSchema.safeParse({
        ...withLocationSource,
        offices: withLocationSource.offices.map((office) =>
          office.id === 'b' ? { ...office, locationSourceId: 'missing-source' } : office,
        ),
      }).success,
    ).toBe(false);
    expect(
      municipalMapSchema.safeParse({
        ...withValidDetails,
        offices: withValidDetails.offices.map((office) =>
          office.id === 'b'
            ? {
                ...office,
                details: {
                  ...details,
                  contacts: details.contacts.map((contact) => ({
                    ...contact,
                    sourceUrl: 'http://example.org/contatti',
                  })),
                },
              }
            : office,
        ),
      }).success,
    ).toBe(false);
    expect(
      municipalMapSchema.safeParse({
        ...fixture,
        offices: fixture.offices.map((office) =>
          office.id === 'b' ? { ...office, details: {} } : office,
        ),
      }).success,
    ).toBe(false);
  });

  it('spiega l’assenza dei dati per i comuni non coperti', async () => {
    vi.mocked(readFile).mockRejectedValue(Object.assign(new Error(), { code: 'ENOENT' }));
    render(await MunicipalMap({ istatCode: '058091' }));
    expect(
      screen.getByText(/sedi e i confini cartografici non sono ancora disponibili/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Categoria' })).toBeNull();
  });

  it('mostra la legenda e la fonte quando sono disponibili i confini dei municipi', async () => {
    vi.mocked(readFile).mockResolvedValue(
      JSON.stringify({
        ...fixture,
        districts: [{ name: 'Municipio di prova', geometry: fixture.boundary }],
        sources: [
          ...fixture.sources,
          { ...source, id: 'districts', kind: 'districts', name: 'Confini dei municipi di prova' },
        ],
      }),
    );
    render(await MunicipalMap({ istatCode: fixture.istatCode }));
    expect(screen.getByText('Confini delle zone', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Confini dei municipi di prova' })).toBeInTheDocument();
  });
});
