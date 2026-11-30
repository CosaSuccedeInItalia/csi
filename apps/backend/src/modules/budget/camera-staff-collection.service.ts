import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorMessage } from '../../common/sanitize';
import { PrismaService } from '../../prisma/prisma.service';

const source =
  'https://conoscere.camera.it/lamministrazione/ordinamento-interno-della-camera/dipendenti-assegnati-alle-strutture';
const months =
  'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(
    ' ',
  );
const daily = 24 * 60 * 60 * 1000;
const retry = 60 * 60 * 1000;

function readObservation(html: string) {
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/&egrave;|&#232;|&#xE8;/gi, 'è')
    .replace(/&deg;|&#176;/gi, '°')
    .replace(/\s+/g, ' ');
  const match =
    /Il numero complessivo di dipendenti della Camera dei deputati,? al (\d{1,2})[°º]? ([a-z]+) (\d{4}),? è di (\d{1,3}(?:[. ]\d{3})+|\d+)\s*\./i.exec(
      text,
    );
  if (!match) throw new Error('Conteggio e data del personale non riconosciuti');
  const [, dayText, month, yearText, countText] = match;
  const day = Number(dayText);
  const year = Number(yearText);
  const monthIndex = months.indexOf(month.toLowerCase());
  const count = Number(countText.replace(/[. ]/g, ''));
  const referenceDate = new Date(Date.UTC(year, monthIndex, day));
  if (
    monthIndex < 0 ||
    referenceDate.getUTCDate() !== day ||
    referenceDate.getTime() > Date.now() ||
    count <= 0
  ) {
    throw new Error('Rilevazione del personale non valida');
  }
  return { referenceDate, count, scope: 'total', sourceUrl: source };
}

@Injectable()
export class CameraStaffCollectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CameraStaffCollectionService.name);
  private readonly stop = new AbortController();
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.check();
  }

  onModuleDestroy() {
    this.stop.abort();
    clearTimeout(this.timer);
  }

  private async check() {
    let delay = daily;
    try {
      const response = await fetch(source, {
        redirect: 'error',
        signal: AbortSignal.any([this.stop.signal, AbortSignal.timeout(30_000)]),
      });
      if (!response.ok) throw new Error(`Fonte personale Camera: HTTP ${response.status}`);
      const observation = readObservation(await response.text());
      await this.prisma.cameraStaffObservation.upsert({
        where: {
          referenceDate_scope: {
            referenceDate: observation.referenceDate,
            scope: observation.scope,
          },
        },
        create: observation,
        update: { count: observation.count, sourceUrl: observation.sourceUrl },
      });
      this.logger.log(
        `Personale Camera verificato: ${observation.count}, data ${observation.referenceDate.toISOString().slice(0, 10)}`,
      );
    } catch (error) {
      delay = retry;
      if (!this.stop.signal.aborted)
        this.logger.error(`Raccolta personale Camera non riuscita: ${errorMessage(error)}`);
    } finally {
      if (!this.stop.signal.aborted) this.timer = setTimeout(() => void this.check(), delay);
    }
  }
}
