/**
 * Contratto REST dell'elenco comuni ISTAT (issue #15).
 * Lo consumano backend e frontend: i nomi dei campi restano stabili.
 */

export const ISTAT_COMUNI_PROVENANCE = {
  source: 'ISTAT',
  dataset: 'Elenco dei comuni italiani',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.it',
  attribution: 'Fonte: ISTAT – Elenco dei comuni italiani',
  sourceUrl: 'https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.xlsx',
} as const;

/** Denominazione ufficiale della ripartizione geografica ISTAT. */
export const RIPARTIZIONI = ['Nord-ovest', 'Nord-est', 'Centro', 'Sud', 'Isole'] as const;

export type Ripartizione = (typeof RIPARTIZIONI)[number];

export interface Provenance {
  source: 'ISTAT';
  /** Testo del dataset. L'API invia `ISTAT_COMUNI_PROVENANCE.dataset`. */
  dataset: string;
  /** Testo della licenza. L'API invia `ISTAT_COMUNI_PROVENANCE.license`. */
  license: string;
  licenseUrl: string;
  attribution: string;
  sourceUrl: string;
  /** Data di riferimento del file, `YYYY-MM-DD`. Null se il foglio non la riporta. */
  referenceDate: string | null;
  /** Ultima acquisizione riuscita, ISO 8601. Null se l'elenco non è ancora stato importato. */
  lastAcquiredAt: string | null;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface TerritorioRef {
  codice: string;
  nome: string;
}

export interface ProvinciaRef extends TerritorioRef {
  sigla: string;
}

export interface Comune {
  /** Codice ISTAT del comune, 6 caratteri, zeri iniziali compresi. */
  codiceIstat: string;
  nome: string;
  nomeAltraLingua: string | null;
  codiceCatastale: string;
  capoluogoProvincia: boolean;
  regione: TerritorioRef;
  provincia: ProvinciaRef;
}

export interface Regione {
  /** Codice ISTAT della regione, 2 cifre. */
  codice: string;
  nome: string;
  /**
   * Denominazione ufficiale ISTAT: Nord-ovest, Nord-est, Centro, Sud o Isole.
   * È una stringa, non un enum, così il parser del frontend resta indipendente
   * dall'insieme chiuso.
   */
  ripartizione: string;
}

export interface Provincia {
  /**
   * Codice ISTAT dell'unità territoriale sovracomunale, 3 cifre.
   * Per Milano è `215` (città metropolitana). Il codice del comune `015146`
   * conserva invece il prefisso storico `015`.
   */
  codice: string;
  nome: string;
  sigla: string;
  /** Codice ISTAT della regione, 2 cifre. */
  regioneCodice: string;
}

export interface ComuniListResponse {
  data: Comune[];
  meta: PageMeta;
  provenance: Provenance;
}

export interface ComuneResponse {
  data: Comune;
  provenance: Provenance;
}

export interface RegioniResponse {
  data: Regione[];
  provenance: Provenance;
}

export interface ProvinceResponse {
  data: Provincia[];
  provenance: Provenance;
}
