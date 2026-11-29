import type { Comune, Provincia, Provenance, Regione } from '@csi/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { redirect } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ComuneNotFound from '@/app/comuni/[codiceIstat]/not-found';
import { ComuneBrowser } from '@/features/comuni/comune-browser';
import { ComuneDetail } from '@/features/comuni/comune-detail';
import { ComuneList, EmptyResults, LoadError } from '@/features/comuni/comune-list';
import { ComuneSearch } from '@/features/comuni/comune-search';
import { ProvenanceNote } from '@/features/comuni/provenance-note';
import { listComuni, listProvince, listRegioni } from '@/lib/territori';

const push = vi.fn();
vi.mock('next/navigation', () => ({ redirect: vi.fn(), useRouter: () => ({ push }) }));
vi.mock('@/lib/territori', () => ({
  listComuni: vi.fn(),
  listProvince: vi.fn(),
  listRegioni: vi.fn(),
}));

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

const emptyQuery = { q: '', regione: '', provincia: '', page: 1, pageSize: 20 };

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
  });

  it('applica insieme testo e filtri dopo il cambio di regione e riparte dalla prima pagina', () => {
    render(
      <ComuneSearch
        query={{ ...emptyQuery, regione: '03', provincia: '215', page: 4, pageSize: 50 }}
        regioni={regioni}
        province={province}
      />,
    );

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Roma' } });
    fireEvent.change(screen.getByLabelText('Regione'), { target: { value: '12' } });
    const provincia = screen.getByLabelText('Provincia');
    expect(provincia).toHaveValue('');
    expect(screen.queryByRole('option', { name: 'Milano (MI)' })).toBeNull();
    fireEvent.change(provincia, { target: { value: '058' } });

    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    expect(push).toHaveBeenCalledExactlyOnceWith('/?q=Roma&regione=12&provincia=058&pageSize=50');
  });

  it('spiega il limite, porta il focus sul campo e accetta la correzione', () => {
    render(<ComuneSearch query={emptyQuery} regioni={regioni} province={province} />);
    const campo = screen.getByRole('searchbox');
    const cerca = screen.getByRole('button', { name: 'Cerca' });
    fireEvent.change(campo, { target: { value: 'c'.repeat(101) } });
    fireEvent.click(cerca);

    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription(/Usa al massimo 100 caratteri/);
    expect(campo).toHaveFocus();
    expect(push).not.toHaveBeenCalled();

    fireEvent.change(campo, { target: { value: 'c'.repeat(100) } });
    fireEvent.click(cerca);
    expect(campo).toHaveAttribute('aria-invalid', 'false');
    expect(push).toHaveBeenCalledExactlyOnceWith(`/?q=${'c'.repeat(100)}`);
  });
});

describe('URL dell’elenco comuni', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listRegioni).mockResolvedValue({ ok: true, data: regioni, provenance });
    vi.mocked(listProvince).mockResolvedValue({ ok: true, data: province, provenance });
  });

  it('mostra il limite sul campo anche per un URL diretto e non invia la ricerca all’API', async () => {
    render(await ComuneBrowser({ query: { ...emptyQuery, q: 'c'.repeat(101), regione: '12' } }));

    expect(listComuni).not.toHaveBeenCalled();
    expect(screen.getByRole('searchbox')).toHaveAccessibleDescription(
      /Usa al massimo 100 caratteri/,
    );
    expect(screen.getByLabelText('Regione')).toHaveValue('12');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    { total: 0, totalPages: 0, href: '/?q=Roma&regione=12&provincia=058&pageSize=50' },
    { total: 1, totalPages: 1, href: '/?q=Roma&regione=12&provincia=058&pageSize=50' },
    { total: 51, totalPages: 2, href: '/?q=Roma&regione=12&provincia=058&page=2&pageSize=50' },
  ])('porta a una pagina valida con $total risultati', async ({ total, totalPages, href }) => {
    const query = { q: 'Roma', regione: '12', provincia: '058', page: 7, pageSize: 50 };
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

    expect(screen.getByRole('link', { name: /^Roma$/ })).toHaveAttribute('href', '/comuni/058091');
    expect(screen.getAllByText('RM · Lazio')).toHaveLength(2);
    expect(screen.getAllByText('Capoluogo')).toHaveLength(1);
    expect(screen.getByText('Guidonia Montecelio')).toBeInTheDocument();
  });

  it('mostra lo stato vuoto', () => {
    render(<EmptyResults query={{ ...emptyQuery, q: 'zzz' }} />);

    expect(screen.getByRole('heading', { name: 'Nessun comune trovato' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mostra tutti i comuni' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('mostra lo stato di errore', () => {
    render(<LoadError href="/?q=roma" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Non riusciamo a caricare i comuni');
    expect(screen.getByRole('link', { name: 'Riprova' })).toHaveAttribute('href', '/?q=roma');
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
    render(<ComuneDetail comune={roma} provenance={{ ...provenance, lastAcquiredAt: null }} />);

    expect(screen.getByRole('heading', { name: 'Roma' })).toBeInTheDocument();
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
    expect(screen.getByRole('link', { name: 'Torna all’elenco' })).toHaveAttribute('href', '/');
  });
});
