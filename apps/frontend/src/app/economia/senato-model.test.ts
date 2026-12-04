import { describe, expect, it } from 'vitest';

import type { SenatoDocument, SenatoSnapshot } from './senato-data';
import {
  formatEuroAmount,
  getSenatoYearTotals,
  isComparableWithPrevious,
  parseEuroAmount,
  percentageDifference,
  sourcePageUrl,
  summarizeYearToYear,
} from './senato-model';

function makeDocument(year: number, withMissingValue = false): SenatoDocument {
  return {
    esercizio: year,
    unita: 'centesimi_di_euro',
    definizioni: { criterio: 'cassa · esempio test' },
    capitoli: {
      entrate: [],
      spese: [
        {
          codice: 'A',
          denominazione: 'Spesa corrente',
          tipo: 'spesa_corrente',
          previsione_iniziale_centesimi: 10000,
          previsione_definitiva_centesimi: 12000,
          consuntivo_centesimi: withMissingValue ? null : 11000,
        },
        {
          codice: 'B',
          denominazione: 'Spesa in conto capitale',
          tipo: 'spesa_capitale',
          previsione_iniziale_centesimi: 20000,
          previsione_definitiva_centesimi: 22000,
          consuntivo_centesimi: 21000,
        },
        {
          codice: 'G',
          denominazione: 'Partita di giro',
          tipo: 'partita_di_giro',
          previsione_iniziale_centesimi: null,
          previsione_definitiva_centesimi: 5000,
          consuntivo_centesimi: 4500,
        },
      ],
    },
  };
}

function makeSnapshot(year: number, missing = false): SenatoSnapshot {
  return {
    id: `test-${year}`,
    referenceYear: year,
    contentSha256: 'b'.repeat(64),
    importedAt: '2026-12-01T10:00:00.000Z',
    payload: makeDocument(year, missing),
  };
}

describe('Senato presentation calculations', () => {
  it('keeps initial, final and actual figures distinct and excludes giro items from titles I–II', () => {
    expect(getSenatoYearTotals(makeDocument(2024))).toEqual({
      initial: 30000,
      final: 34000,
      actual: 32000,
      paidTotal: null,
    });
  });

  it('does not turn a missing chapter amount into zero', () => {
    expect(getSenatoYearTotals(makeDocument(2024, true)).actual).toBeNull();
  });

  it('compares adjacent years only when unit, accounting criterion and chapter set match', () => {
    const earlier = makeSnapshot(2023);
    const current = makeSnapshot(2024);
    expect(isComparableWithPrevious(current, earlier)).toBe(true);
    expect(summarizeYearToYear(current, earlier)).toEqual({
      final: 0,
      actual: 0,
      finalPercent: '0%',
      actualPercent: '0%',
    });

    const nonAdjacent = makeSnapshot(2022);
    expect(isComparableWithPrevious(current, nonAdjacent)).toBe(false);
    expect(summarizeYearToYear(current, nonAdjacent)).toBeNull();
  });

  it('does not compare years with a missing amount or mismatched method', () => {
    expect(isComparableWithPrevious(makeSnapshot(2024, true), makeSnapshot(2023))).toBe(false);

    const changed = makeSnapshot(2023);
    changed.payload.definizioni!.criterio = 'competenza';
    expect(isComparableWithPrevious(makeSnapshot(2024), changed)).toBe(false);
  });

  it('parses Italian euro strings without changing absent values', () => {
    expect(parseEuroAmount('1.234.567,89')).toBe(1234567.89);
    expect(formatEuroAmount(null)).toBe('Non disponibile');
    expect(percentageDifference(10, 0)).toBeNull();
  });

  it('replaces an existing PDF fragment while preserving the source query', () => {
    expect(sourcePageUrl('https://example.test/document.pdf?version=2#old', 11)).toBe(
      'https://example.test/document.pdf?version=2#page=11',
    );
  });
});
