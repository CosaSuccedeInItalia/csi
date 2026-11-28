import { ISTAT_COMUNI_PROVENANCE } from '@csi/shared';

export const ISTAT_COMUNI_URL = ISTAT_COMUNI_PROVENANCE.sourceUrl;

/** User-Agent esplicito: il sito ISTAT può avere un WAF. Non si simula un browser. */
export const ISTAT_COMUNI_USER_AGENT =
  'CosaSuccedeInItalia/0.1 (+https://cosasuccedeinitalia.it; import Elenco comuni ISTAT)';

export const ISTAT_COMUNI_TIMEOUT_MS = 30_000;
export const ISTAT_COMUNI_MAX_ATTEMPTS = 3;
export const ISTAT_COMUNI_MAX_BYTES = 20 * 1024 * 1024;
export const ISTAT_COMUNI_JOB_KEY = 'import-istat-comuni';
export const ISTAT_COMUNI_LEASE_MS = 180_000;
export const ISTAT_COMUNI_HEARTBEAT_MS = 30_000;
