# Sviluppo locale

## Prerequisiti

- Node.js 22 LTS (`>=22.13.0 <25`). L'immagine Docker usa `node:22-bookworm-slim`.
- pnpm `10.33.4`, fissato in `packageManager`. Con Corepack: `corepack enable && corepack prepare pnpm@10.33.4 --activate`.
- Docker Compose v2 per Postgres, API e worker. Non serve per `pnpm test`.

Versioni fissate nel lockfile: NestJS 11, Prisma 6, TypeScript 5.9, ESLint 10, PostgreSQL 17. NestJS 12 è solo ESM e non gira nei test Jest insieme all'output CommonJS del Nest CLI. Prisma 7 richiede ESM e un driver adapter: per questo bootstrap resta Prisma 6, con `PrismaClient` e `DATABASE_URL` nello schema.

## Configurazione

```bash
cp .env.example .env
```

`.env` può stare nella radice del repo oppure in `apps/backend`. Non va committato. L'unica variabile obbligatoria è `DATABASE_URL` (`postgresql://` o `postgres://`).

Con il Postgres di `compose.yml` (trust authentication, solo sviluppo):

```bash
DATABASE_URL=postgresql://csi@localhost:5432/csi
```

In produzione la connessione arriva dall'ambiente della VM, con password, e non si committano segreti. `CORS_ORIGIN` accetta un'origine, una lista separata da virgole, oppure `*` (solo prove locali). `PORT` di default è `3001`. `LOG_LEVEL` accetta `verbose`, `debug`, `log`, `warn`, `error`, `fatal`.

## Comandi

Dalla radice:

| Comando          | Effetto                                                    |
| ---------------- | ---------------------------------------------------------- |
| `pnpm install`   | Installa i workspace e scrive `pnpm-lock.yaml`             |
| `pnpm lint`      | ESLint ricorsivo                                           |
| `pnpm typecheck` | `tsc --noEmit` ricorsivo                                   |
| `pnpm test`      | Test unitari ed e2e del contratto health (Prisma simulato) |
| `pnpm build`     | Build di `@csi/shared` e poi del backend                   |
| `pnpm format`    | Prettier sulla radice e nei workspace                      |

`pnpm -r` rispetta l'ordine delle dipendenze: `@csi/backend` dipende da `@csi/shared`.

Prisma, dalla radice:

```bash
pnpm --filter @csi/backend prisma:generate
pnpm --filter @csi/backend prisma:migrate
pnpm --filter @csi/backend prisma:migrate:deploy
```

`prisma:migrate` è `prisma migrate dev` (sviluppo, crea migrazioni). `prisma:migrate:deploy` applica le migrazioni già presenti. La prima migrazione, `20261128120000_init`, crea solo `bootstrap_marker`: non è un modello di dominio.

## API e worker

Due processi, stesso codice, stesso database. L'API non carica il modulo di ingestion.

```bash
pnpm --filter @csi/backend prisma:generate
pnpm --filter @csi/backend build
pnpm --filter @csi/backend start:api
pnpm --filter @csi/backend start:worker
```

In watch mode: `start:dev:api` e `start:dev:worker`.

All'avvio la configurazione viene validata. Se `DATABASE_URL` manca, il processo termina. Se la variabile c'è ma PostgreSQL non risponde, l'API parte lo stesso e `GET /api/v1/health` risponde `503`. Il worker, invece, termina: non ha richieste da servire senza database.

Lo scheduler del worker non ha job. `withJobLock` usa `pg_try_advisory_xact_lock` dentro una transazione, così due esecuzioni dello stesso job non si sovrappongono. Va usato per la sezione critica, non per un import lungo.

OpenAPI: `http://localhost:3001/api/docs` (JSON su `/api/docs-json`).

## Docker Compose

```bash
docker compose up --build
```

Servizi: `postgres` (volume `csi-postgres-data` e healthcheck), `csi-backend` (porta `3001`, migrazioni all'avvio, parte solo se Postgres è healthy), `csi-worker` (stessa immagine, comando `worker`, parte dopo che l'health check dell'API è `200`). Non c'è il servizio frontend.

Verifica:

```bash
curl -sS http://localhost:3001/api/v1/health
```

Per il `503`, con l'API ancora accesa:

```bash
docker compose stop postgres
curl -sS -o /tmp/health.json -w "%{http_code}\n" http://localhost:3001/api/v1/health
docker compose start postgres
```

Il test di integrazione contro il database vero non è dentro `pnpm test`. Con Postgres in ascolto sulla porta 5432 e le migrazioni applicate:

```bash
DATABASE_URL=postgresql://csi@localhost:5432/csi pnpm --filter @csi/backend test:integration
```

## Layout

```
apps/backend/src/main.ts          API HTTP
apps/backend/src/worker.ts        processo di ingestion, senza HTTP
apps/backend/src/modules          moduli di dominio (oggi: health)
apps/backend/src/ingestion        scheduler; connectors, normalization e validation sono segnaposto
apps/backend/prisma               schema e migrazioni
packages/shared                   contratti condivisi, incluso HealthResponse
```

ESLint e Prettier stanno alla radice. Un frontend potrà fare `import base from '../../eslint.config.mjs'` e `extends` di `tsconfig.base.json`. La CI GitHub Actions è fuori da questo bootstrap.
