import { readFile } from 'node:fs/promises';
import { Prisma, PrismaClient } from '@prisma/client';
import { prepareQuirinale, QUIRINALE_SHA256 } from './quirinale-preview-data';

export async function importQuirinale(prisma: PrismaClient, raw: Buffer) {
  const parsed = prepareQuirinale(raw);
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.quirinaleSnapshot.findUnique({
        where: { contentSha256: QUIRINALE_SHA256 },
      });
      if (current) return { id: current.id, importedAt: current.importedAt, status: 'unchanged' };
      const snapshot = await tx.quirinaleSnapshot.create({
        data: {
          contentSha256: QUIRINALE_SHA256,
          source: parsed.source,
          years: { create: parsed.years },
        },
      });
      return { id: snapshot.id, importedAt: snapshot.importedAt, status: 'imported' };
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
      throw error;
    const snapshot = await prisma.quirinaleSnapshot.findUnique({
      where: { contentSha256: QUIRINALE_SHA256 },
    });
    if (!snapshot) throw error;
    return { id: snapshot.id, importedAt: snapshot.importedAt, status: 'unchanged' };
  }
}

async function main() {
  if (process.env.NODE_ENV !== 'development' || process.env.CSI_QUIRINALE_PREVIEW !== '1')
    throw new Error('Import solo in development con opt-in');
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('Il database deve essere locale');
  const file = process.argv[2];
  if (!file) throw new Error('Specificare il percorso JSON');
  const raw = await readFile(file);
  prepareQuirinale(raw);
  const prisma = new PrismaClient();
  try {
    console.log(JSON.stringify(await importQuirinale(prisma, raw)));
  } finally {
    await prisma.$disconnect();
  }
}
if (require.main === module)
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : 'Import fallito');
    process.exitCode = 1;
  });
