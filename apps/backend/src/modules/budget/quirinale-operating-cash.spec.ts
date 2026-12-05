import { getQuirinaleOperatingCash } from './quirinale-operating-cash';

const chapters = [
  { direction: 'entrate', titleNumber: 1, plannedCashCents: 100 },
  { direction: 'entrate', titleNumber: 2, plannedCashCents: 0 },
  { direction: 'spese', titleNumber: 1, plannedCashCents: 90 },
  { direction: 'spese', titleNumber: 2, plannedCashCents: 25 },
];

describe('Flussi di cassa dell’esercizio del Quirinale', () => {
  it('richiede la quadratura di ciascun totale generale in cassa', () => {
    expect(
      getQuirinaleOperatingCash({
        chapters,
        outsideChapterItems: [],
        plannedRevenueCashCents: 100,
        plannedExpenseCashCents: 116,
      }),
    ).toEqual({
      operatingCashRevenueCents: 100,
      operatingCashExpenseCents: null,
      operatingCashRevenueTitles: { I: 100, II: 0 },
    });
  });

  it('rifiuta una colonna di cassa incompleta anche se la somma coincide', () => {
    expect(
      getQuirinaleOperatingCash({
        chapters: chapters.map((chapter, i) =>
          i === 1 ? { ...chapter, plannedCashCents: null } : chapter,
        ),
        outsideChapterItems: [],
        plannedRevenueCashCents: 100,
        plannedExpenseCashCents: 115,
      }),
    ).toEqual({
      operatingCashRevenueCents: null,
      operatingCashExpenseCents: 115,
      operatingCashSpendingTitles: { I: 90, II: 25 },
    });
  });

  it('conserva l’assenza del dato su un payload senza colonne di cassa', () => {
    expect(getQuirinaleOperatingCash({ chapters: [] })).toEqual({
      operatingCashRevenueCents: null,
      operatingCashExpenseCents: null,
    });
  });

  it('usa i subtotali documentati solo per il preventivo ufficiale corrispondente', () => {
    const archived =
      'https://www.quirinale.it/allegati_statici/bilancio_archivio/bilancio_2022.pdf';
    const verified = 'https://www.quirinale.it/allegati_statici/bilancio_2022/bilancio_2022.pdf';
    const detail = {
      year: 2022,
      chapters: [],
      plannedRevenueCashCents: null,
      plannedExpenseCashCents: null,
      sources: [{ url: archived }],
    };
    expect(getQuirinaleOperatingCash(detail)).toMatchObject({
      operatingCashRevenueCents: 23_491_960_000,
      operatingCashExpenseCents: 28_737_364_310,
      operatingCashRevenueSource: { url: verified, page: 5 },
      operatingCashExpenseSource: { url: verified, page: 12 },
      operatingCashRevenueTitles: { I: 22_447_500_000, II: 1_044_460_000 },
      operatingCashSpendingTitles: { I: 27_892_558_610, II: 844_805_700 },
    });
    expect(
      getQuirinaleOperatingCash({ ...detail, sources: [{ url: `${archived}?altro` }] }),
    ).toEqual({
      operatingCashRevenueCents: null,
      operatingCashExpenseCents: null,
    });
  });
});
