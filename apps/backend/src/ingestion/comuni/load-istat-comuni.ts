import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  ISTAT_COMUNI_MAX_ATTEMPTS,
  ISTAT_COMUNI_MAX_BYTES,
  ISTAT_COMUNI_TIMEOUT_MS,
  ISTAT_COMUNI_URL,
  ISTAT_COMUNI_USER_AGENT,
} from './istat-comuni.constants';

const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

export interface LoadIstatComuniOptions {
  filePath?: string;
  url?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  maxBytes?: number;
  userAgent?: string;
  sleep?: (ms: number) => Promise<void>;
}

export async function loadIstatComuniBytes(options: LoadIstatComuniOptions = {}): Promise<Buffer> {
  if (options.filePath) {
    const filePath = path.isAbsolute(options.filePath)
      ? options.filePath
      : path.resolve(options.filePath);
    const bytes = await readFile(filePath);
    assertXlsx(bytes, options.maxBytes ?? ISTAT_COMUNI_MAX_BYTES);
    return bytes;
  }

  return download({
    url: options.url ?? ISTAT_COMUNI_URL,
    fetchImpl: options.fetchImpl ?? fetch,
    timeoutMs: options.timeoutMs ?? ISTAT_COMUNI_TIMEOUT_MS,
    maxAttempts: options.maxAttempts ?? ISTAT_COMUNI_MAX_ATTEMPTS,
    maxBytes: options.maxBytes ?? ISTAT_COMUNI_MAX_BYTES,
    userAgent: options.userAgent ?? ISTAT_COMUNI_USER_AGENT,
    sleep:
      options.sleep ??
      ((ms) =>
        new Promise((resolve) => {
          setTimeout(resolve, ms);
        })),
  });
}

export function isXlsx(bytes: Buffer): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

interface DownloadOptions {
  url: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  maxAttempts: number;
  maxBytes: number;
  userAgent: string;
  sleep: (ms: number) => Promise<void>;
}

async function download(options: DownloadOptions): Promise<Buffer> {
  let lastError = new Error('Download ISTAT non riuscito');
  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    try {
      const response = await options.fetchImpl(options.url, {
        headers: {
          'User-Agent': options.userAgent,
          Accept:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(options.timeoutMs),
      });
      const declared = contentLength(response);
      if (declared !== undefined && declared > options.maxBytes) {
        throw nonRetryable(`Risposta ISTAT troppo grande (${declared} byte)`);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > options.maxBytes) {
        throw nonRetryable(`Risposta ISTAT troppo grande (${bytes.length} byte)`);
      }
      if (response.ok && isXlsx(bytes)) {
        return bytes;
      }
      if (response.ok) {
        throw nonRetryable('ISTAT ha risposto 200 ma il corpo non è un XLSX');
      }
      const retryable = RETRY_STATUS.has(response.status);
      throw flagRetryable(new Error(`ISTAT ha risposto HTTP ${response.status}`), retryable);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Download ISTAT fallito');
      if (!canRetry(lastError) || attempt === options.maxAttempts) {
        throw new Error(
          `Download ISTAT non riuscito dopo ${attempt} tentativi: ${lastError.message}`,
          { cause: error },
        );
      }
      await options.sleep(500 * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}

function contentLength(response: Response): number | undefined {
  const raw = response.headers?.get('content-length');
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function assertXlsx(bytes: Buffer, maxBytes: number): void {
  if (bytes.length > maxBytes) {
    throw new Error(`File ISTAT troppo grande (${bytes.length} byte)`);
  }
  if (!isXlsx(bytes)) {
    throw new Error('Il file ISTAT non è un XLSX (manca la firma ZIP)');
  }
}

function nonRetryable(message: string): Error {
  return flagRetryable(new Error(message), false);
}

function flagRetryable(error: Error, retryable: boolean): Error {
  return Object.assign(error, { retryable });
}

function canRetry(error: Error): boolean {
  if ('retryable' in error && typeof error.retryable === 'boolean') {
    return error.retryable;
  }
  return true;
}
