# CosaSuccedeInItalia.it

Piattaforma nazionale open source per rendere accessibili, comprensibili e interconnesse le informazioni pubbliche sull'Italia.

Il portale presenta lo storico e il dettaglio dei bilanci della Camera dei deputati.

## Stack

- Node.js 22 LTS, pnpm 10, TypeScript strict
- Frontend Next.js, React, Tailwind CSS e shadcn/ui, con layout Flowly
- API REST NestJS e worker separato
- PostgreSQL con Prisma e ambiente locale Docker Compose
- ESLint (flat config) e Prettier alla radice, estendibili dalle app

## Prerequisiti

- Node.js `>=22.13.0 <25`
- pnpm `10.33.4` (`corepack enable && corepack prepare pnpm@10.33.4 --activate`)
- Docker con Compose v2, per l'ambiente completo

## Avvio con Docker Compose

Al primo avvio copia `.env.example` in `.env` e sostituisci i segnaposto della password di sviluppo.

```bash
docker compose up --build
curl -sS http://localhost:3001/api/v1/health
```

Il frontend è su `http://localhost:3000` e la sezione bilanci su `http://localhost:3000/economia`.

L'API è su `http://localhost:3001` e OpenAPI su `http://localhost:3001/api/docs`. Il worker gira come processo separato, con lo stesso codice e lo stesso database.

PostgreSQL di sviluppo ascolta solo su `127.0.0.1`, con password letta da `.env`. L'applicazione usa il ruolo `csi_app`, che non è superuser.

## Sviluppo locale

I comandi, le variabili e i due processi sono in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## CI e release

GitHub Actions esegue lint, formattazione, typecheck, test, migrazioni su PostgreSQL di prova, audit e build sui push a `stage` e `main`. Il merge su uno di questi branch avvia la CI. I push sui branch feature e gli aggiornamenti delle pull request seguono il flusso di verifica locale.

Il workflow di release pubblica le immagini Docker sui tag stabili `vX.Y.Z`.

## Health check

`GET /api/v1/health`

```json
{
  "status": "ok",
  "service": "backend",
  "version": "0.1.0",
  "timestamp": "2026-11-28T20:00:00.000Z",
  "checks": { "database": "ok" }
}
```

`200` se PostgreSQL risponde. `503` con lo stesso schema e `"status": "error"`, `"checks": { "database": "error" }` se non risponde.

## Comuni

`GET /api/v1/comuni`, `GET /api/v1/comuni/{codiceIstat}`, `GET /api/v1/regioni`, `GET /api/v1/province`. L'elenco arriva dall'XLSX ISTAT importato dal worker, con attribuzione CC BY 4.0 in ogni risposta. Il comando e le variabili sono in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Contribuire

Il flusso di lavoro è in [CONTRIBUTING.md](CONTRIBUTING.md). Per requisiti e stato di avanzamento vedi [visione](docs/VISION.md), [architettura](docs/ARCHITECTURE.md) e [roadmap](docs/ROADMAP.md).

## Licenze

Il codice è distribuito sotto [AGPL-3.0-only](LICENSE). La documentazione e i dati elaborati dal progetto sono distribuiti sotto [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) con attribuzione alle fonti originali, secondo la [decisione del Product Owner](https://github.com/CosaSuccedeInItalia/csi/issues/9#issuecomment-7245287788). Le licenze dei singoli dataset sono indicate nel [censimento delle fonti](docs/DATA_SOURCES.md).
