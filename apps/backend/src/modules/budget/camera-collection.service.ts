import { spawn } from 'node:child_process';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { errorMessage } from '../../common/sanitize';

const daily = 24 * 60 * 60 * 1000;
const retry = 60 * 60 * 1000;

type Collection = { history: Prisma.InputJsonArray; imported: string[]; detailErrors: string[] };

function updateComparisonPayments(comparison: Prisma.JsonValue, history: Prisma.InputJsonArray) {
  const data = comparison as {
    fonti?: Record<string, { url: string }>;
    totali_verificati?: Record<string, { pagamenti_totali: number }>;
  } | null;
  if (!data?.fonti || !data.totali_verificati) return false;

  let changed = false;
  for (const entry of history) {
    if (!entry || typeof entry !== 'object') continue;
    const { anno, fonteConsuntivo, chiusura } = entry as {
      anno: number;
      fonteConsuntivo?: string;
      chiusura?: { pagamentiComplessivi?: number };
    };
    const paid = chiusura?.pagamentiComplessivi;
    const totals = data.totali_verificati[anno];
    if (!totals || paid === undefined || !Number.isSafeInteger(paid)) continue;
    if (!fonteConsuntivo || data.fonti[anno]?.url !== fonteConsuntivo) continue;
    if (totals.pagamenti_totali === paid / 100) continue;
    totals.pagamenti_totali = paid / 100;
    changed = true;
  }
  return changed;
}

@Injectable()
export class CameraCollectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CameraCollectionService.name);
  private timer?: NodeJS.Timeout;
  private active?: AbortController;
  private stopping = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.check();
  }

  onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    this.active?.abort();
  }

  private async check() {
    let delay = daily;
    try {
      const current = await this.prisma.cameraBudgetSnapshot.findFirst({
        orderBy: { collectedAt: 'desc' },
      });
      if (!current) {
        this.logger.warn('Raccolta Camera in attesa dell’import iniziale');
        delay = retry;
        return;
      }

      const result = await this.collect(current.history);
      if (result.detailErrors.length > 0) {
        delay = retry;
        const examples = result.detailErrors.slice(0, 3).join(' | ');
        this.logger.warn(
          `Dettagli dei bilanci da riprovare (${result.detailErrors.length}): ${examples}`,
        );
      }
      const comparisonUpdated = updateComparisonPayments(current.comparison, result.history);
      if (result.imported.length === 0 && !comparisonUpdated) {
        this.logger.log('Indice Camera verificato: nessun nuovo documento');
        return;
      }

      const imported = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(73849721)`;
        const latest = await tx.cameraBudgetSnapshot.findFirst({
          orderBy: { collectedAt: 'desc' },
          select: { collectedAt: true },
        });
        if (latest?.collectedAt.getTime() !== current.collectedAt.getTime()) return false;
        await tx.cameraBudgetSnapshot.create({
          data: {
            collectedAt: new Date(),
            history: result.history,
            comparison: current.comparison as Prisma.InputJsonValue,
          },
        });
        return true;
      });

      if (imported && result.imported.length > 0) {
        this.logger.log(`Nuova raccolta Camera importata (${result.imported.length} documenti)`);
      } else if (imported) {
        this.logger.log('Totali dei pagamenti del confronto Camera aggiornati');
      } else {
        delay = retry;
      }
    } catch (error) {
      delay = retry;
      if (!this.stopping) this.logger.error(`Raccolta Camera non riuscita: ${errorMessage(error)}`);
    } finally {
      if (!this.stopping) this.timer = setTimeout(() => void this.check(), delay);
    }
  }

  private collect(history: Prisma.JsonValue): Promise<Collection> {
    return new Promise((resolve, reject) => {
      const active = new AbortController();
      this.active = active;
      const child = spawn('python3', ['prisma/camera/collect.py'], {
        signal: active.signal,
        timeout: 5 * 60 * 1000,
      });
      let output = '';
      let error = '';
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        output += chunk;
        if (output.length > 10_000_000) active.abort();
      });
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        error = (error + chunk).slice(-2000);
      });
      child.stdin.on('error', reject);
      child.on('error', reject);
      child.on('close', (code) => {
        this.active = undefined;
        if (code !== 0) {
          reject(new Error(error.trim() || `Collector terminato con codice ${code}`));
          return;
        }
        try {
          resolve(JSON.parse(output) as Collection);
        } catch (cause) {
          reject(new Error('Risposta del collector non valida', { cause }));
        }
      });
      child.stdin.end(JSON.stringify(history));
    });
  }
}
