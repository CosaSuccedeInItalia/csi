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

`.env` può stare nella radice del repo oppure in `apps/backend`. Non va committato. Obbligatorie: `DATABASE_URL` (`postgresql://` o `postgres://`) e, per Compose, `POSTGRES_PASSWORD`.

Compose pubblica Postgres e l'API solo su `127.0.0.1`. Non usa trust authentication. L'immagine crea il superuser `POSTGRES_USER` (default `csi`) e, al primo avvio del volume, lo script `docker/postgres/init-app-role.sh` crea `csi_app` senza privilegi di superuser e gli assegna lo schema `public`. Lo stesso script installa `btree_gist` in `public` e crea lo schema `staging` con proprietario `csi_app`. API, worker e migrazioni usano `csi_app` con la stessa password locale.

Su un volume PostgreSQL esistente, il proprietario del database applicativo esegue una volta questo SQL prima di lanciare `prisma migrate deploy` con `csi_app`:

```sql
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
CREATE SCHEMA IF NOT EXISTS staging AUTHORIZATION csi_app;
COMMIT;
```

Il passaggio conserva il volume e i dati. `csi_app` usa i due oggetti con i privilegi di schema e può continuare a eseguire le normali migrazioni senza `CREATE` sul database.

In produzione la connessione arriva dall'ambiente della VM e non si committano segreti. `CORS_ORIGIN` accetta un'origine o una lista separata da virgole. In `production` è obbligatoria e non può essere `*`; `*` resta ammesso solo in development e test. Senza variabile, fuori da production, il default è `http://localhost:3000`. `PORT` di default è `3001`. `LOG_LEVEL` accetta `verbose`, `debug`, `log`, `warn`, `error`, `fatal`.

Sulla `DATABASE_URL` si possono aggiungere `connection_limit` e `pool_timeout` (secondi) come parametri di query, per esempio `?connection_limit=5&pool_timeout=10`. I default di Prisma bastano finché non c'è un carico da misurare.

`/api/docs` resta attivo anche in produzione: il contratto è pubblico. Il rate limiting, se servirà, sta sul proxy (Caddy), non in questa API. La risposta non invia `X-Powered-By`.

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

`prisma:migrate` è `prisma migrate dev` (sviluppo, crea migrazioni). `prisma:migrate:deploy` applica le migrazioni già presenti. `20261128120000_init` crea solo `bootstrap_marker`. `20261128213000_job_lock` crea `job_lock`. `20261128230000_territory_istat` crea regioni, unità sovracomunali, comuni e la riga di acquisizione ISTAT.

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

Lo scheduler periodico non ha job ricorrenti. L'import dei comuni parte dal comando e, se le tabelle sono vuote, all'avvio del worker. `withJobLock` scrive un lease su `job_lock` (`job_key`, `owner`, `acquired_at`, `expires_at`): insert, oppure update solo se la riga è scaduta. Durante il job un heartbeat rinnova `expires_at`. A fine job la riga si cancella. Il task non sta in una transazione, quindi può durare più dei 5 secondi del timeout Prisma. Il lease di default è 60 secondi, il heartbeat 20. L'import dei comuni usa 3 minuti e 30 secondi. Si possono passare durate più corte ai test.

## Elenco comuni ISTAT

Il file ufficiale è l'XLSX `Elenco-comuni-italiani.xlsx` (CC BY 4.0). Il CSV omonimo nella stessa cartella è uno snapshot più vecchio (gennaio 2024, Windows-1252, 26 colonne): non si usa. La lettura passa da `read-excel-file` 9.3.20, senza advisory npm al momento dell'integrazione. Il pacchetto `xlsx` non si usa.

```bash
pnpm --filter @csi/backend build
pnpm --filter @csi/backend import:comuni
```

`ISTAT_COMUNI_FILE` punta a un XLSX locale e salta il download. Senza variabile, il worker scarica il permalink con User-Agent esplicito, timeout di 30 secondi e al massimo 3 tentativi. Il comando e l'avvio automatico prendono il lease `import-istat-comuni` su `job_lock`. L'import è un upsert: rilanciarlo non duplica. Checksum SHA-256 e data di acquisizione stanno in `territory_istat_acquisition`.

In Compose, con le migrazioni già applicate da `csi-backend`:

```bash
docker compose run --rm csi-worker import:comuni
```

Se le tabelle sono vuote, `csi-worker` avvia lo stesso import e ritenta dopo un minuto se fallisce o se il lease è occupato. L'API legge da PostgreSQL righe, totale e provenienza nello stesso snapshot.

Prima di pubblicare, l'import richiede almeno 7.850 comuni e tutte le 20 regioni ISTAT. Per la prima acquisizione con data di riferimento 21 febbraio 2026 richiede esattamente i 7.894 comuni pubblicati da ISTAT. Rispetto ai dati già pubblicati, rifiuta cali superiori allo 0,5% a livello nazionale o al maggiore fra due comuni e l'1% nella singola regione. Ogni comune già pubblicato deve trovare un corrispondente univoco nel nuovo file tramite catastale o codice ISTAT. Una ricodifica conserva l'identificativo interno. Un rifiuto conserva i dati e la provenienza dell'ultima acquisizione valida. Fusioni e soppressioni richiedono la riconciliazione esplicita prevista in #6.

OpenAPI: `http://localhost:3001/api/docs` (JSON su `/api/docs-json`).

## Docker Compose

```bash
docker compose up --build
```

Servizi: `postgres` (volume `csi-postgres-data`, healthcheck, porta `127.0.0.1:5432`), `csi-backend` (porta `127.0.0.1:3001`, migrazioni all'avvio, parte solo se Postgres è healthy), `csi-worker` (stessa immagine, comando `worker`, parte dopo che l'health check dell'API è `200` e importa i comuni se il database è vuoto), `csi-frontend` (immagine da `apps/frontend/Dockerfile`, porta `127.0.0.1:3000`, `BACKEND_URL=http://csi-backend:3001`). Serve un `.env` con `POSTGRES_PASSWORD`: Compose la interpola in `DATABASE_URL`.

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

La suite di integrazione usa il database PostgreSQL dedicato `csi_test` perché tronca le sue tabelle. Prima di caricare il setup, Jest richiede `CSI_TEST_DATABASE_URL` e rifiuta ogni altro nome di database.

Con Compose già avviato, crea il database una volta. Sostituisci `<password-locale>` con la stessa password configurata in `.env`.

```powershell
docker compose exec -T postgres psql -U csi -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE csi_test OWNER csi_app;'
docker compose exec -T csi-backend sh -c 'DATABASE_URL="${DATABASE_URL%/*}/csi_test" pnpm prisma:migrate:deploy'
$env:CSI_TEST_DATABASE_URL = 'postgresql://csi_app:<password-locale>@127.0.0.1:5432/csi_test'
pnpm --filter @csi/backend test:integration
```

Il test del lock lungo dura circa 6 secondi di proposito (`CSI_JOB_LOCK_TASK_MS` la accorcia solo se si accetta di non superare i 5 secondi).

## Import iniziale dei bilanci della Camera

Il worker cerca nuovi documenti dopo che in PostgreSQL è presente il primo snapshot. Su un database appena creato, avvia lo stack come descritto sopra e attendi che l’health dell’API risponda 200. Poi importa il set iniziale incluso nel repository:

```bash
docker compose cp apps/frontend/src/app/economia/camera-storico.json csi-backend:/tmp/camera-storico.json
docker compose cp apps/frontend/src/app/economia/camera-consuntivo.json csi-backend:/tmp/camera-consuntivo.json
docker compose exec -T csi-backend node prisma/import-camera-budget.mjs /tmp/camera-storico.json /tmp/camera-consuntivo.json 2026-12-04T23:46:53.459Z
curl -fsS http://localhost:3001/api/v1/bilanci/camera
```

Per questi file usa la data di raccolta indicata nel comando. L’API deve restituire lo snapshot con `collectedAt` pari a `2026-12-04T23:46:53.459Z`, lo storico e il confronto per capitolo con le fonti. Un secondo import con lo stesso timestamp aggiorna la stessa riga. Il worker ritenta la raccolta automaticamente dopo l’import iniziale.

Lo storico include le entrate per capitolo, i fondi di cassa iniziali dei preventivi e gli impegni dell’anno ancora da pagare per i titoli I–III. La chiusura del consuntivo contiene avanzo, risultato di competenza, economie, cassa finale, residui e relative pagine dei PDF ufficiali. Le economie sugli stanziamenti riguardano i titoli I–III. La cassa finale e i residui generali includono le partite di giro. Il prospetto «Spesa per attività» conserva la riclassificazione funzionale, gli stanziamenti iniziali e gli impegni dei titoli I–III, in euro interi come nel PDF. Le fonti conservano la pagina del prospetto. Il worker verifica le quadrature, incluse le differenze di arrotondamento del prospetto funzionale, prima di riportare i valori in un nuovo snapshot. Eventuali prospetti da riprovare sono segnalati nei log.

## Anteprima del bilancio del Quirinale

La sezione del Quirinale è disponibile solo quando l’anteprima è abilitata a runtime nel processo
frontend. Configurare `CSI_QUIRINALE_PREVIEW=1`, un `CSI_QUIRINALE_PREVIEW_TOKEN` di almeno 32
caratteri e, se l’API Quirinale è separata, `CSI_QUIRINALE_BACKEND_URL`. Quest’ultimo prevale su
`BACKEND_URL` solo per le richieste Quirinale; Camera e Senato continuano a usare la configurazione
esistente. Il token è inviato esclusivamente dal server nell’header `X-CSI-Quirinale-Token`: non
usare una variabile `NEXT_PUBLIC_*`.

Con l’opt-in spento le route Quirinale restituiscono 404 e il relativo tab non viene renderizzato.
Le route e la navigazione leggono il flag a runtime; non serve includerlo nella build. L’API preview
separata usa il proprio ambiente di sviluppo e la propria configurazione PostgreSQL.

## Changelog e tag

Prima di creare un tag stabile, aggiorna la prima voce di `apps/frontend/src/app/changelog/releases.json` con versione, data della release, titolo e note. La pagina `/changelog` usa il file incluso nella build frontend. Il workflow verifica la corrispondenza tra tag e prima voce prima di costruire e pubblicare le immagini. Pubblica la GitHub Release con le stesse note dopo aver verificato le immagini su GHCR.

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
