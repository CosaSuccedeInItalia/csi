# Convenzioni dei connettori

Queste regole valgono per il worker di ingestion. In questa PR ci sono solo i tipi in `types.ts` e questo testo: nessun connettore, nessuno scarico, nessun dato personale.

Il catalogo vive in `prisma/seed/`. Un dataset con `enabled = false` non si acquisisce. Il database rifiuta `enabled = true` se `catalog_license.reuse_status` non è `approved`.

## Struttura

```
apps/backend/src/ingestion/
  connectors/<source-slug>/<dataset-slug>/
    <dataset-slug>.connector.ts    fetch e parse, senza regole di dominio
    <dataset-slug>.schema.ts       colonne e tipi attesi, più l'hash dello schema
    __fixtures__/                  campione piccolo, header e poche righe
    README.md                      fonte, licenza, URL, formato, note
  normalization/                   trasformazioni usate da almeno due connettori
  validation/                      unicità, range, riferimenti
  scheduler/                       pianificazione nel processo worker
  types.ts                         contratti, senza logica di acquisizione
```

Un connettore ha tre responsabilità, descritte da `DatasetConnector`: `acquire`, `parse`, `map`. Validazione e persistenza sono comuni. Si estrae codice condiviso solo quando due connettori lo duplicano.

Il worker crea e droppa tabelle `UNLOGGED` nello schema PostgreSQL `staging` a ogni run. Quello schema non è in Prisma. Gli insert sono a batch parametrizzati. `COPY` solo se una misura lo richiede.

## Naming

- `source_slug`: ente, minuscolo (`istat`, `anpr`).
- `dataset_slug`: `<source>-<oggetto>[-<livello>]` (`istat-elenco-comuni`).
- Log e job: `ingestion.<dataset_slug>`.
- `connector_version`: sha o tag del codice. `version_no` è il progressivo della versione dati.
- Tabelle: snake_case, prefisso di area (`catalog_`, `ingestion_`, `territory_`). In TypeScript i campi sono camelCase.
- I codici istituzionali sono testo, con gli zeri (`'001001'`). Mai interi.
- Le API pubbliche espongono slug e codici istituzionali. Gli id interni restano nel database. I bigint, quando servono in un DTO, escono come stringhe.

## Idempotenza e deduplica

- Stesso dataset e stesso `content_sha256`: la run chiude con `skipped_unchanged`. Il vincolo è `UNIQUE (dataset_id, content_sha256)`.
- A livello di riga: upsert sulla chiave naturale dichiarata dal connettore e confronto di `row_hash`. Se la riga non è cambiata, conta come `rows_unchanged`.
- Duplicati nello stesso file: regola esplicita del connettore (scarto con warning, oppure errore). Niente fusione silenziosa.
- Duplicati fra fonti: tabelle di raccordo, non una merge nascosta.
- Incrementale solo se la fonte lo permette. Altrimenti full-refresh con diff.
- I record cessati non si cancellano: si chiude la validità oppure si aggiorna `last_seen`.
- Il portale legge solo `is_current`. Una sola versione corrente per dataset. Il rollback riattiva una versione precedente.

## Validazione

Prima della pubblicazione, nello staging:

1. Intestazioni attese, lette per nome. Un cambio di schema non previsto è `failed_validation`.
2. Tipi e formati: ISTAT a 6 cifre, catastale lettera più 3 cifre, date ISO, encoding dichiarato.
3. Unicità delle chiavi naturali.
4. Soglia di sanità rispetto alla versione precedente (variazione righe oltre la percentuale del dataset).
5. I codici territoriali devono esistere in `territory_*` alla data di riferimento. Quello che non si risolve va in `ingestion_quarantine` (`reason`, `payload` jsonb), non in una riga pubblicata.
6. Il report sta in `ingestion_dataset_version.validation_report`. Se la validazione fallisce, `is_current` non cambia.

Le sovrapposizioni di validità territoriale sono rifiutate dagli exclusion constraint. Quei casi si registrano in quarantena con una regola esplicita, non si forzano nel dominio.

## Logging

`ConsoleLogger` di NestJS 11 in JSON, uguale per API e worker. Un evento per fase: `fetch_started`, `fetch_done`, `parse_done`, `validation_done`, `publish_done`, `run_failed`.

Campi: `runId`, `datasetSlug`, `connectorVersion`, `durationMs`, `rowsRead`, `rowsInserted`, `rowsUpdated`, `rowsUnchanged`, `rowsRejected`, `httpStatus`, `bytes`, `errorCode`. Vedi `IngestionLogRecord`.

L'esito di verità è la riga di `ingestion_run`. I log servono al debug. Niente segreti, niente payload interi, niente dati personali. Metriche Prometheus non in questa fase.

## Rate limit

I numeri stanno su `catalog_source` (`default_rate_limit_per_min`, `max_concurrency`), mai nel connettore. ISTAT SDMX: limite ufficiale 5 richieste al minuto per IP; il seed usa 4. Concorrenza di default 1. Richieste sequenziali, timeout espliciti, retry con backoff esponenziale e jitter, rispetto di `Retry-After`, tetto di tentativi. Nessun retry su 401, 403 e 404.

Non aggirare WAF, CAPTCHA o limiti. Se la fonte blocca, la run è `failed_fetch` e l'abilitazione si decide a mano. Non interrogare la fonte più spesso della sua cadenza reale. Usare `HEAD` e `If-None-Match` quando la fonte li supporta.

File grandi in streaming. Niente insert singolo massivo.

## Termini d'uso e licenze

Il connettore non parte se `enabled` è false. Licenza e `attribution_text` viaggiano con la versione.

ShareAlike, non-commercial e licenze ambigue restano `pending_po_decision`. Non si pubblicano derivati finché il PO non decide. CC BY-SA 4.0 nel seed è in quello stato.

Nessuna credenziale e nessuna registrazione senza autorizzazione del PO. Nessuna fonte aggregatrice. Solo risorse pubbliche e documentate. Per l'HTML, i termini si verificano prima dello scraping.

Niente dati personali nel catalogo, nei log, nel seed e nei payload conservati (decisione PO #11). Un connettore su una fonte che ne contiene scarta i campi non necessari in `map`, dopo una valutazione GDPR.

## Lock, scheduler, retention

Il lock di un dataset è `ingestion_job_lock`: `owner`, `expires_at`, `heartbeat_at`. Si prende con un `UPDATE` condizionale (lease scaduto, oppure stesso owner) e si rinnova col heartbeat. Niente advisory lock di sessione per i job di ingestion.

`scheduler/scheduler.service.ts` ha ancora il lock advisory del bootstrap, senza job registrati. Non è il meccanismo dei connettori e questa PR non lo sostituisce: manca il ciclo di acquisizione.

Lo scheduler del worker sarà `@nestjs/schedule`, senza catch-up. All'avvio esegue una volta i dataset oltre `expected_max_staleness`. Non è implementato qui.

I grezzi stanno sul volume del worker in `/data/raw/<dataset>/<run_id>/`. Nel database restano `storage_uri` e `sha256`. Le run non si cancellano. Un job di housekeeping futuro elimina solo i file oltre la retention:

- `raw_reproducible = false`: si conservano tutte le acquisizioni valide. È il caso dell'elenco comuni, perché il permalink ISTAT viene sovrascritto.
- `raw_reproducible = true`: si conservano le ultime N. N è `raw_retention_count` del dataset, altrimenti il default di ambiente `2`.

Prima dello scarico il worker stima la dimensione e controlla lo spazio disco. Backup esterni o storage a pagamento solo con ok del PO.

## Territorio e provenienza

L'identità di un comune è `territory_comune.id`. Le FK dei moduli tematici puntano a quell'id; la versione si risolve per data sulla `daterange` `valid` (`[inizio, fine)`). I codici ISTAT e catastali sono attributi della versione e, quando non sono anagrafici, righe di `territory_comune_code_alias`.

`Provenance` è `{ source, dataset, license, attribution, referenceDate, lastAcquiredAt }`. Il tipo condiviso col frontend andrà in `@csi/shared` quando il contratto è concordato. Qui è solo l'interfaccia dei connettori.

PostGIS non è in questo modello. Quando servirà, l'immagine sarà `postgis/postgis` con la stessa major di PostgreSQL.
