# Anteprima locale del bilancio Senato 2024

La licenza delle fonti non è accertata. Questa funzione è riservata all'anteprima locale autorizzata, non abilita la pubblicazione e non scarica dati. Il documento e i token restano fuori dal repository. La tabella e le API sono separate dalla Camera. I sei confronti sospesi restano tali, e le fonti e le limitazioni sono conservate nel documento originale.

Per un database PostgreSQL locale dedicato, applicare le migrazioni con `prisma migrate deploy` e compilare il backend. In PowerShell, impostare `NODE_ENV=development`, `CSI_SENATO_PREVIEW=1` e `DATABASE_URL` con host `localhost`, `127.0.0.1` o `::1`; poi eseguire `pnpm --filter @csi/backend import:senato-preview -- <percorso-assoluto-json>`. L'import ammette soltanto i tre SHA256 approvati: documento 2024 originale, composito con serie annuale e personale, e composito v2 con senatori e preventivo 2025. Ripetere un import non aggiunge una versione né modifica `importedAt`, data della prima importazione. Per il 2024 l'API preferisce il composito v2, poi v1, poi il documento base, indipendentemente dai reimport. Una nuova revisione richiede verifica e modifica esplicita dell'elenco ammesso; la struttura conserva le revisioni precedenti. Nessuna acquisizione remota è automatica.

Per le API impostare nel solo ambiente backend `NODE_ENV=development`, `CSI_SENATO_PREVIEW=1` e `CSI_SENATO_PREVIEW_TOKEN` a un segreto casuale di almeno 32 byte. Il server Next deve ricevere lo stesso segreto esclusivamente nel suo ambiente server e inviarlo nell'header `X-CSI-Senato-Token`; non includerlo nel browser, nei log o nel repository. Senza ambiente development, opt-in o token valido l'API risponde 404. Usare solo una rete locale fidata e non pubblicare l'API né il token. Disattivare l'opt-in dopo la preview.

- `GET /api/v1/bilanci/senato`: ultima acquisizione; `id`, `referenceYear`, `contentSha256`, `importedAt`, `payload`.
- `GET /api/v1/bilanci/senato/storico`: array degli stessi metadati senza payload, ordinati per anno e prima importazione decrescenti.
- `GET /api/v1/bilanci/senato/:anno`: ultima acquisizione per anno, stesso envelope del primo endpoint; anno non numerico 400, anno non presente 404.

`payload` riproduce il JSON approvato, in particolare `fonti`, `capitoli`, `articoli`, `quadrature_generali`, `associazioni_sospese`, unità e limiti. Nessun dato sul personale viene inventato. Data di importazione e data della fonte sono concetti diversi: la prima non sostituisce le date documentate dalla fonte. Tutte le risposte hanno `Cache-Control: no-store`.
