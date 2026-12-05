import 'server-only';

import { cache } from 'react';

import comparison from './camera-consuntivo.json';
import history from './camera-storico.json';

type Amounts = { nome: string; titolo: string; pagina: number };
type Forecast = Amounts & {
  competenza: number;
  cassa: number;
  fondoCassaIniziale?: number;
  paginaFondoCassaIniziale?: number;
};
type Actual = Amounts & { impegni: number; pagato: number };

type IncomeForecast = Forecast & { partiteDiGiro: boolean };
type IncomeActual = Amounts & {
  partiteDiGiro: boolean;
  accertato: number;
  incassatoCompetenza: number;
  incassatoResidui: number;
  incassato: number;
  incassatoPubblicato?: number;
  previsioneDefinitiva?: number;
};

export type CameraClosingMetric =
  | 'avanzoAmministrazioneIniziale'
  | 'avanzoAmministrazioneFinale'
  | 'fondoCassaFinale'
  | 'pagamentiComplessivi'
  | 'risultatoCompetenza'
  | 'residuiAttiviPregressiCancellati'
  | 'residuiPassiviPregressiCancellati'
  | 'economieStanziamenti'
  | 'residuiAttiviNuovi'
  | 'residuiPassiviNuovi'
  | 'residuiAttiviFinali'
  | 'residuiPassiviFinali'
  | 'impiegoAvanzo';

type CameraClosing = Partial<Record<CameraClosingMetric, number>> & {
  fonti?: Partial<Record<CameraClosingMetric, { url: string; pagina: number; pagine?: number[] }>>;
};

export type CameraFunctionalSpending = {
  fonte: { url: string; pagina: number };
  righe: { attivita: string; stanziamenti: number; impegni: number }[];
  totali: { stanziamenti: number; impegni: number };
  scostamentiArrotondamento?: { stanziamenti: number; impegni: number };
};

export type BudgetYear = {
  anno: number;
  preventivo: Forecast;
  consuntivo: (Actual & { impegniDaPagare?: number }) | null;
  fontePreventivo: string;
  fonteConsuntivo: string | null;
  chiusura?: CameraClosing;
  riclassificazioneFunzionale?: CameraFunctionalSpending;
  capitoli: Partial<Record<string, { preventivo: Forecast | null; consuntivo: Actual | null }>>;
  entrate?: {
    preventivo?: Partial<Record<string, IncomeForecast>>;
    consuntivo?: Partial<Record<string, IncomeActual>>;
  };
};

export type CameraSnapshot = {
  collectedAt: string;
  history: readonly BudgetYear[];
  comparison: typeof comparison;
};

export function getCameraStateFunding(entry: BudgetYear) {
  const scheme = entry.consuntivo ? entry.entrate?.consuntivo : entry.entrate?.preventivo;
  const funding = scheme?.['1000'];
  return (
    funding && {
      cents: 'incassato' in funding ? funding.incassato : funding.cassa,
      page: funding.pagina,
    }
  );
}

export function getCameraIncomeTotal(
  entry: BudgetYear,
  stage: 'actual' | 'forecast' = entry.consuntivo ? 'actual' : 'forecast',
) {
  const income = stage === 'actual' ? entry.entrate?.consuntivo : entry.entrate?.preventivo;
  const chapters = Object.values(income ?? {}).flatMap((chapter) =>
    chapter && !chapter.partiteDiGiro ? [chapter] : [],
  );
  return chapters.length
    ? chapters.reduce(
        (total, chapter) => total + ('incassato' in chapter ? chapter.incassato : chapter.cassa),
        0,
      )
    : null;
}

export function getCameraStandardBudgetYear(entry: BudgetYear) {
  return {
    year: entry.anno,
    href: `/economia/${entry.anno}`,
    plannedSpending: {
      cents: entry.preventivo.cassa,
      source: `${entry.fontePreventivo}#page=${entry.preventivo.pagina}`,
    },
    paid: {
      cents: entry.consuntivo?.pagato ?? null,
      source:
        entry.fonteConsuntivo && entry.consuntivo
          ? `${entry.fonteConsuntivo}#page=${entry.consuntivo.pagina}`
          : null,
    },
  };
}

const bundled: CameraSnapshot = {
  collectedAt: '2026-12-04T23:46:53.459Z',
  history,
  comparison,
};

export const loadCameraSnapshot = cache(async (): Promise<CameraSnapshot> => {
  const backend = process.env.BACKEND_URL?.trim();
  if (!backend) return bundled;

  const response = await fetch(new URL('/api/v1/bilanci/camera', backend), { cache: 'no-store' });
  if (response.status === 404) return bundled;
  if (!response.ok)
    throw new Error(`Lettura del bilancio della Camera fallita (${response.status})`);
  return (await response.json()) as CameraSnapshot;
});
