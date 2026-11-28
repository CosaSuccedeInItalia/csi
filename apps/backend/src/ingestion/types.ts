/**
 * Contratti dei connettori. Nessuna acquisizione: solo tipi.
 * L'oggetto provenance andrà in @csi/shared quando Backend e Frontend lo concordano.
 */

/** Provenienza esposta su ogni risorsa. Gli id interni non escono dalle API pubbliche. */
export interface Provenance {
  source: string;
  dataset: string;
  license: string;
  attribution: string;
  /** Data di riferimento del dato, YYYY-MM-DD. Non è la data di scarico. */
  referenceDate: string;
  /** Istante dell'ultima acquisizione riuscita, ISO 8601. */
  lastAcquiredAt: string;
}

export type IngestionLogEvent =
  'fetch_started' | 'fetch_done' | 'parse_done' | 'validation_done' | 'publish_done' | 'run_failed';

/** Una riga JSON per fase. Niente segreti e niente payload completi. */
export interface IngestionLogRecord {
  event: IngestionLogEvent;
  /** bigint di ingestion_run, serializzato come stringa. */
  runId: string;
  datasetSlug: string;
  connectorVersion: string;
  durationMs?: number;
  rowsRead?: number;
  rowsInserted?: number;
  rowsUpdated?: number;
  rowsUnchanged?: number;
  rowsRejected?: number;
  httpStatus?: number;
  bytes?: number;
  errorCode?: string;
}

/** Limiti letti da catalog_source. Il connettore non li hardcoda. */
export interface SourceRateLimit {
  defaultRateLimitPerMin: number | null;
  maxConcurrency: number;
}

/**
 * Lease della tabella `job_lock` del bootstrap.
 * Il heartbeat rinnova expiresAt: la tabella non ha una colonna heartbeat.
 */
export interface JobLockLease {
  jobKey: string;
  /** Identificativo del processo worker, non di una persona. */
  owner: string;
  acquiredAt: string;
  expiresAt: string;
}

/**
 * false: conservare tutti i grezzi delle acquisizioni valide.
 * true: conservare le ultime N, con N = rawRetentionCount oppure il default di ambiente (2).
 */
export interface RawRetentionPolicy {
  rawReproducible: boolean;
  rawRetentionCount: number | null;
}

/** Riferimento al grezzo sul volume. Il contenuto non sta nel database né in questo oggetto. */
export interface AcquiredArtifactRef {
  urlRequested: string;
  urlFinal: string;
  httpStatus: number | null;
  httpEtag: string | null;
  httpLastModified: string | null;
  /** Lunghezza in byte, come stringa: è un bigint. */
  contentLength: string | null;
  sha256: string;
  storageUri: string;
  fetchedAt: string;
}

export interface ParsedRow {
  /** Valori grezzi letti per nome di colonna, non per posizione. */
  values: Readonly<Record<string, string>>;
  naturalKey: string;
  rowHash: string;
}

export interface ValidationIssueSample {
  severity: 'error' | 'warning';
  ruleCode: string;
  affectedCount: number;
}

export interface ValidationReport {
  outcome: 'passed' | 'failed';
  schemaHash: string;
  issues: readonly ValidationIssueSample[];
}

export interface QuarantineRecord {
  runId: string;
  reason: string;
  payload: Readonly<Record<string, unknown>>;
}

export interface ConnectorRunContext {
  runId: string;
  datasetSlug: string;
  connectorVersion: string;
  referenceDate: string | null;
  rateLimit: SourceRateLimit;
  retention: RawRetentionPolicy;
}

/**
 * Tre responsabilità, senza persistenza e senza validazione condivisa.
 * acquire scarica e calcola il checksum; parse produce righe; map proietta sul dominio.
 */
export interface DatasetConnector<TRecord> {
  readonly sourceSlug: string;
  readonly datasetSlug: string;
  readonly parserSchemaHash: string;
  acquire(context: ConnectorRunContext): AsyncIterable<AcquiredArtifactRef>;
  parse(artifact: AcquiredArtifactRef, context: ConnectorRunContext): AsyncIterable<ParsedRow>;
  map(row: ParsedRow, context: ConnectorRunContext): TRecord;
}
