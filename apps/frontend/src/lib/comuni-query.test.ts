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
      sort: 'nome',
      direction: 'asc',
    });
  });

  it('scarta provincia senza regione e limita pageSize a 100', () => {
    expect(parseComuniQuery({ provincia: '058', regione: '1', pageSize: '500' })).toEqual({
      q: '',
      regione: '',
      provincia: '',
      page: 1,
      pageSize: 100,
      sort: 'nome',
      direction: 'asc',
    });
  });

  it.each(['9007199254740993', '9007199254740991'])(
    'torna alla prima pagina per un valore od offset non rappresentabile (%s)',
    (page) => {
      expect(parseComuniQuery({ page }).page).toBe(1);
    },
  );
});

describe('comuniHref', () => {
  it('non mette in URL una ricerca più corta di 2 lettere', () => {
    expect(
      comuniHref({
        q: 'r',
        regione: '',
        provincia: '',
        page: 1,
        pageSize: 20,
        sort: 'nome',
        direction: 'asc',
      }),
    ).toBe('/comuni');
    expect(
      apiComuniQuery({
        q: 'r',
        regione: '03',
        provincia: '',
        page: 2,
        pageSize: 20,
        sort: 'nome',
        direction: 'asc',
      }).q,
    ).toBe('');
  });

  it('non inoltra una ricerca oltre il limite', () => {
    const raw = parseComuniQuery({ q: 'c'.repeat(101), regione: '12' });
    expect(comuniHref(raw)).toBe('/comuni?regione=12');
    expect(apiComuniQuery(raw).q).toBe('');
  });

  it('costruisce un indirizzo condivisibile', () => {
    expect(
      comuniHref({
        q: 'milano',
        regione: '03',
        provincia: '015',
        page: 2,
        pageSize: 20,
        sort: 'nome',
        direction: 'asc',
      }),
    ).toBe('/comuni?q=milano&regione=03&provincia=015&page=2');
  });

  it('normalizza e serializza ordinamento non predefinito insieme ai filtri e alla pagina', () => {
    const query = parseComuniQuery({
      q: 'Roma',
      regione: '12',
      provincia: '058',
      page: '3',
      sort: 'provincia',
      direction: 'desc',
    });
    expect(query).toMatchObject({ sort: 'provincia', direction: 'desc' });
    expect(comuniHref(query)).toBe(
      '/comuni?q=Roma&regione=12&provincia=058&page=3&sort=provincia&direction=desc',
    );
    expect(parseComuniQuery({ sort: 'non-valido', direction: 'later' })).toMatchObject({
      sort: 'nome',
      direction: 'asc',
    });
  });
});
