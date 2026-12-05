import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { errorMessage } from '../../common/sanitize';
import { SchedulerService } from '../../ingestion/scheduler/scheduler.service';
import { PrismaService } from '../../prisma/prisma.service';

export const CATALOG = 'https://www.quirinale.it/it/pagine/archivio-bilanci-10';
const MAX_BYTES = 2_000_000;
export function extractCatalog(html: string): string[] {
  if (!/archivio dei bilanci/i.test(html)) throw new Error('Catalogo privo del titolo atteso');
  const found = new Set<string>();
  for (const match of html.matchAll(
    /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi,
  )) {
    const label = match[2].replace(/<[^>]*>/g, ' ');
    if (!/(?:bilancio|previsione).*?(?:\d{4}|\bpdf\b)|conto\s+consuntivo|rendiconto/i.test(label))
      continue;
    let url: URL;
    try {
      url = new URL(match[1].replace(/&amp;/g, '&'), CATALOG);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' || url.hostname !== 'www.quirinale.it') continue;
    url.hash = '';
    found.add(url.href);
  }
  if (!found.size) throw new Error('Catalogo privo di documenti riconoscibili');
  return [...found].sort();
}
function knownUrls(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === 'string' && value.startsWith('https://www.quirinale.it/')) {
    const u = new URL(value);
    u.hash = '';
    found.add(u.href);
  } else if (Array.isArray(value)) for (const v of value) knownUrls(v, found);
  else if (value && typeof value === 'object')
    for (const v of Object.values(value)) knownUrls(v, found);
  return found;
}
export async function fetchCatalog(signal: AbortSignal): Promise<string> {
  const response = await fetch(CATALOG, {
    signal,
    redirect: 'error',
    headers: { 'User-Agent': 'CSI-Quirinale-catalog-monitor/1.0', Accept: 'text/html' },
  });
  if (!response.ok) throw new Error(`Catalogo HTTP ${response.status}`);
  if (!response.headers.get('content-type')?.toLowerCase().includes('text/html') || !response.body)
    throw new Error('Risposta catalogo non HTML');
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Buffer[] = [];
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > MAX_BYTES) throw new Error('Catalogo troppo grande');
      chunks.push(Buffer.from(result.value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}
@Injectable()
export class QuirinaleCatalogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuirinaleCatalogService.name);
  private readonly stop = new AbortController();
  private timer?: NodeJS.Timeout;
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
  ) {}
  onModuleInit() {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.CSI_QUIRINALE_PREVIEW === '1' &&
      process.env.CSI_QUIRINALE_COLLECTION === '1'
    )
      void this.check();
  }
  onModuleDestroy() {
    this.stop.abort();
    clearTimeout(this.timer);
  }
  async check() {
    let delay = 24 * 60 * 60 * 1000;
    try {
      const acquired = await this.scheduler.withJobLock('bilanci-quirinale-catalogo', async () => {
        try {
          const snapshot = await this.prisma.quirinaleSnapshot.findFirst({
            orderBy: [{ importedAt: 'desc' }, { id: 'desc' }],
            select: { source: true },
          });
          if (!snapshot) throw new Error('Nessuna fonte approvata importata');
          const signal = AbortSignal.any([this.stop.signal, AbortSignal.timeout(20000)]);
          const urls = extractCatalog(await fetchCatalog(signal));
          const known = knownUrls(snapshot.source);
          const result = {
            catalog: CATALOG,
            known: urls.filter((u) => known.has(u)),
            pending: urls.filter((u) => !known.has(u)),
            note: 'Nuovi documenti da verificare; nessun import automatico.',
          };
          await this.prisma.quirinaleCatalogCheck.create({
            data: { status: 'ok', result: result as Prisma.InputJsonObject },
          });
          this.logger.log(
            `Catalogo Quirinale: ${result.known.length} noti, ${result.pending.length} da validare`,
          );
        } catch (error) {
          if (this.stop.signal.aborted) return;
          delay = 60 * 60 * 1000;
          const message = errorMessage(error).slice(0, 1000);
          await this.prisma.quirinaleCatalogCheck.create({
            data: { status: 'error', result: { catalog: CATALOG, error: message } },
          });
          this.logger.warn(`Catalogo Quirinale non verificato: ${message}`);
        }
      });
      if (!acquired) delay = 60 * 60 * 1000;
    } catch (error) {
      delay = 60 * 60 * 1000;
      if (!this.stop.signal.aborted) this.logger.error(`Monitor Quirinale: ${errorMessage(error)}`);
    } finally {
      if (!this.stop.signal.aborted) this.timer = setTimeout(() => void this.check(), delay);
    }
  }
}
