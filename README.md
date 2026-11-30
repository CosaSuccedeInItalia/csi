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

```bash
docker compose up --build
curl -sS http://localhost:3001/api/v1/health
```

API su `http://localhost:3001`, OpenAPI su `http://localhost:3001/api/docs`. Il worker non espone porte: è un processo separato, stesso codice e stesso database.

PostgreSQL di sviluppo ascolta solo su `127.0.0.1`, con password letta da `.env`. L'applicazione usa il ruolo `csi_app`, che non è superuser. La licenza del codice è AGPL-3.0-only; il file `LICENSE` arriva con la issue #8.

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

## Note di versione

Il [changelog](http://localhost:3000/changelog) viene compilato nell'immagine del frontend. Ogni voce in `apps/frontend/src/app/changelog/releases.json` riporta versione, data e titolo. Durante lo sviluppo le novità in `upcoming` compaiono in anteprima con la versione prevista e la data delle note.

Prima di creare un tag stabile `vX.Y.Z`, spostare la voce da `upcoming` in testa a `releases` e verificare che riporti la versione `X.Y.Z` e la data di rilascio in formato `AAAA-MM-GG`. Impostare `upcoming` a `null` quando non ci sono altre novità in preparazione. Verificare con `node scripts/check-release-notes.mjs X.Y.Z` e includere il file nel commit da taggare. Il workflow controlla la voce prima di costruire entrambe le immagini. L'immagine del frontend mostra le versioni pubblicate presenti al tag.

## Contribuire

Un solo branch permanente: `main`. Il lavoro sta su branch `feature|fix|docs|refactor|chore/<issue>-descrizione` e entra tramite pull request. Non fare push su `main`.
