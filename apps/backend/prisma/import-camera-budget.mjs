import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const [historyFile, comparisonFile, collectedAt] = process.argv.slice(2);

if (
  !historyFile ||
  !comparisonFile ||
  !collectedAt ||
  !/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/i.test(collectedAt) ||
  !Number.isFinite(Date.parse(collectedAt))
) {
  throw new Error(
    'Uso: node prisma/import-camera-budget.mjs <storico.json> <confronto.json> <data ISO con fuso>',
  );
}

const readJson = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const [history, comparison] = await Promise.all([readJson(historyFile), readJson(comparisonFile)]);
if (
  !Array.isArray(history) ||
  history.length === 0 ||
  history.some(
    (row) =>
      !Number.isInteger(row?.anno) || !Number.isFinite(row?.preventivo?.cassa) || !row?.capitoli,
  ) ||
  new Set(history.map(({ anno }) => anno)).size !== history.length ||
  !Array.isArray(comparison?.capitoli) ||
  !comparison?.come_leggere ||
  !comparison?.totali_verificati
) {
  throw new Error('Dati della Camera incompleti o non validi');
}

history.sort((a, b) => a.anno - b.anno);
const prisma = new PrismaClient();
try {
  const snapshot = await prisma.cameraBudgetSnapshot.upsert({
    where: { collectedAt: new Date(collectedAt) },
    create: { collectedAt: new Date(collectedAt), history, comparison },
    update: { history, comparison },
    select: { collectedAt: true },
  });
  console.log(
    `Raccolta Camera importata: ${snapshot.collectedAt.toISOString()} (${history.length} anni)`,
  );
} finally {
  await prisma.$disconnect();
}
