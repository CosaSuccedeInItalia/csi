import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { municipalMapSchema } from './map-data';

export async function loadMunicipalMap(istatCode: string) {
  if (!/^\d{6}$/.test(istatCode)) return { state: 'missing' } as const;
  try {
    const file = path.join(process.cwd(), 'src/features/comuni/maps/data', `${istatCode}.json`);
    const payload: unknown = JSON.parse(await readFile(file, 'utf8'));
    const result = municipalMapSchema.safeParse(payload);
    if (result.success && result.data.istatCode === istatCode) {
      return { state: 'available', data: result.data } as const;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'missing' } as const;
  }
  return { state: 'unavailable' } as const;
}
