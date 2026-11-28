import { errorMessage, sanitize } from './sanitize';

describe('sanitize', () => {
  it('redacts postgres connection strings', () => {
    const message = sanitize('connect failed postgresql://csi:secret@db:5432/csi timeout');
    expect(message).toBe('connect failed postgresql://*** timeout');
    expect(message).not.toContain('secret');
  });

  it('reads an Error message', () => {
    expect(errorMessage(new Error('postgres://user:pw@localhost/csi'))).toBe('postgresql://***');
  });
});
