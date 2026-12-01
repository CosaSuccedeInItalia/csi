# CosaSuccedeInItalia.it

Piattaforma nazionale open source per rendere accessibili, comprensibili e interconnesse le informazioni pubbliche sull'Italia.

Monorepo pnpm. Questo bootstrap contiene il backend NestJS (API e worker), PostgreSQL con Prisma e l'ambiente Docker Compose di sviluppo. Il frontend e la CI arrivano con issue separate.

## Stack

- Node.js 22 LTS, pnpm 10, TypeScript strict
- NestJS, Prisma, PostgreSQL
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

`GET /api/v1/comuni`, `GET /api/v1/comuni/{codiceIstat}`, `GET /api/v1/regioni`, `GET /api/v1/province`. L'elenco arriva dall'XLSX ISTAT importato dal worker, con attribuzione CC BY 4.0 in ogni risposta. La pagina è `http://localhost:3000/`, la scheda `http://localhost:3000/comuni/{codiceIstat}`. Il comando e le variabili sono in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Contribuire

Il flusso di lavoro è in [CONTRIBUTING.md](CONTRIBUTING.md). Per requisiti e stato di avanzamento vedi [visione](docs/VISION.md), [architettura](docs/ARCHITECTURE.md) e [roadmap](docs/ROADMAP.md).

## Licenze

Il codice è distribuito sotto [AGPL-3.0-only](LICENSE). La documentazione e i dati elaborati dal progetto sono distribuiti sotto [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) con attribuzione alle fonti originali, secondo la [decisione del Product Owner](https://github.com/CosaSuccedeInItalia/csi/issues/9#issuecomment-7245287788). Le licenze dei singoli dataset sono indicate nel [censimento delle fonti](docs/DATA_SOURCES.md).
