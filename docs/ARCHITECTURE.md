# Architettura

Il progetto usa un monorepo pnpm con TypeScript strict. Su `main` sono integrati il backend NestJS, i contratti condivisi e l'ambiente Docker Compose locale con PostgreSQL e Prisma.

- L'API HTTP espone REST e OpenAPI. Il worker opera come processo separato, con lo stesso codice applicativo e database. Le richieste al portale leggono dati già acquisiti.
- Il worker valida i dati alla fonte, limita tempi e concorrenza e usa operazioni idempotenti. Conserva l'ultima acquisizione valida quando una nuova importazione fallisce. Metadati e convenzioni di acquisizione sono in lavorazione nell'[issue #6](https://github.com/CosaSuccedeInItalia/csi/issues/6).
- Il bootstrap frontend Next.js App Router, Tailwind e shadcn/ui e il primo percorso sui comuni sono nella [PR #16](https://github.com/CosaSuccedeInItalia/csi/pull/16). Il frontend consulta l'API e usa i contratti in `packages/shared`.

L'obiettivo per la prima produzione è una VM Ubuntu con Docker Compose. Caddy è l'unico servizio esposto pubblicamente e termina HTTPS. I servizi applicativi e PostgreSQL comunicano su reti private. Volumi, backup, controlli di salute, rotazione dei log e migrazioni controllate fanno parte di quella configurazione, soggetta all'approvazione del Product Owner.

Per avviare il sistema locale vedi [Sviluppo locale](DEVELOPMENT.md). Lo stato delle implementazioni è nella [roadmap](ROADMAP.md).
