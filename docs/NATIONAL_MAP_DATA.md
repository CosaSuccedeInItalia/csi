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

Il checkpoint del 29 novembre contiene 7.893 confini, oltre all'override Milano. Quattro geometrie sono state riparate: 072037, 072040, 081019 e 087009. Le sedi con indirizzo non attestano orari o coordinate. Bologna e Abano Terme hanno coordinate verificate puntualmente; Castegnero Nanto ha indirizzo senza coordinate. Il manifesto generato riporta il numero di corrispondenze ANNCSU effettive.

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
