import type { Comune, Provenance } from '@csi/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ComuneNotFound from '@/app/comuni/[codiceIstat]/not-found';
import { ComuneDetail } from '@/features/comuni/comune-detail';
import { ComuneList, EmptyResults, LoadError } from '@/features/comuni/comune-list';
import { ProvenanceNote } from '@/features/comuni/provenance-note';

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

    expect(screen.getByRole('link', { name: /Roma/ })).toHaveAttribute('href', '/comuni/058091');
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
