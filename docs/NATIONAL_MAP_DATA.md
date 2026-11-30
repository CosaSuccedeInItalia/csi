# Preparazione locale della mappa nazionale

La generazione produce un file JSON compatto per comune ISTAT e un manifesto `_coverage.json`. Milano è esclusa dal bundle perché usa il file locale dedicato. Le sedi IPA rappresentano l'indirizzo dichiarato dell'ente e non attestano che sia uno sportello aperto al pubblico. Il riuso IPA per la pubblicazione resta soggetto alla decisione prevista in `docs/DATA_SOURCES.md` §8.

## Fonti e trasformazioni

- [Confini ISTAT generalizzati al 1° gennaio 2026](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/), CC BY 4.0. Si trasformano da WGS84 UTM 32N a WGS84 longitudine/latitudine, senza semplificazione. Le geometrie invalide vengono riparate con make_valid solo se il risultato è un poligono valido e l'area varia meno di 1e-10 in termini relativi; ogni riparazione è riportata nel manifesto. Gli altri casi vengono esclusi.
- [Elenco comuni ISTAT](https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/), istantanea 21 febbraio 2026. Per Castegnero Nanto si uniscono i soli poligoni 024027 e 024071. Per Montalto Pavese 018094 si unisce anche Lirio 018082, incorporato nel 2026. Entrambe le variazioni sono documentate dalla [nota ISTAT](https://www.istat.it/wp-content/uploads/2026/02/Novita-2026-2017-26febbraio2026.pdf). I confini derivati rimangono basati sulle geometrie statistiche precedenti.
- [IPA Enti AgID](https://indicepa.gov.it/ipa-dati/dataset/enti), CC BY 4.0. CSV tramite `https://indicepa.gov.it/ipa-dati/datastore/dump/d09adf99-dc10-4349-8c53-27b1e5aa97b6?format=csv`. Si seleziona categoria L6, si uniscono i codici ISTAT e catastale esatti e si riportano solo nome ente, indirizzo e sito HTTPS. Per ambiguità si usa il solo codice ente esatto `c_<Belfiore>`, altrimenti si omette la sede. Il sito e l'indirizzo sono dichiarati IPA e possono richiedere una verifica sul sito dell'ente. Responsabili e recapiti non qualificati sono esclusi.
- [ANNCSU indirizzario](https://www.anncsu.gov.it/it/consultazione-dellarchivio/open-data/index.html), CC BY 4.0. I due punti di Bologna e Abano Terme sono verificati puntualmente e vincolati a ID IPA e indirizzo. I file ZIP ufficiali opzionali sono letti in streaming: la corrispondenza richiede codice ISTAT, odonimo e civico esatti, civico senza esponente o specificità e una sola coordinata valida nel poligono. I casi ambigui restano senza marker. Non si usano centroidi.

Il 29 novembre 2026 il link nazionale è stato individuato nella pagina ufficiale con parametro `?INDIR_ITA` senza segno uguale. Il link regionale `?INDIR_VALL` ha restituito uno ZIP leggibile. Le richieste con parametro `?INDIR_VENE=` hanno restituito 406, mentre `?INDIR_ITA=` ha restituito testo di errore con HTTP 200. Verificare sempre il formato ZIP e conservare checksum e data di acquisizione.

## Esecuzione

Con Python, `openpyxl`, `pyshp`, `pyproj` e `shapely` installati, scaricare le tre fonti in percorsi locali e lanciare:

```powershell
python scripts/build-national-maps.py --istat-boundaries <confini.zip> --istat-comuni <elenco.xlsx> --ipa-enti <enti.csv> --output <directory-nuova>
```

Per ogni archivio ufficiale ANNCSU disponibile aggiungere `--anncsu-zip <indirizzario.zip>`. L'output deve essere una directory nuova. Il generatore scrive prima in una directory temporanea sorella e pubblica per rename solo dopo il completamento. Il manifesto registra checksum e anomalie. I file non vanno aggiunti a Git.

Il checkpoint del 29 novembre contiene 7.893 confini, oltre all'override Milano. Quattro geometrie sono state riparate: 072037, 072040, 081019 e 087009. Le sedi con indirizzo non attestano orari o coordinate. Bologna e Abano Terme hanno coordinate verificate puntualmente; Il bundle iniziale registra il solo indirizzo per Castegnero Nanto. Il manifesto generato riporta il numero di corrispondenze ANNCSU effettive.

## Uffici IPA e coordinate nazionali

Scaricare inoltre il CSV ufficiale delle [Unità Organizzative IPA](https://indicepa.gov.it/ipa-dati/dataset/unita-organizzative), CC BY 4.0, dal datastore `https://indicepa.gov.it/ipa-dati/datastore/dump/b0aa1f6c-f135-4c8a-b416-396fed4e1a5d?format=csv`. Dopo il primo comando, eseguire:

```powershell
python scripts/enrich-national-offices.py --base <bundle-base> --ipa-uo <uo.csv> --anncsu-zip <indirizzario.zip> --output <directory-finale-nuova>
```

Il secondo passaggio seleziona UO IPA di enti comunali riconciliati con indirizzo nello stesso comune, riferite a anagrafe, URP, municipi o sportelli al cittadino. I nomi esposti sono descrizioni generiche della categoria. I campi dei responsabili e i recapiti non qualificati sono esclusi. Una UO registrata non prova orari, accesso al pubblico o sede aperta. I duplicati con stessa categoria e indirizzo vengono esclusi. Il matching ANNCSU esige odonimo e civico ordinario esatti e univoci, coordinate presenti e punto nel poligono. Non attribuisce numeri con esponente o specificità alla versione priva di suffisso. Il manifesto distingue uffici, coordinate ed esclusioni. L'output viene pubblicato per rename al termine.

Il join di Bologna e Abano è verificato anche puntualmente con gli URL ANNCSU registrati nel file `scripts/national-map-verified-points.json`. È una piccola fixture di confronto, senza richieste automatiche all'API puntuale.

## Eccezioni comunali e contatti

Il file editoriale `scripts/national-map-official-exceptions.json` contiene le sedi di Caines, San Marcello Piteglio e Valmontone, rilevate sulle rispettive pagine ufficiali e collegate ai recapiti. La sede di Caines si trova a Rifiano ed è pubblicata senza coordinate. Il generatore rifiuta l'eccezione se la base contiene già una sede legale dello stesso comune. Le licenze delle pagine istituzionali dei tre comuni sono da verificare prima della pubblicazione; non sono equiparate a quelle dei dataset IPA.

Per le UO IPA si riportano solo numeri fissi italiani chiaramente formati dal campo dell'ufficio e caselle funzionali esplicite; numeri mobili, valori ambigui e campi dei responsabili sono esclusi. Gli orari restano assenti salvo le eccezioni verificate. Per il confronto ANNCSU si normalizzano maiuscole, spazi, virgole e punti e soltanto le abbreviazioni iniziali v.le, vle, p.zza, p.za e c.so. Il matching richiede comunque civico senza esponenti o specificità, un solo accesso e coordinate nel confine.

## Geocodifica degli indirizzi con OpenStreetMap

Dopo l'arricchimento ANNCSU, usare un estratto nazionale [OpenStreetMap in formato PBF](https://download.geofabrik.de/europe/italy/) oppure la tabella italiana dei civici [OpenStreetData](https://openstreetdata.org/#addresses), `IT-houses.tsv.gz`. Lo script richiede `shapely` e, per il PBF, `osmium`.

```powershell
python scripts/geocode-national-offices.py --base <bundle-da-anncsu> --osm <estratto.osm.pbf> --reference-date <AAAA-MM-GG> --output <directory-nuova>
```

Il passaggio integra soltanto le sedi prive di coordinate. Confronta via e civico, compresa l'eventuale lettera, e verifica che il punto ricada nel confine ISTAT. Nel PBF considera civici puntuali e perimetri di edifici con indirizzo. Per una sede comunale senza civico può usare un municipio contrassegnato come tale in OpenStreetMap sulla stessa via. Scarta indirizzi con più posizioni distanti. Le coordinate preesistenti restano quelle originali.

Per consultare anche una copia storica della tabella dei civici, aggiungere `--archive <IT-houses.tsv.gz> --archive-date <AAAA-MM-GG>`. Si usa la tabella storica solo dove l'estratto recente non ha candidati. Le due date e le due provenienze compaiono nelle fonti della scheda quando usate.

Per una sede principale ancora priva di coordinate, lo script cerca anche il municipio mappato in OpenStreetMap. Richiede l'identità del comune nel nome dell'elemento o nella località di un municipio dal nome generico, un punto dentro il confine ISTAT e compatibilità con via e civico se presenti. Se ci sono più candidati distanti, il punto viene omesso. La scheda collega direttamente l'elemento cartografico utilizzato.

Il manifesto registra il checksum dell'estratto, le sedi geocodificate e i comuni che hanno ottenuto il primo punto. La scheda comunale attribuisce queste coordinate a [OpenStreetMap, ODbL 1.0](https://www.openstreetmap.org/copyright). Per l'anteprima locale, montare la nuova directory in sola lettura nel servizio frontend sul percorso indicato da `CSI_MUNICIPAL_MAP_DIR`.

## Indirizzi civici e registri dei municipi

Lo stesso indirizzo può comparire con abbreviazioni diverse nelle due fonti. Il passaggio aggiuntivo usa i civici ANNCSU, compresi gli esponenti espliciti, e considera le denominazioni alternative pubblicate nell'archivio. Se trova più punti o un civico incompatibile, non assegna coordinate.

```powershell
python scripts/enrich-municipal-addresses.py --base <bundle-osm> --anncsu-zip <indirizzario.zip> --reference-date <AAAA-MM-GG> --output <bundle-civici>
python scripts/enrich-municipal-addresses.py --base <bundle-civici> --wikidata-csv <municipi-wikidata.csv> --reference-date <data-estrazione> --output <bundle-municipi>
```

Il secondo passaggio usa i dati strutturati [Wikidata](<https://www.wikidata.org/wiki/Wikidata:WikiProject_Cultural_heritage/Reports/WLM_on_WD_(Italy)>). Quando è disponibile l'indirizzo della scheda, verifica via e civico. Se l'indirizzo manca, serve un unico edificio denominato esplicitamente municipio o palazzo comunale nel comune. La mappa collega la voce da cui proviene la coordinata. Il manifesto registra separatamente le aggiunte confermate dal civico, dalla via o dall'identità dell'edificio.

Esportare queste colonne in CSV dal [servizio di interrogazione Wikidata](https://query.wikidata.org/).

```sparql
SELECT ?item ?istat ?lat ?lon ?label ?address WHERE {
  ?item wdt:P31 wd:Q25550691; wdt:P17 wd:Q38; wdt:P131 ?municipality;
        p:P625/psv:P625 ?coordinate.
  ?municipality wdt:P635 ?istat.
  ?coordinate wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon.
  OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label) = 'it') }
  OPTIONAL { ?item wdt:P6375 ?address }
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }
}
```

Per il controllo successivo dei comuni con codici ISTAT variati, aggiungere `--refine-registry` e fornire il CSV con la colonna `belfiore`. Il codice catastale Wikidata è `P806`. Il punto deve comunque cadere nel territorio comunale e rispettare le verifiche sull'indirizzo.

Per aggiungere riscontri di [Overture Maps](https://docs.overturemaps.org/guides/addresses/), filtrare la release per l'Italia e per via, civico e comune dei punti mancanti. Passare il CSV con `--overture-csv` e la data della release. Il CSV usa le colonne `code` (ISTAT), `street` e `civic` (valori normalizzati da `municipal_address.py`), `lon`, `lat`, `dataset` e `license`. Il passaggio usa le voci con licenza riconosciuta e un solo punto all'interno del confine.

## Posizioni indicative dagli indirizzi rimasti

```powershell
python scripts/geocode-municipal-streets.py --base <bundle-precedente> --osm <estratto.osm.pbf> --reference-date <AAAA-MM-GG> --output <bundle-mappa>
```

Lo script lavora sulle sedi principali dei comuni che ancora non hanno segnaposti. Cerca via, civico e località nelle geometrie OpenStreetMap dentro il confine ISTAT. Se il civico manca, usa una stima tra civici vicini con la stessa parità o un punto indicativo sulla via o nella località associata all'indirizzo. L'elenco e la vignetta espongono la precisione del punto. Il manifesto elenca gli ISTAT ancora privi di un riscontro cartografico.

Per confrontare anche i civici vicini pubblicati da ANNCSU, passare `--anncsu-zip <indirizzario.zip>` al posto di `--osm`. Una sede vicina a un punto già censito sulla stessa via può essere mostrata con la dicitura “Posizione indicativa sulla via”. Quando OpenStreetMap identifica un unico municipio senza dati in conflitto, la vignetta presenta il punto come “Posizione indicativa del municipio”.

Le coordinate pubblicate direttamente sulla pagina istituzionale del municipio si possono aggiungere con `--official-points scripts/national-map-official-locations.json`. Ogni voce è vincolata al codice ISTAT, all'identificativo della sede e all'indirizzo già importato. Le fonti puntuali mostrano la pagina istituzionale e la verifica del riuso resta necessaria prima della pubblicazione.

Per le consultazioni puntuali dell'[ANNCSU](https://www.anncsu.gov.it/it/progetto/adesione-anncsu/index.html) e per i risultati salvati di [Photon](https://github.com/komoot/photon#demo-server), importare i riscontri verificati con `--geocoded-points <riscontri.json>`. Ogni voce conserva indirizzo, identificativo della sede, coordinate, eventuale precisione, URL della fonte e provider (`anncsu` o `photon`). L'anteprima legge il bundle locale. Per una sede che il Comune documenta fuori confine, la voce deve coincidere con l'indirizzo e la fonte istituzionale nel file delle eccezioni.

Per i 45 riscontri verificati singolarmente, passare `--geocoded-points scripts/national-map-reviewed-locations.json` e usare come base il bundle con le coordinate ANNCSU e Photon già importate. Il manifesto registra i risultati in `manualMunicipalPointReview`. Le voci conservano il collegamento alla fonte delle coordinate e, quando disponibile, quello alla scheda istituzionale della sede. I punti indicativi conservano il livello di precisione mostrato in mappa.

Per aggiungere i segnaposti delle sedi con civico, applicare `scripts/national-map-civic-office-points.json` al bundle risultante:

```shell
python scripts/apply-civic-office-points.py --base <bundle-attuale> \
  --points scripts/national-map-civic-office-points.json --output <nuovo-bundle>
```

Ogni posizione è associata al codice ISTAT, all'identificativo dell'ufficio e all'indirizzo importato. Il manifesto registra il risultato in `civicOfficePoints`.

Per applicare i riscontri sui siti dei Comuni, eseguire lo stesso script con `--official-review` e `--points scripts/national-map-declared-office-addresses.json`. Il file collega la scheda ufficiale a ciascun ufficio e registra gli indirizzi aggiornati, le coordinate disponibili e le eventuali note pubblicate nella scheda. I risultati sono in `municipalOfficeAddressReview`.

## Licenze delle coordinate delle sedi

Sul bundle dei riscontri comunali, applicare la revisione delle fonti prima di caricare la mappa.

```powershell
python scripts/apply-office-source-audit.py --base <bundle-riscontri-comunali> --review scripts/national-map-office-source-audit.json --output <bundle-verificato>
```

La revisione del 29 novembre 2026 copre tutte le 56 fonti precedentemente segnate come da verificare, associate a 57 segnaposti. La fixture collega ciascun esito alla pagina della fonte e alle relative condizioni di riuso. Dove il riuso del punto originale non è documentato, il segnaposto usa il civico ANNCSU, una geometria OpenStreetMap o i dati strutturati di Wikidata. La scheda indica se il punto rappresenta l'edificio o una posizione indicativa sulla via. I riscontri istituzionali per gli indirizzi aggiornati sono collegati direttamente dalla scheda.

Il manifesto registra gli esiti in `officeLocationSourceAudit`. In fase di distribuzione si conservano le attribuzioni e le condizioni delle singole fonti, compresa l'[ODbL per i dati OpenStreetMap](https://www.openstreetmap.org/copyright).

## Recapiti e orari delle sedi

Usare i CSV dei dataset [Enti](https://indicepa.gov.it/ipa-dati/dataset/enti) e [Unità Organizzative](https://indicepa.gov.it/ipa-dati/dataset/unita-organizzative) dell'Indice IPA, insieme alla verifica puntuale delle pagine comunali.

```powershell
python scripts/enrich-office-details.py --base <bundle-verificato> --ipa-enti <enti.csv> --ipa-uo <uo.csv> --review scripts/national-map-reviewed-office-details.json --output <nuovo-bundle>
```

Il caricamento associa i recapiti delle unità attraverso il loro codice IPA e controlla il comune ISTAT. Mostra il sito generale e i recapiti dell'ente con etichette distinte dai contatti degli uffici. Gli orari e le istruzioni per gli appuntamenti riportano la fonte per la sede e il servizio. Il manifesto `officeDetails` misura la copertura.

### Ricerca degli orari mancanti

Usare un ambiente Python con `aiohttp`, `certifi` e `lxml`, i CSV IPA e il bundle con recapiti e orari già verificati.

```powershell
python scripts/survey-municipal-office-hours.py --base <bundle-con-recapiti> --ipa-enti <enti.csv> --ipa-uo <uo.csv> --output <ricognizione.jsonl>
python scripts/apply-municipal-office-hours.py --base <bundle-con-recapiti> --survey <ricognizione.jsonl> --review scripts/national-map-reviewed-office-hours.json --date <AAAA-MM-GG> --output <nuovo-bundle>
```

La ricognizione usa gli indirizzi dei siti istituzionali registrati nell'IPA e i collegamenti ufficiali delle sedi. Rispetta il file `robots.txt` e visita un numero finito di pagine per comune. Per riprenderla, riutilizzare il file di uscita. Per ritentare l'accesso ai portali che non hanno risposto, usare un nuovo file con `--retry-from <ricognizione.jsonl>` e aggiungerlo al comando di importazione con un altro `--survey`.

Per cercare altre pagine nei portali già raggiunti, usare come base l'ultimo bundle e indicare i file della ricognizione precedente con `--expand-from <ricognizione.jsonl>`. Questa ricerca segue anche i collegamenti alle schede degli uffici e le sitemap pubblicate dagli enti. Usare un file di uscita distinto e passarlo all'importazione con gli altri `--survey`.

La pubblicazione locale conserva gli orari già presenti e importa gli orari ordinari associabili all'ufficio e al suo indirizzo. I riscontri manuali indicano il servizio, la fonte ufficiale e, dove prevista, la prenotazione. Il nuovo bundle riporta gli esiti della ricerca in `_office-hours-audit.jsonl` e i conteggi in `officeHoursSurvey` nel manifesto `_coverage.json`. Le voci senza riscontro richiedono ulteriori verifiche, per esempio su documenti o sistemi di prenotazione del Comune.
