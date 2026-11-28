import { crc32 } from 'node:zlib';

export interface MiniSheet {
  name: string;
  rows: Array<Array<string | number | null>>;
}

const HEADER = [
  'Codice Regione',
  "Codice dell'Unità territoriale sovracomunale (valida a fini statistici)",
  'Codice Provincia (Storico)(1)',
  'Progressivo del Comune (2)',
  'Codice Comune formato alfanumerico',
  'Denominazione (Italiana e straniera)',
  'Denominazione in italiano',
  'Denominazione altra lingua',
  'Codice Ripartizione Geografica',
  'Ripartizione geografica',
  'Denominazione Regione',
  "Denominazione dell'Unità territoriale sovracomunale (valida a fini statistici)",
  'Tipologia di Unità territoriale sovracomunale',
  'Flag Comune capoluogo di Provincia/Città metropolitana/libero consorzio',
  'Sigla automobilistica',
  'Codice Comune formato numerico',
  'Codice Comune numerico con 107 Province (dal 2017 al 2025)',
  'Codice Comune numerico con 110 Province (dal 2010 al 2016)',
  'Codice Comune numerico con 107 Province (dal 2006 al 2009)',
  'Codice Comune numerico con 103 Province (dal 1995 al 2005)',
  'Codice Catastale del Comune',
  'Codice NUTS1 2021',
  'Codice NUTS2 2021 (3)',
  'Codice NUTS3 2021',
  'Codice NUTS1 2024',
  'Codice NUTS2 2024 (3)',
  'Codice NUTS3 2024',
];

/** Dieci comuni reali, uno per ogni caso che il parser deve reggere. */
const FIXTURE_ROWS: Array<Array<string | number | null>> = [
  [
    '01',
    '201',
    '001',
    '001',
    '001001',
    'Agliè',
    'Agliè',
    null,
    1,
    'Nord-ovest',
    'Piemonte',
    'Torino',
    3,
    0,
    'TO',
    1001,
    1001,
    1001,
    1001,
    1001,
    'A074',
    'ITC',
    'ITC1',
    'ITC11',
    'ITC',
    'ITC1',
    'ITC11',
  ],
  [
    '01',
    '201',
    '001',
    '002',
    '001002',
    'Airasca',
    'Airasca',
    null,
    1,
    'Nord-ovest',
    'Piemonte',
    'Torino',
    3,
    0,
    'TO',
    1002,
    1002,
    1002,
    1002,
    1002,
    'A109',
    'ITC',
    'ITC1',
    'ITC11',
    'ITC',
    'ITC1',
    'ITC11',
  ],
  [
    '01',
    '201',
    '001',
    '004',
    '001004',
    "Albiano d'Ivrea",
    "Albiano d'Ivrea",
    null,
    1,
    'Nord-ovest',
    'Piemonte',
    'Torino',
    3,
    0,
    'TO',
    1004,
    1004,
    1004,
    1004,
    1004,
    'A157',
    'ITC',
    'ITC1',
    'ITC11',
    'ITC',
    'ITC1',
    'ITC11',
  ],
  [
    '02',
    '007',
    '007',
    '003',
    '007003',
    'Aosta',
    'Aosta',
    null,
    1,
    'Nord-ovest',
    "Valle d'Aosta/Vallée d'Aoste",
    "Valle d'Aosta/Vallée d'Aoste",
    1,
    1,
    'AO',
    7003,
    7003,
    7003,
    7003,
    7003,
    'A326',
    'ITC',
    'ITC2',
    'ITC20',
    'ITC',
    'ITC2',
    'ITC20',
  ],
  [
    '03',
    '215',
    '015',
    '002',
    '015002',
    'Abbiategrasso',
    'Abbiategrasso',
    null,
    1,
    'Nord-ovest',
    'Lombardia',
    'Milano',
    3,
    0,
    'MI',
    15002,
    15002,
    15002,
    15002,
    15002,
    'A010',
    'ITC',
    'ITC4',
    'ITC4C',
    'ITC',
    'ITC4',
    'ITC4C',
  ],
  [
    '03',
    '215',
    '015',
    '146',
    '015146',
    'Milano',
    'Milano',
    null,
    1,
    'Nord-ovest',
    'Lombardia',
    'Milano',
    3,
    1,
    'MI',
    15146,
    15146,
    15146,
    15146,
    15146,
    'F205',
    'ITC',
    'ITC4',
    'ITC4C',
    'ITC',
    'ITC4',
    'ITC4C',
  ],
  [
    '04',
    '021',
    '021',
    '001',
    '021001',
    'Aldino/Aldein',
    'Aldino',
    'Aldein',
    2,
    'Nord-est',
    'Trentino-Alto Adige/Südtirol',
    'Bolzano/Bozen',
    2,
    0,
    'BZ',
    21001,
    21001,
    21001,
    21001,
    21001,
    'A179',
    'ITH',
    'ITH1',
    'ITH10',
    'ITH',
    'ITH1',
    'ITH10',
  ],
  [
    '08',
    '040',
    '040',
    '012',
    '040012',
    'Forlì',
    'Forlì',
    null,
    2,
    'Nord-est',
    'Emilia-Romagna',
    'Forlì-Cesena',
    1,
    1,
    'FC',
    40012,
    40012,
    40012,
    40012,
    40012,
    'D704',
    'ITH',
    'ITH5',
    'ITH58',
    'ITH',
    'ITH5',
    'ITH58',
  ],
  [
    '10',
    '054',
    '054',
    '013',
    '054013',
    'Città di Castello',
    'Città di Castello',
    null,
    3,
    'Centro',
    'Umbria',
    'Perugia',
    1,
    0,
    'PG',
    54013,
    54013,
    54013,
    54013,
    54013,
    'C745',
    'ITI',
    'ITI2',
    'ITI21',
    'ITI',
    'ITI2',
    'ITI21',
  ],
  [
    '12',
    '258',
    '058',
    '091',
    '058091',
    'Roma',
    'Roma',
    null,
    3,
    'Centro',
    'Lazio',
    'Roma',
    3,
    1,
    'RM',
    58091,
    58091,
    58091,
    58091,
    58091,
    'H501',
    'ITI',
    'ITI4',
    'ITI43',
    'ITI',
    'ITI4',
    'ITI43',
  ],
];

export function fixtureWorkbook(): Buffer {
  return buildXlsx([
    { name: 'CODICI al 21_02_2026', rows: [HEADER, ...FIXTURE_ROWS] },
    { name: 'NOTE', rows: [['NOTE'], ['(1) nota di prova']] },
  ]);
}

// Preserve the ten named samples and fill the other regions with synthetic rows.
export function nationalFixtureWorkbook({
  omitted = 0,
  regionDrop = 0,
  recode = false,
} = {}): Buffer {
  const rows = FIXTURE_ROWS.map((row) => {
    if (!recode) return row;
    const copy = [...row];
    if (row[4] === '015146') copy[4] = '215146';
    if (row[4] === '015002') copy[4] = '015146';
    if (row[4] === '001001') copy[20] = 'Y074';
    return copy;
  });
  const fixtureRegions = new Set(FIXTURE_ROWS.map((row) => row[0]));
  const regions = Array.from({ length: 20 }, (_, index) =>
    String(index + 1).padStart(2, '0'),
  ).filter((code) => !fixtureRegions.has(code));
  const syntheticTotal = 7894 - FIXTURE_ROWS.length;
  for (let index = 0; index < syntheticTotal - omitted; index += 1) {
    const regionIndex = index % regions.length;
    if (regionIndex === 0 && index < regionDrop * regions.length) continue;

    const region = regions[regionIndex];
    const row: MiniSheet['rows'][number] = Array.from({ length: HEADER.length }, () => null);
    row[0] = region;
    row[1] = '9' + region;
    row[4] = String(900_000 + index);
    row[6] = 'Zeta sintetico ' + index;
    row[9] = 'Centro';
    row[10] = 'Regione sintetica ' + region;
    row[11] = 'Provincia sintetica ' + region;
    row[12] = 1;
    row[13] = 0;
    row[14] = 'ZZ';
    row[20] =
      String.fromCharCode(80 + Math.floor(index / 1000)) + String(index % 1000).padStart(3, '0');
    row[24] = 'ITI';
    row[26] = 'ITI00';
    rows.push(row);
  }
  return buildXlsx([{ name: 'CODICI al 21_02_2026', rows: [HEADER, ...rows] }]);
}

export function buildXlsx(sheets: MiniSheet[]): Buffer {
  const worksheetFiles = sheets.map((sheet, index) => ({
    name: `xl/worksheets/sheet${index + 1}.xml`,
    data: Buffer.from(worksheetXml(sheet.rows), 'utf8'),
  }));
  const files = [
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes(sheets.length), 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rootRels(), 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbookXml(sheets), 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRels(sheets.length), 'utf8') },
    ...worksheetFiles,
  ];
  return zipStore(files);
}

function worksheetXml(rows: MiniSheet['rows']): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => cellXml(columnIndex, rowIndex + 1, value))
        .filter((cell) => cell.length > 0)
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function cellXml(column: number, row: number, value: string | number | null): string {
  if (value === null || value === '') {
    return '';
  }
  const ref = `${columnName(column)}${row}`;
  if (typeof value === 'number') {
    return `<c r="${ref}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

function columnName(index: number): string {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function contentTypes(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => {
    return `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheets}
</Types>`;
}

function rootRels(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
}

function workbookXml(sheets: MiniSheet[]): string {
  const body = sheets
    .map(
      (sheet, index) =>
        `<sheet name="${xml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${body}</sheets></workbook>`;
}

function workbookRels(sheetCount: number): string {
  const rels = Array.from({ length: sheetCount }, (_, index) => {
    return `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
}

function xml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function zipStore(files: Array<{ name: string; data: Buffer }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const checksum = crc32(file.data) >>> 0;
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);
    locals.push(local, file.data);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(file.data.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centrals.push(central);
    offset += local.length + file.data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralBuf, eocd]);
}
