import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { municipalMapSchema } from './map-data';

export async function loadMunicipalMap(istatCode: string) {
  if (!/^\d{6}$/.test(istatCode)) return { state: 'missing' } as const;
  const bundledDataDir = path.resolve(process.cwd(), 'src/features/comuni/maps/data');
  const configuredDataDir = process.env.CSI_MUNICIPAL_MAP_DIR?.trim();
  const dataDir =
    istatCode === '015146' || !configuredDataDir
      ? bundledDataDir
      : path.resolve(process.cwd(), configuredDataDir);
  const file = path.resolve(dataDir, `${istatCode}.json`);
  const relativeFile = path.relative(dataDir, file);
  if (relativeFile.startsWith('..') || path.isAbsolute(relativeFile)) {
    return { state: 'missing' } as const;
  }

  try {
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
