import type { NextConfig } from 'next';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  output: 'standalone',
  outputFileTracingRoot: path.join(appDir, '../..'),
  outputFileTracingIncludes: {
    '/': ['./src/features/comuni/maps/data/015146.json'],
    '/comuni/*': ['./src/features/comuni/maps/data/*.json'],
    '/maplibre/*': ['./node_modules/maplibre-gl/dist/maplibre-gl-{worker,shared}.mjs'],
  },
  transpilePackages: ['@csi/shared'],
  // La homepage legge l'health check a ogni richiesta. Cache Components
  // terrebbe la pagina statica: resta disattivato.
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
