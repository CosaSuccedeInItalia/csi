import 'server-only';

import { cache } from 'react';

import { parseQuirinaleDetail, parseQuirinaleHistory } from './quirinale-contract';
import type { QuirinaleHistoryEntry, QuirinaleYearDetail } from './quirinale-contract';

function configuration() {
  const enabled = process.env.CSI_QUIRINALE_PREVIEW?.trim() === '1';
  const token = process.env.CSI_QUIRINALE_PREVIEW_TOKEN?.trim() ?? '';
  const backend = process.env.CSI_QUIRINALE_BACKEND_URL?.trim() || process.env.BACKEND_URL?.trim();
  if (!enabled || token.length < 32 || !backend) return null;
  try {
    const url = new URL(backend);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return { backend: url, token };
  } catch {
    return null;
  }
}

export function isQuirinalePreviewEnabled() {
  return configuration() !== null;
}

async function get(path: string): Promise<unknown | null> {
  const config = configuration();
  if (!config) return null;
  const response = await fetch(new URL(path, config.backend), {
    cache: 'no-store',
    headers: { 'X-CSI-Quirinale-Token': config.token },
  });
  if (response.status === 404 || response.status === 401 || response.status === 403) return null;
  if (!response.ok)
    throw new Error(`Lettura del bilancio del Quirinale fallita (${response.status})`);
  return response.json();
}

export const loadQuirinaleHistory = cache(async (): Promise<QuirinaleHistoryEntry[] | null> => {
  const value = await get('/api/v1/bilanci/quirinale/storico');
  return value == null ? null : parseQuirinaleHistory(value);
});

export const loadQuirinaleYear = cache(
  async (year: number): Promise<QuirinaleYearDetail | null> => {
    const value = await get(`/api/v1/bilanci/quirinale/${year}`);
    return value == null ? null : parseQuirinaleDetail(value, year);
  },
);
