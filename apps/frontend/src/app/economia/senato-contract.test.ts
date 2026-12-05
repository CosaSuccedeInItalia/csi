import { describe, expect, it } from 'vitest';

import { parseSenatoHistory, parseSenatoSnapshot } from './senato-contract';

const payload = (year: number) => ({
  esercizio: year,
  capitoli: { entrate: [], spese: [] },
});

const metadata = (referenceYear: number) => ({
  id: `record-${referenceYear}`,
  referenceYear,
  contentSha256: 'a'.repeat(64),
  importedAt: '2026-12-01T10:00:00.000Z',
});

describe('Senato API response contract', () => {
  it('accepts a snapshot envelope and keeps its metadata beside the original payload', () => {
    const result = parseSenatoSnapshot({ ...metadata(2024), payload: payload(2024) });

    expect(result.referenceYear).toBe(2024);
    expect(result.id).toBe('record-2024');
    expect(result.payload.esercizio).toBe(2024);
  });

  it('rejects a payload whose exercise does not match the envelope year', () => {
    expect(() => parseSenatoSnapshot({ ...metadata(2024), payload: payload(2025) })).toThrow(
      'Anno del documento e anno della raccolta Senato non corrispondono',
    );
  });

  it('accepts history metadata without requiring the full payload', () => {
    const result = parseSenatoHistory([metadata(2023), metadata(2024)]);
    expect(result.map(({ referenceYear }) => referenceYear)).toEqual([2023, 2024]);
    expect(result[0]).not.toHaveProperty('payload');
  });

  it('rejects malformed or partial history metadata', () => {
    expect(() => parseSenatoHistory({ records: [] })).toThrow('Lo storico Senato non è un elenco');
    expect(() => parseSenatoHistory([{ id: 'record' }])).toThrow(
      'Metadati della raccolta Senato incompleti',
    );
  });
});
