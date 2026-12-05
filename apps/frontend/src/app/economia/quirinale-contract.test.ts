import { describe, expect, it } from 'vitest';

import { parseQuirinaleDetail, parseQuirinaleHistory } from './quirinale-contract';

const source = { label: 'Bilancio', url: 'https://example.test/bilancio.pdf?download=1', page: 7 };

function detail() {
  return {
    referenceYear: 2024,
    importedAt: '2026-12-05T10:00:00.000Z',
    payload: {
      year: 2024,
      context: 'internal_preview',
      sourceRetrievedAt: '2026-12-04',
      plannedRevenueCents: 0,
      plannedExpenseCents: 10000,
      comparablePlannedExpenseCents: 9000,
      plannedRevenueCashCents: null,
      plannedExpenseCashCents: null,
      finalSurplusCents: null,
      sources: [source],
      chapters: [
        {
          direction: 'spese',
          code: 'A.1',
          title: 'Capitolo A',
          shortTitle: 'A',
          description: 'Descrizione',
          titleNumber: null,
          categoryNumber: null,
          plannedAccrualCents: 9000,
          plannedCashCents: null,
          plannedResidualCents: null,
          consuntivoCents: null,
          paidCents: null,
          source,
          subitems: [
            {
              title: 'Voce',
              evidence: 'Confronto OCR riconciliato',
              plannedAccrualCents: 9000,
              plannedCashCents: null,
              plannedResidualCents: null,
              source,
            },
          ],
        },
      ],
      evidence: 'Riga verificata',
      finalSurplusSource: null,
      consuntivoCents: null,
      paidCents: null,
      receivedCents: null,
    },
  };
}

describe('Quirinale API contract', () => {
  it('accepts missing cash and preserves explicit zero, null numbering, and subitem evidence', () => {
    const parsed = parseQuirinaleDetail(detail(), 2024);
    expect(parsed.payload.plannedRevenueCents).toBe(0);
    expect(parsed.payload.plannedRevenueCashCents).toBeNull();
    expect(parsed.payload.chapters[0].titleNumber).toBeNull();
    expect(parsed.payload.chapters[0].subitems[0].evidence).toBe('Confronto OCR riconciliato');
  });

  it('accepts an empty source title for a documented zero subitem', () => {
    const value = structuredClone(detail()) as unknown as {
      payload: {
        chapters: Array<{ subitems: Array<{ title: string; plannedAccrualCents: number | null }> }>;
      };
    };
    value.payload.chapters[0].subitems[0].title = '';
    value.payload.chapters[0].subitems[0].plannedAccrualCents = 0;
    const parsed = parseQuirinaleDetail(value, 2024);
    expect(parsed.payload.chapters[0].subitems[0].title).toBe('');
    expect(parsed.payload.chapters[0].subitems[0].plannedAccrualCents).toBe(0);
  });

  it('preserves optional cash and residuals for documented out-of-chapter items', () => {
    const value = structuredClone(detail()) as unknown as { payload: Record<string, unknown> };
    value.payload.outsideChapterItems = [
      {
        direction: 'spese',
        title: 'Posta documentata fuori capitolo',
        amountCents: 500,
        plannedCashCents: 400,
        plannedResidualCents: null,
        source,
      },
    ];
    const parsed = parseQuirinaleDetail(value, 2024);
    expect(parsed.payload.outsideChapterItems?.[0]).toMatchObject({
      amountCents: 500,
      plannedCashCents: 400,
      plannedResidualCents: null,
    });
  });

  it('accepts a cash-only out-of-chapter item without rendering competence as zero', () => {
    const value = structuredClone(detail()) as unknown as { payload: Record<string, unknown> };
    value.payload.outsideChapterItems = [
      {
        direction: 'spese',
        title: 'Fondo iniziale di cassa',
        amountCents: null,
        plannedCashCents: 500,
        plannedResidualCents: null,
        source,
      },
    ];
    const parsed = parseQuirinaleDetail(value, 2024);
    expect(parsed.payload.outsideChapterItems?.[0]).toMatchObject({
      amountCents: null,
      plannedCashCents: 500,
    });
  });

  it('rejects actuals and non-HTTPS provenance', () => {
    const badActuals = detail();
    (badActuals.payload.chapters[0] as unknown as { paidCents: number }).paidCents = 0;
    expect(() => parseQuirinaleDetail(badActuals, 2024)).toThrow(/consuntivi o pagamenti/);
    const badSource = detail();
    badSource.payload.sources[0].url = 'http://example.test/source.pdf';
    expect(() => parseQuirinaleDetail(badSource, 2024)).toThrow(/HTTPS/);
  });

  it('keeps absent values distinct and rejects duplicate history years', () => {
    const row = {
      referenceYear: 2024,
      importedAt: '2026-12-05T10:00:00Z',
      payload: {
        year: 2024,
        context: 'internal_preview',
        sourceRetrievedAt: '2026-12-04',
        plannedRevenueCents: 0,
        plannedExpenseCents: 100,
        comparablePlannedExpenseCents: null,
        plannedRevenueCashCents: null,
        plannedExpenseCashCents: null,
        finalSurplusCents: null,
      },
    };
    expect(parseQuirinaleHistory([row])[0].payload.comparablePlannedExpenseCents).toBeNull();
    expect(() => parseQuirinaleHistory([row, row])).toThrow(/duplicati/);
  });
});
