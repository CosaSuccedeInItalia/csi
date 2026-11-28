import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  if (asset !== 'maplibre-gl-worker.mjs' && asset !== 'maplibre-gl-shared.mjs') {
    return new Response(null, { status: 404 });
  }

  const file = path.join(process.cwd(), 'node_modules/maplibre-gl/dist', asset);
  const source = await readFile(file, 'utf8');
  return new Response(source, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, must-revalidate',
    },
  });
}
