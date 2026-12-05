import type { SenatoDocument, SenatoHistoryEntry, SenatoSnapshot } from './senato-data';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMetadata(value: unknown): SenatoHistoryEntry {
  if (!isRecord(value)) throw new Error('Metadati della raccolta Senato non validi');
  const { id, referenceYear, contentSha256, importedAt } = value;
  if (
    (typeof id !== 'string' && typeof id !== 'number') ||
    !Number.isInteger(referenceYear) ||
    typeof contentSha256 !== 'string' ||
    typeof importedAt !== 'string' ||
    Number.isNaN(Date.parse(importedAt))
  ) {
    throw new Error('Metadati della raccolta Senato incompleti');
  }
  return { id: String(id), referenceYear: Number(referenceYear), contentSha256, importedAt };
}

export function parseSenatoSnapshot(value: unknown): SenatoSnapshot {
  if (!isRecord(value) || !isRecord(value.payload)) {
    throw new Error('La risposta del bilancio Senato non contiene il payload');
  }
  const metadata = parseMetadata(value);
  const payload = value.payload;
  const chapters = payload.capitoli;
  if (
    !Number.isInteger(payload.esercizio) ||
    (payload.tipo_documento !== undefined &&
      payload.tipo_documento !== 'rendiconto' &&
      payload.tipo_documento !== 'preventivo') ||
    !isRecord(chapters) ||
    !Array.isArray(chapters.entrate) ||
    !Array.isArray(chapters.spese)
  ) {
    throw new Error('Documento del bilancio Senato non valido');
  }
  if (Number(payload.esercizio) !== metadata.referenceYear) {
    throw new Error('Anno del documento e anno della raccolta Senato non corrispondono');
  }
  return { ...metadata, payload: payload as unknown as SenatoDocument };
}

export function parseSenatoHistory(value: unknown): SenatoHistoryEntry[] {
  if (!Array.isArray(value)) throw new Error('Lo storico Senato non è un elenco');
  return value.map(parseMetadata);
}
