import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [historyFile, comparisonFile, collectedAt, destination = process.env.CSI_CAMERA_DATA_DIR] =
  process.argv.slice(2);

if (
  !historyFile ||
  !comparisonFile ||
  !destination ||
  !collectedAt ||
  !/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/i.test(collectedAt) ||
  !Number.isFinite(Date.parse(collectedAt))
) {
  throw new Error(
    'Uso: node scripts/publish-camera-snapshot.mjs <storico.json> <confronto.json> <data ISO con fuso> [cartella dati]',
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
await mkdir(destination, { recursive: true });
const file = join(destination, 'camera-snapshot.json');
const temporary = join(destination, `camera-snapshot-${randomUUID()}.tmp`);
try {
  await writeFile(temporary, JSON.stringify({ collectedAt, history, comparison }), { flag: 'wx' });
  await rename(temporary, file);
} finally {
  await rm(temporary, { force: true });
}
