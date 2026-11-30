import type { Comune, Provincia, Provenance, Regione } from '@csi/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { redirect } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ComuneNotFound from '@/app/comuni/[codiceIstat]/not-found';
import HomePage from '@/app/page';
import { ComuneBrowser } from '@/features/comuni/comune-browser';
import { ComuneDetail } from '@/features/comuni/comune-detail';
import { ComuneList, EmptyResults, LoadError, Pagination } from '@/features/comuni/comune-list';
import { ComuneSearch } from '@/features/comuni/comune-search';
import { ProvenanceNote } from '@/features/comuni/provenance-note';
import { listComuni, listProvince, listRegioni } from '@/lib/territori';

const push = vi.fn();
const replace = vi.fn();
const router = { push, replace };
const searchParamsState = vi.hoisted(() => ({ value: '' }));
afterEach(() => {
  searchParamsState.value = '';
});
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(searchParamsState.value),
}));
vi.mock('@/lib/territori', () => ({
  listComuni: vi.fn(),
  listProvince: vi.fn(),
  listRegioni: vi.fn(),
}));
vi.mock('server-only', () => ({}));

const provenance: Provenance = {
  source: 'ISTAT',
  dataset: 'Elenco dei comuni italiani',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.it',
  attribution: 'Fonte: ISTAT – Elenco dei comuni italiani',
  sourceUrl: 'https://www.istat.it/classificazione/elenco-dei-comuni-italiani/',
  referenceDate: '2026-01-01',
  lastAcquiredAt: null,
};

const roma: Comune = {
  codiceIstat: '058091',
  nome: 'Roma',
  nomeAltraLingua: null,
  codiceCatastale: 'H501',
  capoluogoProvincia: true,
  regione: { codice: '12', nome: 'Lazio' },
  provincia: { codice: '058', nome: 'Roma', sigla: 'RM' },
};

const emptyQuery = {
  q: '',
  regione: '',
  provincia: '',
  page: 1,
  pageSize: 20,
  sort: 'nome' as const,
  direction: 'asc' as const,
};

const regioni: Regione[] = [
  { codice: '03', nome: 'Lombardia', ripartizione: 'Nord-ovest' },
  { codice: '12', nome: 'Lazio', ripartizione: 'Centro' },
];
const province: Provincia[] = [
  { codice: '215', nome: 'Milano', sigla: 'MI', regioneCodice: '03' },
  { ...roma.provincia, regioneCodice: '12' },
];

describe('ricerca e filtri', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
  });

  it('aggiorna i risultati durante la digitazione senza perdere il testo su risposte intermedie', () => {
    vi.useFakeTimers();
    try {
      const query = { ...emptyQuery, regione: '12', page: 4, pageSize: 50 };
      const { rerender } = render(
        <ComuneSearch query={query} regioni={regioni} province={province} />,
      );
      const field = screen.getByRole('searchbox');
      fireEvent.change(field, { target: { value: '0' } });
      act(() => vi.advanceTimersByTime(400));
      expect(replace).not.toHaveBeenCalled();

      fireEvent.change(field, { target: { value: '058' } });
      act(() => vi.advanceTimersByTime(400));
      expect(replace).toHaveBeenCalledExactlyOnceWith('/comuni?q=058&regione=12&pageSize=50', {
        scroll: false,
      });

      fireEvent.change(field, { target: { value: '058091' } });
      rerender(
        <ComuneSearch
          query={{ ...query, q: '058', page: 1 }}
          regioni={regioni}
          province={province}
        />,
      );
      expect(field).toHaveValue('058091');
      act(() => vi.advanceTimersByTime(400));
      expect(replace).toHaveBeenLastCalledWith('/comuni?q=058091&regione=12&pageSize=50', {
        scroll: false,
      });
      expect(push).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('espone provincia disabilitata senza regione e restituisce il focus con Escape', async () => {
    render(<ComuneSearch query={emptyQuery} regioni={regioni} province={province} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    const provincia = screen.getByRole('combobox', { name: 'Provincia' });
    expect(provincia).toBeDisabled();

    const regione = screen.getByRole('combobox', { name: 'Regione' });
    regione.focus();
    fireEvent.keyDown(regione, { key: 'ArrowDown' });
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(regione).toHaveFocus();
  });

  it('applica insieme testo e filtri dopo il cambio di regione e riparte dalla prima pagina', async () => {
    render(
      <ComuneSearch
        query={{ ...emptyQuery, regione: '03', provincia: '215', page: 4, pageSize: 50 }}
        regioni={regioni}
        province={province}
      />,
    );

    expect(screen.getByRole('search')).toHaveAttribute('action', '/comuni');
    expect(screen.getByRole('button', { name: /Filtri/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: /Filtri/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Roma' } });
    const regionTrigger = screen.getByRole('combobox', { name: 'Regione' });
    fireEvent.keyDown(regionTrigger, { key: 'ArrowDown' });
    fireEvent.keyDown(await screen.findByRole('option', { name: 'Lazio' }), { key: 'Enter' });
    const provinceTrigger = screen.getByRole('combobox', { name: 'Provincia' });
    fireEvent.keyDown(provinceTrigger, { key: 'ArrowDown' });
    fireEvent.keyDown(await screen.findByRole('option', { name: 'Roma (RM)' }), { key: 'Enter' });

    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Applica' }));
    expect(push).toHaveBeenCalledExactlyOnceWith(
      '/comuni?q=Roma&regione=12&provincia=058&pageSize=50',
    );
  });

  it('scarta solo i filtri non applicati alla chiusura esterna e conserva ricerca e ordinamento', async () => {
    render(
      <ComuneSearch
        query={{
          ...emptyQuery,
          regione: '03',
          provincia: '215',
          pageSize: 50,
          sort: 'provincia',
          direction: 'desc',
        }}
        regioni={regioni}
        province={province}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filtri/ }));
    const regionTrigger = screen.getByRole('combobox', { name: 'Regione' });
    fireEvent.keyDown(regionTrigger, { key: 'ArrowDown' });
    fireEvent.keyDown(await screen.findByRole('option', { name: 'Lazio' }), { key: 'Enter' });
    fireEvent.pointerDown(document.body);

    expect(screen.getByRole('button', { name: /Filtri/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: /Filtri/ }));
    expect(screen.getByRole('combobox', { name: 'Regione' })).toHaveTextContent('Lombardia');
    expect(screen.getByRole('combobox', { name: 'Provincia' })).toHaveTextContent('Milano (MI)');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Roma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca comuni' }));
    expect(push).toHaveBeenCalledExactlyOnceWith(
      '/comuni?q=Roma&regione=03&provincia=215&pageSize=50&sort=provincia&direction=desc',
    );
  });

  it('spiega il limite, porta il focus sul campo e accetta la correzione', () => {
    render(<ComuneSearch query={emptyQuery} regioni={regioni} province={province} />);
    const campo = screen.getByRole('searchbox');
    const cerca = screen.getByRole('button', { name: 'Cerca comuni' });
    fireEvent.change(campo, { target: { value: 'c'.repeat(101) } });
    fireEvent.click(cerca);

    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription(/Usa al massimo 100 caratteri/);
    expect(campo).toHaveFocus();
    expect(push).not.toHaveBeenCalled();

    fireEvent.change(campo, { target: { value: 'c'.repeat(100) } });
    fireEvent.click(cerca);
    expect(campo).toHaveAttribute('aria-invalid', 'false');
    expect(push).toHaveBeenCalledExactlyOnceWith(`/comuni?q=${'c'.repeat(100)}`);
  });
});

describe('URL dell’elenco comuni', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listRegioni).mockResolvedValue({ ok: true, data: regioni, provenance });
    vi.mocked(listProvince).mockResolvedValue({ ok: true, data: province, provenance });
  });

  it('mostra la panoramica della piattaforma e inoltra i vecchi URL query all’elenco', async () => {
    render(await HomePage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('heading', { name: 'CosaSuccedeInItalia' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'I pilastri della piattaforma' }),
    ).toBeInTheDocument();
    const pillarCards = Array.from(
      screen
        .getByRole('region', { name: 'I pilastri della piattaforma' })
        .querySelectorAll('.flowly-overview-area'),
    );
    expect(
      pillarCards.map((card) => [
        card.querySelector('h3')?.textContent,
        card.querySelector('p')?.textContent,
      ]),
    ).toEqual([
      ['Economia e tasse', 'Entrate, spese e debito'],
      ['Politica', 'Eletti, attività e decisioni'],
      ['Sanità', 'Costi, strutture e servizi'],
      ['Istruzione', 'Scuole e investimenti'],
      ['Opere pubbliche', 'Cantieri, costi e ritardi'],
      ['Appalti pubblici', 'Contratti e aggiudicatari'],
      ['Territorio', 'Comuni e qualità della vita'],
      ['Ambiente', 'Inquinamento e risorse'],
      ['Popolazione e lavoro', 'Demografia e occupazione'],
      ['Giustizia e sicurezza', 'Criminalità e tribunali'],
    ]);
    expect(screen.getByRole('heading', { name: 'Disponibile oggi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Elenco dei comuni' })).toHaveAttribute(
      'href',
      '/comuni',
    );
    expect(screen.queryByRole('link', { name: 'Mappa di Milano' })).not.toBeInTheDocument();
    expect(screen.getByText('Elenco territoriale e mappa comunale')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bilancio della Camera/ })).toHaveAttribute(
      'href',
      '/economia',
    );
    expect(screen.getAllByRole('link', { name: /Esplora i comuni/ })).toHaveLength(1);
    expect(
      screen.getByRole('region', { name: 'I pilastri della piattaforma' }).querySelectorAll('a'),
    ).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'ISTAT' })).toHaveAttribute(
      'href',
      provenance.sourceUrl,
    );
    expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/copyright',
    );
    expect(listComuni).not.toHaveBeenCalled();

    vi.mocked(redirect).mockClear();
    await HomePage({ searchParams: Promise.resolve({ q: 'Roma', page: '2', pageSize: '50' }) });
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/comuni?q=Roma&page=2&pageSize=50');
  });

  it('mostra il limite sul campo anche per un URL diretto e non invia la ricerca all’API', async () => {
    render(await ComuneBrowser({ query: { ...emptyQuery, q: 'c'.repeat(101), regione: '12' } }));

    expect(listComuni).not.toHaveBeenCalled();
    expect(screen.getByRole('searchbox')).toHaveAccessibleDescription(
      /Usa al massimo 100 caratteri/,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filtri/ }));
    expect(screen.getByRole('combobox', { name: 'Regione' })).toHaveTextContent('Lazio');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    { total: 0, totalPages: 0, href: '/comuni?q=Roma&regione=12&provincia=058&pageSize=50' },
    { total: 1, totalPages: 1, href: '/comuni?q=Roma&regione=12&provincia=058&pageSize=50' },
    {
      total: 51,
      totalPages: 2,
      href: '/comuni?q=Roma&regione=12&provincia=058&page=2&pageSize=50',
    },
  ])('porta a una pagina valida con $total risultati', async ({ total, totalPages, href }) => {
    const query = {
      q: 'Roma',
      regione: '12',
      provincia: '058',
      page: 7,
      pageSize: 50,
      sort: 'nome' as const,
      direction: 'asc' as const,
    };
    vi.mocked(listComuni).mockResolvedValue({
      ok: true,
      data: { items: [], meta: { page: 7, pageSize: 50, total, totalPages }, provenance },
      provenance,
    });
    vi.mocked(redirect).mockImplementation(() => {
      throw new Error('Redirect Next.js');
    });

    await expect(ComuneBrowser({ query })).rejects.toThrow('Redirect Next.js');
    expect(redirect).toHaveBeenCalledExactlyOnceWith(href);
  });
});

describe('elenco comuni', () => {
  it('mostra nome, sigla, regione e il badge di capoluogo', () => {
    render(
      <ComuneList
        items={[
          roma,
          {
            ...roma,
            codiceIstat: '058047',
            nome: 'Guidonia Montecelio',
            capoluogoProvincia: false,
            codiceCatastale: 'E263',
          },
        ]}
      />,
    );

    expect(screen.getAllByRole('link', { name: /^Roma$/ })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Roma$/ })[0]).toHaveAttribute(
      'href',
      '/comuni/058091',
    );
    expect(screen.getByRole('columnheader', { name: 'Provincia' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Codice ISTAT' })).toBeInTheDocument();
    expect(screen.getAllByText('Capoluogo')).toHaveLength(2);
    expect(screen.getAllByText('Guidonia Montecelio')).toHaveLength(2);
  });

  it('mostra una paginazione compatta e conserva filtri e ordinamento nei link', () => {
    const query = {
      ...emptyQuery,
      q: 'Roma',
      regione: '12',
      sort: 'provincia' as const,
      direction: 'desc' as const,
      page: 3,
      pageSize: 10,
    };
    render(
      <Pagination meta={{ page: 3, pageSize: 10, total: 96, totalPages: 10 }} query={query} />,
    );

    expect(screen.getByText('21–30 di 96 comuni')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pagina 4' })).toHaveAttribute(
      'href',
      '/comuni?q=Roma&regione=12&page=4&pageSize=10&sort=provincia&direction=desc',
    );
    expect(screen.getByRole('combobox', { name: 'Righe per pagina' })).toBeInTheDocument();
  });

  it('mostra lo stato vuoto', () => {
    render(<EmptyResults query={{ ...emptyQuery, q: 'zzz' }} />);

    expect(screen.getByRole('heading', { name: 'Nessun comune trovato' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mostra tutti i comuni' })).toHaveAttribute(
      'href',
      '/comuni',
    );
  });

  it('mostra lo stato di errore', () => {
    render(<LoadError href="/comuni?q=roma" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Non riusciamo a caricare i comuni');
    expect(screen.getByRole('link', { name: 'Riprova' })).toHaveAttribute('href', '/comuni?q=roma');
  });
});

describe('fonte e dettaglio', () => {
  it('mostra attribuzione, licenza e data di riferimento', () => {
    render(<ProvenanceNote provenance={provenance} />);

    const attribution = screen.getByRole('link', { name: provenance.attribution });
    expect(attribution).toHaveAttribute('href', provenance.sourceUrl);
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
      'href',
      provenance.licenseUrl,
    );
    expect(screen.getByText(/1 gennaio 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/Ultimo aggiornamento acquisito/)).not.toBeInTheDocument();
  });

  it('mostra tutti i campi del comune', () => {
    render(
      <ComuneDetail
        comune={roma}
        provenance={{ ...provenance, lastAcquiredAt: null }}
        backHref="/comuni?q=Roma&regione=12&page=2&pageSize=50"
      />,
    );

    expect(screen.getByRole('heading', { name: 'Roma' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Torna all’elenco' })).toHaveAttribute(
      'href',
      '/comuni?q=Roma&regione=12&page=2&pageSize=50',
    );
    expect(screen.getByText('058091')).toBeInTheDocument();
    expect(screen.getByText('H501')).toBeInTheDocument();
    expect(screen.getByText('Sì')).toBeInTheDocument();
    expect(screen.getByText('Lazio (12)')).toBeInTheDocument();
    expect(screen.getByText('Roma · RM (058)')).toBeInTheDocument();
    expect(screen.getByText('Non indicato')).toBeInTheDocument();
  });

  it('spiega il codice sconosciuto', () => {
    render(<ComuneNotFound />);
    expect(screen.getByRole('heading', { name: 'Comune non trovato' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Torna all’elenco' })).toHaveAttribute(
      'href',
      '/comuni',
    );
  });

  it('mantiene ricerca e filtri tornando da un codice sconosciuto', () => {
    searchParamsState.value = 'q=Roma&regione=12&provincia=058&page=2&pageSize=50';
    render(<ComuneNotFound />);
    expect(screen.getByRole('link', { name: 'Torna all’elenco' })).toHaveAttribute(
      'href',
      '/comuni?q=Roma&regione=12&provincia=058&page=2&pageSize=50',
    );
    searchParamsState.value = '';
  });
});
