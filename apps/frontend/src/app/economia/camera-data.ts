import 'server-only';

import { cache } from 'react';

import comparison from './camera-consuntivo.json';
import history from './camera-storico.json';

type Amounts = { nome: string; titolo: string; pagina: number };
type Forecast = Amounts & { competenza: number; cassa: number };
type Actual = Amounts & { impegni: number; pagato: number };

export type BudgetYear = {
  anno: number;
  preventivo: Forecast;
  consuntivo: Actual | null;
  fontePreventivo: string;
  fonteConsuntivo: string | null;
  capitoli: Partial<Record<string, { preventivo: Forecast | null; consuntivo: Actual | null }>>;
};

export type CameraSnapshot = {
  collectedAt: string;
  history: readonly BudgetYear[];
  comparison: typeof comparison;
};

const bundled: CameraSnapshot = {
  collectedAt: '2026-11-30T22:25:42+01:00',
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
