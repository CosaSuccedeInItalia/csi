# Anteprima locale dei bilanci del Senato

L'anteprima usa le proprie API e tabelle PostgreSQL. I token e i PDF restano fuori dal repository. Le fonti documentali e le associazioni sospese rimangono tracciate. La licenza dei singoli PDF va verificata prima della pubblicazione.

Per un database PostgreSQL locale dedicato, applicare le migrazioni con `prisma migrate deploy` e compilare il backend. In PowerShell, impostare `NODE_ENV=development`, `CSI_SENATO_PREVIEW=1` e `DATABASE_URL` con host `localhost`, `127.0.0.1` o `::1`; poi eseguire `pnpm --filter @csi/backend import:senato-preview -- <percorso-assoluto-json>`. L'import storico ammette soltanto i quattro SHA256 approvati, incluso il composito v3 con i capitoli storici 2015–2023. Ripetere un import non aggiunge una versione né modifica `importedAt`, data della prima importazione. Per il 2024 l'API preferisce il composito v3, poi v2, v1 e il documento base, indipendentemente dai reimport. I 20 capitoli storici sospesi restano distinti dai 535 con confronto automatico del consuntivo coincidente; tale confronto non certifica le denominazioni o le altre colonne. Una nuova revisione storica richiede verifica e modifica esplicita dell'elenco ammesso.

## Controllo automatico del catalogo

Nel Compose locale usare l'immagine del backend con `command: ["worker", "senato"]`, il `DATABASE_URL` del database dedicato all'anteprima Senato, `RUN_MIGRATIONS=false`, `NODE_ENV=development`, `CSI_SENATO_PREVIEW=1` e `CSI_SENATO_COLLECTION=1`. Questa modalità esegue soltanto l'acquisizione Senato e riusa il lock del worker. Il worker controlla il catalogo ufficiale Doc. VIII all'avvio, ogni 24 ore e dopo un'ora se il controllo fallisce. Con `docker compose logs csi-senato-worker` si vedono import, documenti invariati, documenti attesi ed errori da verificare.

La raccolta cerca il rendiconto 2025 e il preventivo annuale 2026 con identità riportata dal catalogo e dalla copertina. Registra i capitoli riconciliati in `senato_budget_snapshot` con URL, pagina, SHA-256 del PDF, esercizio e data di primo import. Un PDF invariato mantiene la data originale. Il lock del worker e il vincolo di unicità proteggono da esecuzioni concorrenti. Gli allegati VIII-bis e le previsioni pluriennali restano fuori dalla raccolta.

Un documento con formato non riconosciuto o importi incoerenti viene segnalato nei log e ritentato. I PDF restano in memoria durante l'elaborazione o in file temporanei eliminati a fine download. L'API dei dati resta nell'anteprima privata in sviluppo fino a verifica delle condizioni di riuso dei singoli documenti.

## API dell'anteprima

Per le API impostare nel solo ambiente backend `NODE_ENV=development`, `CSI_SENATO_PREVIEW=1` e `CSI_SENATO_PREVIEW_TOKEN` a un segreto casuale di almeno 32 byte. Il server Next deve ricevere lo stesso segreto esclusivamente nel suo ambiente server e inviarlo nell'header `X-CSI-Senato-Token`; non includerlo nel browser, nei log o nel repository. Senza ambiente development, opt-in o token valido l'API risponde 404. Usare solo una rete locale fidata e non pubblicare l'API né il token. Disattivare l'opt-in dopo la preview.

- `GET /api/v1/bilanci/senato`: ultima acquisizione; `id`, `referenceYear`, `contentSha256`, `importedAt`, `payload`.
- `GET /api/v1/bilanci/senato/storico`: array degli stessi metadati senza payload, ordinati per anno e prima importazione decrescenti.
- `GET /api/v1/bilanci/senato/:anno`: ultima acquisizione per anno, stesso envelope del primo endpoint; anno non numerico 400, anno non presente 404.

`payload` riproduce il JSON approvato, in particolare `fonti`, `capitoli`, `articoli`, `quadrature_generali`, `associazioni_sospese`, unità e limiti. Nessun dato sul personale viene inventato. Data di importazione e data della fonte sono concetti diversi: la prima non sostituisce le date documentate dalla fonte. Tutte le risposte hanno `Cache-Control: no-store`.
