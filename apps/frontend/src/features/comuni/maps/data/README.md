# Dati cartografici del pilota Milano

Il file `015146.json` contiene il confine statistico generalizzato ISTAT e 22 sedi tratte dalle risorse GeoJSON del Comune di Milano. Sono riportati i 9 record DS1299 come municipi e i 13 record DS549 come sedi anagrafiche. Nomi, indirizzi e coordinate provengono dalle risorse. Per il record DS549 privo di titolo, il nome usa l'indirizzo. Il nome degli altri sportelli anagrafici aggiunge «Servizi anagrafici» al titolo originale. Le coordinate sono riportate senza arrotondamento. L'elenco è una fotografia delle risorse, non una verifica degli orari o dell'apertura corrente.

- [Confini ISTAT generalizzati](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/), al 1° gennaio 2026, CC BY 4.0 secondo le [note legali ISTAT](https://www.istat.it/note-legali/). La geometria è trasformata da WGS84 UTM 32N (EPSG:32632) a longitudine e latitudine WGS84 (EPSG:4326), con anelli orientati secondo GeoJSON.
- [DS1299 municipi](https://dati.comune.milano.it/dataset/ds1299-sedi-municipi-nel-comune-di-milano), licenza CC BY 4.0 per la risorsa. La risorsa GeoJSON riporta ultima modifica 7 marzo 2023. Il dataset riporta modifica 16 febbraio 2022 e copertura 2020–2022. Nel JSON la data è quella di modifica della risorsa, non una data di validità certificata delle sedi.
- [DS549 servizi anagrafici](https://dati.comune.milano.it/dataset/ds549-sedi-dei-servizi-anagrafici), licenza CC BY 4.0 per la risorsa. La risorsa GeoJSON e il dataset riportano il 28 gennaio 2026. Il record Via Passerini 5 non ha titolo nella fonte.

Le due risorse comunali dichiarano CRS84 e coordinate longitudine, latitudine. Le 22 geometrie sono punti interni o sul confine ISTAT. Alcune sedi si riferiscono allo stesso edificio e restano distinte per categoria. Nessun recapito è riportato.

## Copertura e date

Lo shapefile nazionale contiene 7.896 codici unici al 1° gennaio 2026. Il confronto sulla copia dell'anagrafica ISTAT al 21 febbraio 2026 rileva 7.893 codici comuni a entrambe, 3 presenti solo nei confini (`018082`, `024027`, `024071`) e 1 solo nell'anagrafica (`024129`, Castegnero Nanto). Il confronto per codice evidenzia disallineamenti, da riconciliare prima di estendere la copertura. Le geometrie sono statistiche generalizzate e non sostituiscono un accertamento dei confini amministrativi. Il file pubblicato copre soltanto Milano. Le fonti delle sedi coprono il Comune di Milano.

## Riproduzione

Con Python e le dipendenze `pyshp==3.1.9`, `pyproj==3.8.0`, `shapely==2.2.0`, scaricare nella stessa cartella i tre file dagli URL elencati nello script, rinominandoli `istat.zip`, `ds549.json`, `ds1299.json`. Eseguire dalla radice del repository:

```powershell
python scripts/build-milano-map.py <cartella-input> apps/frontend/src/features/comuni/maps/data/015146.json
```

SHA-256 delle risorse verificate il 28 novembre 2026:

- `istat.zip` `b011a590656c3a3ebc297fba80726a376aa843b6f164641cf6a4a990021a81d6`
- `ds549.json` `757512b2e2f8df2223067b2ddca90bd33a33a2f4459b5027b56d768e7204e0fd`
- `ds1299.json` `c1eb1a2d2ad550acf7a5f5ad1e73d3209d3fb5637c3e0b84f7cac7159bc5aea5`

Gli URL possono essere aggiornati sul posto. Il programma stampa i checksum e valida unicità dei codici, CRS, geometria e inclusione dei punti.

## Municipi DS379

Le nove geometrie originali provengono dal [dataset DS379 del Comune di Milano](https://dati.comune.milano.it/dataset/ds379-infogeo-municipi-superficie), risorsa GeoJSON in EPSG:4326, licenza CC BY 4.0. La risorsa riporta ultima modifica il 25 giugno 2020; la data di riferimento non è dichiarata. Per riprodurre il file scaricare anche l'URL ds379.geojson indicato nello script nella cartella degli input, con questo nome. SHA-256 della risorsa verificata: 913e39d7c5970e9053c68c07c50cbcda3f154f95904f447fe2ef08b115264581. I confini dei municipi e quello ISTAT derivano da fonti e date diverse.

## Orari e contatti

Il file editoriale 015146.details.json associa i dati verificati il 29 novembre 2026 agli ID delle sedi. Ogni orario e recapito indica l'URL istituzionale e il servizio pertinente. Le email dei municipi sono riferite alle schede comunali quando confermate; quelle tratte soltanto da DS1299 sono etichettate con l'anno della risorsa. Gli orari di Protocollo e quelli per le telefonate sono identificati separatamente; la scheda italiana di Municipio 2 disponibile è aggiornata nel 2024. Le sedi anagrafiche riportano l'infoline generale, non un numero locale. La sede di via Passerini è stata riaperta come sportello di prossimità dopo la chiusura del 2023. La pagina corrente riporta l'orario su appuntamento. Riapertura documentata nel [comunicato comunale del 7 maggio 2024](https://www2.comune.milano.it/-/servizi-civici.-apre-lo-sportello-anagrafico-di-prossimita-nel-quartiere-niguarda) e nella [delibera 56 del 23 luglio 2024](https://www.comune.milano.it/documents/20118/1368143/Deliberazione%2Briequilibrio%2B2024%2Bnr%2B56%2Bdel%2B23-07-2024.pdf/755018ac-ec2e-7dca-f513-20794baf342a?download=true). Le variazioni temporanee vanno verificate sui siti comunali.

La [scheda della sede Municipio 1](https://www.comune.milano.it/web/municipio-1/sede-municipio-1) e la [convocazione del 1 dicembre 2026](https://www.comune.milano.it/web/municipio-1/w/1-dicembre-2026) indicano via Dogana 2. Il marker DS1299 conserva il proprio ID per compatibilità, ma indirizzo e posizione sono corretti al civico ufficiale via Dogana 2. Le coordinate 9.189098, 45.463342 provengono da [DS634](https://dati.comune.milano.it/dataset/ds634-numeri-civici-coordinate), file CSV del 1 novembre 2026, record IDMASTER 1236, CC BY 4.0. Il generatore applica la correzione documentata con coordinate editoriali fissate alla versione indicata. DS1299 riporta invece via Marconi 2; non è stato accertato se sia un altro accesso.
