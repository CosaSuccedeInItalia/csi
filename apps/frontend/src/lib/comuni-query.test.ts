import { describe, expect, it } from 'vitest';

import { apiComuniQuery, comuniHref, parseComuniQuery } from './comuni-query';

describe('parseComuniQuery', () => {
  it('tiene solo i filtri validi e i valori di pagina', () => {
    expect(
      parseComuniQuery({
        q: '  Roma  ',
        regione: '12',
        provincia: '058',
        page: '3',
        pageSize: '50',
      }),
    ).toEqual({
      q: 'Roma',
      regione: '12',
      provincia: '058',
      page: 3,
      pageSize: 50,
    });
  });

  it('scarta provincia senza regione e limita pageSize a 100', () => {
    expect(parseComuniQuery({ provincia: '058', regione: '1', pageSize: '500' })).toEqual({
      q: '',
      regione: '',
      provincia: '',
      page: 1,
      pageSize: 100,
    });
  });
});

describe('comuniHref', () => {
  it('non mette in URL una ricerca più corta di 2 lettere', () => {
    expect(comuniHref({ q: 'r', regione: '', provincia: '', page: 1, pageSize: 20 })).toBe('/');
    expect(apiComuniQuery({ q: 'r', regione: '03', provincia: '', page: 2, pageSize: 20 }).q).toBe(
      '',
    );
  });

  it('costruisce un indirizzo condivisibile', () => {
    expect(
      comuniHref({ q: 'milano', regione: '03', provincia: '015', page: 2, pageSize: 20 }),
    ).toBe('/?q=milano&regione=03&provincia=015&page=2');
  });
});
