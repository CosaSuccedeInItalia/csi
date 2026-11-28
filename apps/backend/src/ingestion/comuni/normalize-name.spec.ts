import { normalizeName } from './normalize-name';

describe('normalizeName', () => {
  it('folds case and Italian accents', () => {
    expect(normalizeName('Milano')).toBe('milano');
    expect(normalizeName('FORLÌ')).toBe('forli');
    expect(normalizeName('Agliè')).toBe('aglie');
    expect(normalizeName('Città di Castello')).toBe('citta di castello');
  });

  it('keeps apostrophes and collapses whitespace', () => {
    expect(normalizeName("  Albiano   d'Ivrea ")).toBe("albiano d'ivrea");
    expect(normalizeName("Valle d'Aosta/Vallée d'Aoste")).toBe("valle d'aosta/vallee d'aoste");
  });

  it('treats a combining accent like a precomposed one', () => {
    expect(normalizeName('Citta\u0300')).toBe('citta');
  });
});
