import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadMunicipalMap } from './load-map-data';
import { municipalMapSchema, type MunicipalMapData, type Office } from './map-data';
import { MunicipalMap } from './municipal-map';

vi.mock('server-only', () => ({}));
vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));
vi.mock('next/dynamic', () => ({
  default: () =>
    function TestCanvas({
      offices,
      selected,
      onSelect,
      onDismiss,
      onShowDetails,
    }: {
      offices: Office[];
      selected?: Office;
      onSelect: (id: string) => void;
      onDismiss: () => void;
      onShowDetails: (id: string) => void;
    }) {
      return (
        <div>
          {offices.map((office) => (
            <button
              type="button"
              key={office.id}
              aria-pressed={office.id === selected?.id}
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
    expect(accessHours).toHaveLength(19);
    expect(accessHours.filter((office) => office.category === 'anagrafe')).toHaveLength(13);
    expect(accessHours.filter((office) => office.category === 'municipio')).toHaveLength(6);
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
    fireEvent.click(screen.getByRole('button', { name: 'Anagrafi' }));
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
    expect(screen.getByRole('radio', { name: 'Zones' })).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('radio', { name: 'Zones' }));
    expect(screen.getByRole('radio', { name: 'Zones' })).toBeChecked();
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
                    schedule: ['Lun–ven 08:30–15:30'],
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
    expect(screen.getByRole('button', { name: 'Orari e contatti' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mappa: Nord' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orari e contatti sulla mappa' }));

    const details = screen.getByRole('group', { name: 'Orari e contatti di Nord' });
    expect(details).toHaveTextContent('Verificato il 12 febbraio 2026');
    expect(details).toHaveTextContent('Sportello anagrafico');
    expect(details).toHaveTextContent('Lun–ven 08:30–15:30');
    expect(details).toHaveTextContent('Accesso su appuntamento');
    expect(screen.getByRole('link', { name: 'Prenota un appuntamento' })).toHaveAttribute(
      'href',
      'https://example.org/appuntamento',
    );
    expect(screen.getByRole('link', { name: '+39 02 0202' })).toHaveAttribute(
      'href',
      'tel:+39020202',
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
    expect(screen.getByRole('button', { name: 'Orari e contatti' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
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
    const withLocationSource: MunicipalMapData = {
      ...fixture,
      offices: fixture.offices.map((office) =>
        office.id === 'b' ? { ...office, locationSourceId: 'offices' } : office,
      ),
    };
    expect(municipalMapSchema.safeParse(withLocationSource).success).toBe(true);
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
    expect(screen.getByText(/dati cartografici non sono ancora disponibili/)).toBeInTheDocument();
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
    expect(screen.getByText('Confini dei municipi', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Confini dei municipi di prova' })).toBeInTheDocument();
  });
});
