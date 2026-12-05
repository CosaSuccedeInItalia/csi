import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import { errorMessage } from '../../common/sanitize';
import { SchedulerService } from '../../ingestion/scheduler/scheduler.service';
import { PrismaService } from '../../prisma/prisma.service';

const daily = 24 * 60 * 60 * 1000;
const retry = 60 * 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isHash = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

function isOfficialPdf(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^https:\/\/(?:www\.)?senato\.it\/service\/PDF\/PDFServer\/(?:DF|BGT)\/\d+\.pdf$/i.test(
    value,
  );
}

export function prepareSenatoSnapshot(value: unknown, previousSha256?: string) {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 2 ||
    value.istituzione !== 'Senato della Repubblica'
  )
    throw new Error('Risposta del collector Senato non valida');
  const kind = value.tipo_documento;
  const year = value.esercizio;
  if (!((kind === 'rendiconto' && year === 2025) || (kind === 'preventivo' && year === 2026)))
    throw new Error('Documento estraneo alla raccolta annuale del Senato');
  const source = Array.isArray(value.fonti) && value.fonti.length === 1 ? value.fonti[0] : null;
  if (
    !isRecord(source) ||
    source.id !== kind ||
    !isOfficialPdf(source.url) ||
    !isHash(source.sha256)
  )
    throw new Error('Provenienza del documento Senato non valida');
  const chapters = value.capitoli;
  const measure = kind === 'rendiconto' ? 'consuntivo_centesimi' : 'previsione_iniziale_centesimi';
  const totalKey =
    kind === 'rendiconto'
      ? 'consuntivo_spese_titoli_1_2_centesimi'
      : 'preventivo_iniziale_spese_titoli_1_2_centesimi';
  const totals = value.quadrature_generali;
  if (!isRecord(chapters) || !isRecord(totals) || !isAmount(totals[totalKey]))
    throw new Error('Prospetti Senato incompleti');
  let spendingTotal = 0;
  for (const direction of ['spese', 'entrate'] as const) {
    const rows = chapters[direction];
    if (!Array.isArray(rows) || rows.length === 0)
      throw new Error(`Prospetto ${direction} del Senato mancante`);
    const codes = new Set<string>();
    for (const row of rows as unknown[]) {
      if (
        !isRecord(row) ||
        typeof row.codice !== 'string' ||
        !/^\d+\.\d+$/.test(row.codice) ||
        typeof row.denominazione !== 'string' ||
        !row.denominazione.trim() ||
        typeof row.tipo !== 'string' ||
        !isAmount(row[measure]) ||
        !isRecord(row.fonte) ||
        row.fonte.url !== source.url ||
        !isAmount(row.fonte.pagina_pdf) ||
        row.fonte.pagina_pdf < 1 ||
        codes.has(row.codice)
      )
        throw new Error(`Capitolo del prospetto ${direction} del Senato non valido`);
      codes.add(row.codice);
      if (direction === 'spese' && (row.tipo === 'spesa_corrente' || row.tipo === 'spesa_capitale'))
        spendingTotal += row[measure];
    }
  }
  if (spendingTotal !== totals[totalKey]) throw new Error('Totale spese Senato discordante');
  const payload = {
    ...value,
    ...(previousSha256 ? { precedente_raccolta_sha256: previousSha256 } : {}),
  } as Prisma.InputJsonObject;
  return {
    referenceYear: year,
    contentSha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
    payload,
  };
}

type CatalogResult = {
  documents: unknown[];
  pending: string[];
  failures: string[];
  unchanged: string[];
};

function parseCatalog(raw: string): CatalogResult {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) throw new Error('Esito del catalogo Senato non valido');
  const textList = (value: unknown): string[] => {
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string'))
      throw new Error('Esito del catalogo Senato non valido');
    return value as string[];
  };
  if (!Array.isArray(parsed.documents)) throw new Error('Documenti del catalogo Senato non validi');
  return {
    documents: parsed.documents as unknown[],
    pending: textList(parsed.pending),
    failures: textList(parsed.failures),
    unchanged: textList(parsed.unchanged),
  };
}

@Injectable()
export class SenatoCollectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SenatoCollectionService.name);
  private timer?: NodeJS.Timeout;
  private readonly stop = new AbortController();

  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
  ) {}

  onModuleInit() {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.CSI_SENATO_PREVIEW === '1' &&
      process.env.CSI_SENATO_COLLECTION === '1'
    )
      void this.check();
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
    this.stop.abort();
  }

  private async check() {
    let delay = daily;
    try {
      const acquired = await this.scheduler.withJobLock('bilanci-senato-catalogo', async () => {
        const existing = await Promise.all(
          [2025, 2026].map((referenceYear) =>
            this.prisma.senatoBudgetSnapshot.findFirst({
              where: { referenceYear },
              orderBy: [{ importedAt: 'desc' }, { id: 'desc' }],
              select: { referenceYear: true, payload: true, contentSha256: true },
            }),
          ),
        );
        const latest = existing.filter((snapshot) => snapshot !== null);
        const known = latest.flatMap(({ payload }) => {
          if (!isRecord(payload) || !Array.isArray(payload.fonti)) return [];
          const { tipo_documento: kind, esercizio: year } = payload;
          if (!(
            (kind === 'rendiconto' && year === 2025) ||
            (kind === 'preventivo' && year === 2026)
          ))
            return [];
          return payload.fonti.flatMap((source: unknown) =>
            isRecord(source) &&
            source.id === kind &&
            isHash(source.sha256) &&
            isOfficialPdf(source.url)
              ? [`${kind}/${year}/${source.sha256}/${source.url}`]
              : [],
          );
        });
        const result = await this.collect(known);
        const snapshots = result.documents.map((document) => {
          const previous = isRecord(document)
            ? latest.find(({ referenceYear }) => referenceYear === document.esercizio)
            : undefined;
          return prepareSenatoSnapshot(document, previous?.contentSha256);
        });
        if (this.stop.signal.aborted) return;
        const saved = snapshots.length
          ? await this.prisma.senatoBudgetSnapshot.createMany({
              data: snapshots,
              skipDuplicates: true,
            })
          : { count: 0 };
        this.logger.log(
          `Catalogo Senato verificato: ${saved.count} nuovi import, ${result.unchanged.length} invariati; attesi: ${result.pending.join(', ') || 'nessuno'}`,
        );
        if (result.failures.length) {
          delay = retry;
          this.logger.warn(`Documenti Senato non importati: ${result.failures.join('; ')}`);
        }
      });
      if (!acquired) delay = retry;
    } catch (error) {
      delay = retry;
      if (!this.stop.signal.aborted)
        this.logger.error(`Controllo Senato non riuscito: ${errorMessage(error)}`);
    } finally {
      if (!this.stop.signal.aborted) this.timer = setTimeout(() => void this.check(), delay);
    }
  }

  private collect(known: string[]): Promise<CatalogResult> {
    return new Promise((resolve, reject) => {
      const child = execFile(
        'python3',
        ['prisma/senato/collect.py'],
        {
          signal: this.stop.signal,
          timeout: 5 * 60 * 1000,
          maxBuffer: 8_000_000,
        },
        (error, output, stderr) => {
          if (error) return reject(new Error(stderr.trim().slice(-2000) || errorMessage(error)));
          try {
            resolve(parseCatalog(output));
          } catch (cause) {
            reject(cause);
          }
        },
      );
      child.stdin?.on('error', reject);
      child.stdin?.end(JSON.stringify(known));
    });
  }
}
