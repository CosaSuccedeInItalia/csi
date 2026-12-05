import { describe, expect, it } from 'vitest';

import type { QuirinaleYearDetail } from './quirinale-contract';
import { quirinaleStaffSpending } from './quirinale-staff';

describe('Quirinale staff spending cards', () => {
  it('uses the documented personnel and pension chapters with their exact sources', () => {
    const snapshot = {
      payload: {
        chapters: [
          {
            direction: 'spese',
            code: '10',
            shortTitle: 'Retribuzioni e indennità',
            plannedAccrualCents: 10000,
            source: { label: 'Bilancio', url: 'https://example.test/bilancio.pdf', page: 6 },
          },
          {
            direction: 'spese',
            code: '11',
            shortTitle: 'Contributi a carico del Quirinale',
            plannedAccrualCents: 2000,
            source: { label: 'Bilancio', url: 'https://example.test/bilancio.pdf', page: 6 },
          },
          {
            direction: 'spese',
            code: '20',
            shortTitle: 'Pensioni e reversibilità',
            plannedAccrualCents: 3000,
            source: { label: 'Bilancio', url: 'https://example.test/bilancio.pdf', page: 7 },
          },
        ],
      },
    } as QuirinaleYearDetail;

    const result = quirinaleStaffSpending(snapshot);
    expect(result.personnel).toEqual([
      {
        code: '10',
        label: '10 · Retribuzioni e indennità',
        amount: 10000,
        href: 'https://example.test/bilancio.pdf#page=6',
      },
      {
        code: '11',
        label: '11 · Contributi a carico del Quirinale',
        amount: 2000,
        href: 'https://example.test/bilancio.pdf#page=6',
      },
    ]);
    expect(result.pensions).toEqual([
      {
        code: '20',
        label: '20 · Pensioni e reversibilità',
        amount: 3000,
        href: 'https://example.test/bilancio.pdf#page=7',
      },
    ]);
  });

  it('keeps absent chapter amounts as unavailable', () => {
    const result = quirinaleStaffSpending(null);
    expect(result.personnel.map(({ amount }) => amount)).toEqual([null, null]);
    expect(result.pensions[0].amount).toBeNull();
    expect(result.personnel[0].href).toBeUndefined();
  });
});
