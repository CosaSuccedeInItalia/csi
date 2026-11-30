import { readFileSync } from 'node:fs';

const version = process.argv[2];
const notesFile = new URL('../apps/frontend/src/app/changelog/releases.json', import.meta.url);
const semVer = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function check({ upcoming, releases }) {
  if (version && !semVer.test(version))
    throw new Error('Indicare la versione SemVer senza il prefisso v.');
  if (!Array.isArray(releases))
    throw new Error('Indicare le versioni pubblicate in releases.json.');
  if (version && releases[0]?.version !== version) {
    throw new Error(
      `Aggiungere le note per la versione ${version} in testa a releases.json prima del tag.`,
    );
  }
  const seenVersions = new Set();
  for (const release of upcoming === null ? releases : [upcoming, ...releases]) {
    if (
      !release ||
      typeof release.version !== 'string' ||
      !semVer.test(release.version) ||
      seenVersions.has(release.version) ||
      !validDate(release.date) ||
      !hasText(release.title) ||
      !Array.isArray(release.changes) ||
      release.changes.length === 0 ||
      !release.changes.every(hasText)
    ) {
      throw new Error(
        `Note di release non valide per la versione ${release?.version ?? 'sconosciuta'}.`,
      );
    }
    seenVersions.add(release.version);
  }
}

try {
  check(JSON.parse(readFileSync(notesFile, 'utf8')));
  console.log(
    version ? `Note di release verificate per la versione ${version}.` : 'Changelog verificato.',
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
