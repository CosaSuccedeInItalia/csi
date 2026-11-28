import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildXlsx, fixtureWorkbook } from '../../../test/minimal-xlsx';
import { parseIstatComuni, referenceDateFromSheetName } from './parse-istat-comuni';

const fixturePath = path.join(__dirname, '../../../test/fixtures/elenco-comuni-mini.xlsx');

const header = [
  'Codice Regione',
  "Codice dell'Unità territoriale sovracomunale (valida a fini statistici)",
  'Codice Comune formato alfanumerico',
  'Denominazione in italiano',
  'Denominazione altra lingua',
  'Ripartizione geografica',
  'Denominazione Regione',
  "Denominazione dell'Unità territoriale sovracomunale (valida a fini statistici)",
  'Tipologia di Unità territoriale sovracomunale',
  'Flag Comune capoluogo di Provincia/Città metropolitana/libero consorzio',
  'Sigla automobilistica',
  'Codice Catastale del Comune',
  'Codice NUTS1 2024',
  'Codice NUTS3 2024',
];

describe('parseIstatComuni', () => {
  it('reads the committed fixture, including accents and the reference date', async () => {
    const parsed = await parseIstatComuni(readFileSync(fixturePath));

    expect(parsed.referenceDate).toBe('2026-02-21');
    expect(parsed.comuni).toHaveLength(10);
    const milano = parsed.comuni.find((comune) => comune.istatCode === '015146');
    expect(milano).toMatchObject({
      nameIt: 'Milano',
      nameNormalized: 'milano',
      catastaleCode: 'F205',
      isCapoluogo: true,
      utsCode: '215',
      regionCode: '03',
      nameOther: null,
    });
    expect(parsed.comuni.find((comune) => comune.istatCode === '021001')).toMatchObject({
      nameIt: 'Aldino',
      nameOther: 'Aldein',
      nameNormalized: 'aldino',
    });
    expect(parsed.comuni.find((comune) => comune.nameIt === 'Agliè')?.nameNormalized).toBe('aglie');
    expect(parsed.uts.find((item) => item.istatCode === '215')).toMatchObject({
      name: 'Milano',
      sigla: 'MI',
      kind: 'citta_metropolitana',
      regionCode: '03',
    });
    expect(parsed.regions.find((item) => item.istatCode === '03')).toMatchObject({
      name: 'Lombardia',
      ripartizione: 'nord_ovest',
      nuts1: 'ITC',
    });
  });

  it('accepts the in-memory workbook used to build the fixture', async () => {
    const parsed = await parseIstatComuni(fixtureWorkbook());
    expect(parsed.comuni).toHaveLength(10);
  });

  it('maps the two less common kinds of unità sovracomunale', async () => {
    const parsed = await parseIstatComuni(
      sheet([
        row({ kind: 4, code: '081001', uts: '081', name: 'Trapani', catastale: 'L331' }),
        row({
          kind: 5,
          code: '030001',
          uts: '030',
          name: 'Udine',
          catastale: 'L483',
          region: '06',
        }),
      ]),
    );
    expect(parsed.uts.map((item) => item.kind)).toEqual(['libero_consorzio', 'ex_provincia']);
  });

  it('rejects a workbook without a required column', async () => {
    const bytes = buildXlsx([
      {
        name: 'CODICI al 01_01_2026',
        rows: [['Codice Regione'], ['01']],
      },
    ]);
    await expect(parseIstatComuni(bytes)).rejects.toThrow(/Colonna mancante/);
  });

  it('rejects a duplicated comune code before writing anything', async () => {
    const bytes = sheet([
      row({ code: '015146', name: 'Milano' }),
      row({ code: '015146', name: 'Milano due', catastale: 'F206' }),
    ]);
    await expect(parseIstatComuni(bytes)).rejects.toThrow(/duplicato 015146/);
  });

  it('leaves NUTS3 empty when one unità sovracomunale spans two codes', async () => {
    const parsed = await parseIstatComuni(
      sheet([
        row({ code: '111001', uts: '114', name: 'Uno', catastale: 'A001', nuts3: 'ITG2E' }),
        row({ code: '111002', uts: '114', name: 'Due', catastale: 'A002', nuts3: 'ITG2H' }),
      ]),
    );
    expect(parsed.uts).toEqual([expect.objectContaining({ istatCode: '114', nuts3: null })]);
  });

  it('rejects an unknown ripartizione', async () => {
    const bytes = sheet([row({ ripartizione: 'Occidente' })]);
    await expect(parseIstatComuni(bytes)).rejects.toThrow(/ripartizione sconosciuta/);
  });
});

describe('referenceDateFromSheetName', () => {
  it('reads the date embedded in the sheet name', () => {
    expect(referenceDateFromSheetName('CODICI al 21_02_2026')).toBe('2026-02-21');
    expect(referenceDateFromSheetName('NOTE')).toBeNull();
  });

  it('rejects an impossible date', () => {
    expect(() => referenceDateFromSheetName('CODICI al 31_02_2026')).toThrow(/Data non valida/);
  });
});

function sheet(rows: Array<Array<string | number | null>>): Buffer {
  return buildXlsx([{ name: 'CODICI al 21_02_2026', rows: [header, ...rows] }]);
}

function row(
  overrides: Partial<{
    region: string;
    uts: string;
    code: string;
    name: string;
    other: string | null;
    ripartizione: string;
    regionName: string;
    utsName: string;
    kind: number;
    capoluogo: number;
    sigla: string;
    catastale: string;
    nuts3: string;
  }> = {},
): Array<string | number | null> {
  return [
    overrides.region ?? '03',
    overrides.uts ?? '215',
    overrides.code ?? '015146',
    overrides.name ?? 'Milano',
    overrides.other ?? null,
    overrides.ripartizione ?? 'Nord-ovest',
    overrides.regionName ?? 'Lombardia',
    overrides.utsName ?? 'Milano',
    overrides.kind ?? 3,
    overrides.capoluogo ?? 1,
    overrides.sigla ?? 'MI',
    overrides.catastale ?? 'F205',
    'ITC',
    overrides.nuts3 ?? 'ITC4C',
  ];
}
