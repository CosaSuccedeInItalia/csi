import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Prisma, PrismaClient } from '@prisma/client';

// Ogni nuova revisione necessita di verifica e autorizzazione esplicite.
export const VERIFIED_SHA256 = '7dada30f528a65b704cd41b70f26836002fd95a09b837dbc10c7f227c1fc0867';

export function validateDocument(raw: Buffer): Prisma.InputJsonObject {
  if (createHash('sha256').update(raw).digest('hex') !== VERIFIED_SHA256)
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
  return data as Prisma.InputJsonObject;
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
  return prisma.senatoBudgetSnapshot.upsert({
    where: { contentSha256: VERIFIED_SHA256 },
    create: { referenceYear: 2024, contentSha256: VERIFIED_SHA256, payload },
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
