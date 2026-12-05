import 'server-only';

import { cache } from 'react';
import { parseSenatoHistory, parseSenatoSnapshot } from './senato-contract';

export type SenatoSource = {
  id?: string;
  documento?: string;
  url: string;
  sha256?: string;
  pagine_estratte?: string;
  licenza?: string | null;
  note_riuso?: string;
};

export type SenatoPageSource = {
  url: string;
  pagina_pdf?: number;
  pagine_pdf?: number[];
};

export type SenatoHistoricChapter = {
  direzione: 'entrate' | 'spese';
  codice: string;
  titolo_bilancio: number;
  denominazione: string;
  denominazione_stato?: string;
  pagina_pdf?: number;
  fonte_url?: string;
  provenienza_riga?: string;
  esercizio: number;
  previsione_iniziale_euro?: string | null;
  previsione_definitiva_euro?: string | null;
  consuntivo_euro?: string | null;
  previsioni_stato_verifica?: string;
  verifica_riga?: string;
  confronto_automatico_ammesso?: boolean;
  confronto_consuntivo_riepilogo?: {
    valore_euro?: string | null;
    valore_analitico_euro?: string | null;
    colonne_testuali?: string[];
    esito?: string;
  };
  colonne_literal?: string[];
  colonne_malformate?: Array<{ indice?: number; testo_originale?: string }>;
  note?: string | string[];
  economia_euro?: string | null;
  prelievo_fondo_riserva_euro?: string | null;
  conflitto_fonte?: Record<string, string | number | null | undefined>;
  anomalia_denominazione?: Record<string, string | number | null | undefined>;
  conflitto_codice?: Record<string, string | number | null | undefined>;
  fonti_denominazione?: Array<{ url: string; pagina_pdf?: number; tipo?: string }>;
  [key: string]: unknown;
};

export type SenatoHistoricExercise = {
  esercizio: number;
  capitoli?: number;
  stati?: Record<string, number>;
  copertura?: {
    capitoli_totali?: number;
    confronti_automatici_ammessi?: number;
    sospesi?: number;
    nota?: string;
  };
  quadratura_spese?: Record<string, string | number | null | undefined>;
  quadratura_entrate?: Record<string, string | number | null | undefined>;
  note?: string[];
};

export type SenatoHistoricChapters = {
  titolo?: string;
  stato?: string;
  unita?: string;
  metodo?: string;
  sottovoci?: string;
  licenza_pdf?: string;
  limiti?: string[];
  capitoli?: SenatoHistoricChapter[];
  esercizi?: SenatoHistoricExercise[];
  politica_confronti?: { sospesi_esclusi?: number; misura_valida_per_il_riscontro?: string };
};

export type SenatoChapter = {
  codice: string;
  denominazione: string;
  tipo: string;
  previsione_iniziale_centesimi?: number | null;
  previsione_definitiva_centesimi?: number | null;
  consuntivo_centesimi?: number | null;
  spiegazione?: string | null;
  nota_perimetro_preventivo?: string | null;
  fonte?: SenatoPageSource;
  fonti_preventivo?: SenatoPageSource;
};

export type SenatoArticle = {
  codice_rendiconto: string;
  denominazione: string;
  fonte_rendiconto?: SenatoPageSource;
  previsione_definitiva_centesimi?: number | null;
  consuntivo_centesimi?: number | null;
  codice_preventivo?: string | null;
  previsione_iniziale_centesimi?: number | null;
  fonte_preventivo?: SenatoPageSource;
  associazione?: string | null;
  spiegazione?: string | null;
};

export type SenatoSuspendedAssociation = {
  codice_rendiconto: string;
  codice_preventivo: string;
  denominazione_preventivo: string;
  denominazione_rendiconto: string;
  previsione_iniziale_centesimi?: number | null;
  fonte_preventivo?: SenatoPageSource;
  fonte_rendiconto?: SenatoPageSource;
  motivo: string;
};

export type SenatoDocument = {
  schemaVersion?: number;
  stato?: string;
  istituzione?: string;
  esercizio: number;
  tipo_documento?: 'rendiconto' | 'preventivo';
  unita?: string;
  fonti?: SenatoSource[];
  condizioni_riuso?: {
    nota?: string;
    pdf_preventivo?: { stato?: string; licenza_esplicita?: string | null; url?: string };
    pdf_rendiconto?: { stato?: string; licenza_esplicita?: string | null; url?: string };
    pagina_istituzionale?: { url?: string; licenza_link?: string; riscontro?: string };
    linked_data?: { url?: string; licenza?: string; ambito?: string };
  };
  definizioni?: {
    criterio?: string;
    fonte_regolamento?: string | null;
    impegni_per_articolo?: string | null;
    residui_passivi_per_articolo?: string | null;
    pagamenti?: string | null;
    nota?: string | null;
  };
  capitoli: { entrate: SenatoChapter[]; spese: SenatoChapter[] };
  articoli?: SenatoArticle[];
  quadrature_generali?: Record<string, number | string | null | undefined>;
  fonti_quadrature?: Record<string, SenatoPageSource | undefined>;
  associazioni_sospese?: SenatoSuspendedAssociation[];
  righe_preventivo_non_associate?: Array<Record<string, unknown>>;
  righe_ambigue_estrazione?: Array<{
    codice_originale?: string;
    pagina_pdf?: number;
    esito?: string;
    valori_centesimi?: number[];
  }>;
  copertura?: Record<string, number | string | null | undefined>;
  impegni_residui_al_2023?: {
    data_riferimento?: string;
    totale_centesimi?: number;
    quadratura?: string;
    limite?: string;
    verifica?: string;
    voci?: Array<{
      codice_originale?: string;
      descrizione?: string;
      importo_centesimi?: number | null;
      fonte?: SenatoPageSource;
      associazione_articolo_2024?: string | null;
      nota?: string | null;
    }>;
  };
  limiti_fonte?: string[];
  difetti_estrazione_aperti?: string[];
  serie_annuale?: {
    stato?: string;
    unita?: string;
    metodo?: string;
    consuntivi?: Array<{
      esercizio: number;
      consuntivo_spese_titoli_I_II_netto_risparmi_euro?: string | null;
      consuntivo_spese_titoli_I_II_lordo_risparmi_euro?: string | null;
      risparmi_inclusi_nel_lordo_euro?: string | null;
      fonte_url?: string;
      pagina_pdf?: number;
      url_pagina?: string;
      partite_di_giro_incluse?: boolean | null;
      accantonamenti_euro?: string | null;
      effettivamente_erogato_euro?: string | null;
      fonte_accantonamenti_url?: string;
      nota?: string;
    }>;
    preventivo_2025?: {
      spese_lorde_euro?: string | null;
      risparmi_previsti_euro?: string | null;
      spese_nette_euro?: string | null;
      fonte_url?: string;
      pagina_pdf?: number;
      url_pagina?: string;
      nota?: string;
    };
    limiti?: string[];
  };
  serie_personale?: {
    fonte_url?: string;
    sha256_html?: string;
    consultato_il?: string;
    riuso?: string;
    nota?: string;
    serie?: Array<{
      anno: number;
      assistenti?: number | null;
      coadiutori?: number | null;
      segretari?: number | null;
      stenografi?: number | null;
      consiglieri?: number | null;
      totale_pubblicato?: number | null;
      somma_categorie?: number | null;
      quadratura?: string;
      data_puntuale?: string | null;
    }>;
  };
  serie_senatori?: {
    titolo?: string;
    fonte?: string;
    query?: string[];
    licenza?: { denominazione?: string; fonte?: string; licenza_url?: string };
    consultato_il?: string;
    metodo?: string;
    limitazioni?: string[];
    serie?: Array<{
      anno: number;
      data?: string;
      legislatura?: number;
      in_carica_totale?: number | null;
      senatori_a_vita_inclusi?: number | null;
      altri_senatori?: number | null;
      controlli?: Record<string, boolean | number>;
      risposta_totale?: { path?: string; sha256?: string };
      risposta_vita?: { path?: string; sha256?: string };
    }>;
  };
  dettaglio_preventivo_2025?: {
    titolo?: string;
    documento?: string;
    fonte_url?: string;
    pdf_sha256?: string;
    stato?: string;
    articoli?: Array<{
      codice: string;
      denominazione: string;
      previsione_iniziale_euro?: string | null;
      pagina_pdf?: number;
      fonte_url?: string;
    }>;
    quadrature?: Array<{
      direzione?: string;
      capitolo?: string;
      articoli_estratti?: number;
      articoli_importo_estratto?: number;
      somma_euro?: string;
      totale_documento_euro?: string;
      esito?: string;
      fonte_totale?: string;
    }>;
    totali_capitolo?: Array<{
      direzione?: string;
      capitolo?: string;
      pagina_pdf?: number;
      totale_euro?: string;
      riga?: string;
      fonte_url?: string;
    }>;
    controlli?: {
      articoli?: number;
      capitoli_quadrati?: number;
      entrate_comprese_fondo_euro?: string;
      spese_lorde_euro?: string;
      risparmi_euro?: string;
      spese_nette_euro?: string;
      metodo?: string;
    };
    partite_di_giro?: { previsione_iniziale_euro?: string | null; stato?: string; note?: string };
    riuso?: { stato?: string };
    limiti?: string[];
  };
  capitoli_storici?: SenatoHistoricChapters;
  [key: string]: unknown;
};

export type SenatoSnapshot = {
  id: string;
  referenceYear: number;
  contentSha256: string;
  importedAt: string;
  payload: SenatoDocument;
};

export type SenatoHistoryEntry = Omit<SenatoSnapshot, 'payload'>;
export type SenatoAnnualSeriesRecord = NonNullable<
  NonNullable<SenatoDocument['serie_annuale']>['consuntivi']
>[number];

const apiBase = () => process.env.CSI_SENATO_BACKEND_URL?.trim() || process.env.BACKEND_URL?.trim();
const previewToken = () => process.env.CSI_SENATO_PREVIEW_TOKEN?.trim();

async function requestSenato(path: string): Promise<unknown | null> {
  const backend = apiBase();
  const token = previewToken();
  // Both settings are runtime-only; the token is sent only in a server-to-server request.
  if (process.env.CSI_SENATO_PREVIEW !== '1' || !backend || !token) return null;
  const response = await fetch(new URL(`/api/v1/bilanci/senato${path}`, backend), {
    cache: 'no-store',
    headers: { 'X-CSI-Senato-Token': token },
  });
  if ([401, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error(`Lettura del bilancio del Senato fallita (${response.status})`);
  return response.json();
}

export const loadSenatoSnapshot = cache(async (year?: number): Promise<SenatoSnapshot | null> => {
  const path = year == null ? '' : `/${encodeURIComponent(String(year))}`;
  const value = await requestSenato(path);
  return value == null ? null : parseSenatoSnapshot(value);
});

export const loadSenatoHistory = cache(async (): Promise<SenatoHistoryEntry[]> => {
  const value = await requestSenato('/storico');
  return value == null ? [] : parseSenatoHistory(value);
});

export const loadSenatoAnnualSeriesRecord = cache(
  async (
    year: number,
  ): Promise<{
    snapshot: SenatoSnapshot;
    record: SenatoAnnualSeriesRecord;
    previous: SenatoAnnualSeriesRecord | null;
    records: SenatoAnnualSeriesRecord[];
    limits: string[];
  } | null> => {
    const snapshot = await loadSenatoSnapshot(2024);
    const records = snapshot?.payload.serie_annuale?.consuntivi;
    if (!snapshot || !records) return null;
    const record = records.find((item) => item.esercizio === year);
    if (!record) return null;
    const previous = records.find((item) => item.esercizio === year - 1) ?? null;
    return {
      snapshot,
      record,
      previous,
      records,
      limits: snapshot.payload.serie_annuale?.limiti ?? [],
    };
  },
);

export const loadSenatoArchive = cache(async () => {
  const [latest, history] = await Promise.all([loadSenatoSnapshot(), loadSenatoHistory()]);
  const metadata = new Map<number, SenatoHistoryEntry>();
  for (const entry of history) {
    const current = metadata.get(entry.referenceYear);
    if (!current || Date.parse(entry.importedAt) > Date.parse(current.importedAt)) {
      metadata.set(entry.referenceYear, entry);
    }
  }
  if (latest) metadata.set(latest.referenceYear, latest);

  const orderedMetadata = [...metadata.values()].sort(
    (left, right) => left.referenceYear - right.referenceYear,
  );
  const snapshots = await Promise.all(
    orderedMetadata.map(async (entry) =>
      latest?.referenceYear === entry.referenceYear
        ? latest
        : loadSenatoSnapshot(entry.referenceYear),
    ),
  );
  return {
    latest,
    history: orderedMetadata,
    years: snapshots.filter((snapshot): snapshot is SenatoSnapshot => snapshot !== null),
  };
});
