import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Prisma, PrismaClient } from '@prisma/client';

// Ogni nuova revisione necessita di verifica e autorizzazione esplicite.
export const VERIFIED_SHA256 = '7dada30f528a65b704cd41b70f26836002fd95a09b837dbc10c7f227c1fc0867';
export const COMPOSITE_SHA256 = 'c172f5d2f3cab8854e78ed0f8c268e1e56ac3b91fc1801ff256bd7d28f321f6a';
export const COMPOSITE_V2_SHA256 =
  'de145fe903f6ca7efcac335433ed3c59dedfb249658fe0cb489a67e4b60169ba';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function validateComposite(data: Record<string, unknown>): void {
  const annual = data.serie_annuale;
  const staff = data.serie_personale;
  if (
    !isRecord(annual) ||
    typeof annual.stato !== 'string' ||
    typeof annual.unita !== 'string' ||
    typeof annual.metodo !== 'string' ||
    !Array.isArray(annual.consuntivi) ||
    annual.consuntivi.length !== 10 ||
    !isRecord(annual.preventivo_2025) ||
    !Array.isArray(annual.limiti) ||
    !annual.consuntivi.every(
      (row, i) =>
        isRecord(row) &&
        row.esercizio === 2015 + i &&
        typeof row.consuntivo_spese_titoli_I_II_netto_risparmi_euro === 'string' &&
        typeof row.fonte_url === 'string' &&
        Number.isInteger(row.pagina_pdf),
    ) ||
    !isRecord(staff) ||
    typeof staff.fonte_url !== 'string' ||
    typeof staff.sha256_html !== 'string' ||
    typeof staff.consultato_il !== 'string' ||
    !Array.isArray(staff.serie) ||
    staff.serie.length !== 11 ||
    !staff.serie.every(
      (row, i) =>
        isRecord(row) &&
        row.anno === 2015 + i &&
        [
          'assistenti',
          'coadiutori',
          'segretari',
          'stenografi',
          'consiglieri',
          'totale_pubblicato',
          'somma_categorie',
        ].every((key) => Number.isInteger(row[key])) &&
        typeof row.quadratura === 'string' &&
        row.data_puntuale === null,
    )
  )
    throw new Error('Serie Senato non valide');
}

export function validateDocument(raw: Buffer): Prisma.InputJsonObject {
  const hash = createHash('sha256').update(raw).digest('hex');
  if (![VERIFIED_SHA256, COMPOSITE_SHA256, COMPOSITE_V2_SHA256].includes(hash))
    throw new Error('SHA256 non autorizzato');
  const data = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
  if (
    data.schemaVersion !== 2 ||
    data.istituzione !== 'Senato della Repubblica' ||
    data.esercizio !== 2024 ||
    !Array.isArray(data.articoli) ||
    data.articoli.length !== 179 ||
    !Array.isArray(data.associazioni_sospese) ||
    data.associazioni_sospese.length !== 6 ||
    !Array.isArray(data.fonti) ||
    data.fonti.length !== 2
  )
    throw new Error('Documento Senato non valido');
  if (hash === COMPOSITE_SHA256 || hash === COMPOSITE_V2_SHA256) validateComposite(data);
  if (hash === COMPOSITE_V2_SHA256) validateCompositeV2(data);
  return data as Prisma.InputJsonObject;
}

export function validateCompositeV2(data: Record<string, unknown>): void {
  const senators = data.serie_senatori;
  const budget = data.dettaglio_preventivo_2025;
  if (
    !isRecord(senators) ||
    typeof senators.fonte !== 'string' ||
    !isRecord(senators.licenza) ||
    !Array.isArray(senators.serie) ||
    senators.serie.length !== 10 ||
    !senators.serie.every(
      (row, i) =>
        isRecord(row) &&
        row.anno === 2015 + i &&
        row.data === `${2015 + i}-12-31` &&
        Number.isInteger(row.in_carica_totale) &&
        Number.isInteger(row.senatori_a_vita_inclusi) &&
        Number.isInteger(row.altri_senatori) &&
        isRecord(row.controlli) &&
        isRecord(row.risposta_totale) &&
        isRecord(row.risposta_vita),
    ) ||
    !isRecord(budget) ||
    typeof budget.fonte_url !== 'string' ||
    typeof budget.pdf_sha256 !== 'string' ||
    !Array.isArray(budget.articoli) ||
    budget.articoli.length !== 134 ||
    !budget.articoli.every(
      (row) =>
        isRecord(row) &&
        typeof row.codice === 'string' &&
        typeof row.denominazione === 'string' &&
        typeof row.previsione_iniziale_euro === 'string' &&
        Number.isInteger(row.pagina_pdf) &&
        typeof row.fonte_url === 'string',
    ) ||
    !Array.isArray(budget.quadrature) ||
    !Array.isArray(budget.totali_capitolo) ||
    !isRecord(budget.riuso)
  )
    throw new Error('Dati senatori o preventivo 2025 non validi');
}

export function requireLocalOptIn(): void {
  if (process.env.CSI_SENATO_PREVIEW !== '1' || process.env.NODE_ENV !== 'development')
    throw new Error('Import consentito solo con opt-in in sviluppo');
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('Il database deve essere locale');
}

export async function importSnapshot(prisma: PrismaClient, raw: Buffer) {
  const payload = validateDocument(raw);
  const contentSha256 = createHash('sha256').update(raw).digest('hex');
  return prisma.senatoBudgetSnapshot.upsert({
    where: { contentSha256 },
    create: { referenceYear: 2024, contentSha256, payload },
    update: {},
    select: { id: true, referenceYear: true, contentSha256: true, importedAt: true },
  });
}

async function main(): Promise<void> {
  requireLocalOptIn();
  const file = process.argv[2];
  if (!file) throw new Error('Specificare il percorso del JSON locale');
  const raw = await readFile(file);
  validateDocument(raw);
  const prisma = new PrismaClient();
  try {
    console.log(JSON.stringify(await importSnapshot(prisma, raw)));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module)
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Import fallito');
    process.exitCode = 1;
  });
