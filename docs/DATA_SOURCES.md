# CosaSuccedeInItalia.it — Censimento preliminare delle fonti dati

## Standard di confronto dei bilanci istituzionali

Camera, Senato e Quirinale usano lo stesso schema per panoramica, scheda annuale e dettaglio per capitolo. Gli importi sono in centesimi e conservano la provenienza del documento e della pagina quando disponibile.

- **Preventivo iniziale di cassa** e **consuntivo di cassa** mostrano separatamente incassi, pagamenti e relativo saldo. Il saldo è `incassi − pagamenti` dell’esercizio. Si escludono fondo iniziale, partite di giro, anticipazioni/restituzioni per conto terzi e quote accantonate o riportate che non sono pagamenti.
- **Differenza dal preventivo** è `pagamenti effettivi − pagamenti previsti in cassa nello stesso anno`. Le variazioni anno su anno confrontano la stessa misura con l’anno precedente. Una previsione definitiva, un totale di competenza o il lordo di rendiconto restano disponibili nei prospetti di origine.
- Il perimetro corrisponde ai titoli I–III della Camera e ai titoli I–II di Senato e Quirinale. Nel Senato si escludono le poste di risparmio separate dal preventivo e si usa il pagato quando le somme effettivamente erogate sono distinte dagli accantonamenti.
- Una misura assente resta `null`. Il grafico usa i pagamenti documentati o la previsione iniziale dello stesso anno con etichetta esplicita. Un totale verificato può essere rappresentato per titolo anche quando il dettaglio di cassa per capitolo manca. Eventuali quote non attribuite restano visibili.

Per il Quirinale, le serie di cassa derivano dai quadri I–II dei preventivi annuali. La nota illustrativa e le poste di avanzo documentano il pareggio formale del preventivo generale. I prospetti pubblicati finora acquisiti non forniscono incassi e pagamenti interni a consuntivo. [Archivio ufficiale](https://www.quirinale.it/it/pagine/archivio-bilanci-10)

Per il 2018, 2019 e 2021–2023 il preventivo annuale fornisce anche la cassa e i residui previsti per ogni capitolo. Le somme dei capitoli quadrano al centesimo con i quadri ufficiali dei titoli I–IV, per entrate e spese. Ogni capitolo rimanda alla pagina del prospetto da cui provengono i valori.

- **Autore**: CSI - Data (Data Engineer / Researcher)
- **Data verifiche**: 2026-11-28 (Europe/Rome)
- **Stato**: censimento preliminare per l'issue #5, già pubblicato in `docs/DATA_SOURCES.md`. **Deroga documentata alle direttive §28** (CSI - Data, 28/11/2026): §28 prevede questo file con sole fonti verificate; il censimento include anche fonti `[ipotesi]` e `[non verificata]`, marcate come tali. Nessuna fonte `[ipotesi]` o `[non verificata]` è abilitabile all'integrazione finché non è verificata.
- **Ambito**: solo ricerca e documentazione. Nessun connettore, nessun import. I file scaricati durante la verifica servivano a ispezionare intestazioni/dimensioni e non sono stati conservati nel repo.
- **Regola di esclusione**: nessun aggregatore o progetto analogo non istituzionale è stato catalogato né usato come fonte (direttive §2). Le pagine di terzi comparse nei risultati di ricerca sono state scartate; ogni affermazione poggia su pagine/API dell'ente titolare.

## 0. Legenda e metodo

| Marcatore                  | Significato                                                                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[verificato]**           | Controllato in questa sessione su pagina/API/file dell'ente titolare                                                                                                        |
| **[verificato-indiretto]** | Contenuto di una pagina ufficiale dell'ente letto tramite WebSearch/WebFetch, perché `curl` dal box non è riuscito (blocco WAF, manutenzione o pagina SPA). Da riconfermare |
| **[ipotesi]**              | Plausibile ma NON verificato; non usare per decidere senza ulteriore controllo                                                                                              |
| **[non disponibile]**      | Cercato e non trovato / non esiste / non accessibile                                                                                                                        |

Metodi: `curl` dal box (stato HTTP, header, intestazioni file, chiamate API di sola lettura con basso volume), WebSearch/WebFetch. Rate limit rispettati: verso ISTAT SDMX sono state eseguite in tutto 4 richieste GET distanziate (di cui 2 sul catalogo dataflow, tra cui una da 14 MB), senza blocchi osservati; nessun ciclo massivo verso nessuna fonte (le uniche scansioni sono state 14 `package_show` distanziati di 1 s su OpenBDAP e 35 pagine di metadati del catalogo Socrata Lombardia per contare le licenze). Nessun login, nessuna registrazione, nessun account creato.

**Stato integrazione**: di base `non iniziata`. Eccezioni del PO (#11), scritte sulla scheda: `non integrare` (OpenCivitas, OMI, Interno, AGENAS) e `rinviata` (ANAC, Camera). Ogni dataset resta `enabled=false` finché `license.reuse_status` non è `approved`.

**Campi di scheda (sez. 16, criterio #1 di #5)**: ogni scheda di fonte riporta **Ente responsabile** (il nome già letto sulla fonte, nel titolo della scheda o nella tabella §1; se nemmeno quello è certo, **[ipotesi]**), **Trasformazioni** (nessuna: nessun connettore avviato, da definire in #6) e **Ultima acquisizione** (mai acquisita: nessun import eseguito).

**Nota sulle licenze**: "licenza verificata" = testo/campo licenza letto sulla pagina o nei metadati ufficiali, con link. Non è un parere legale. La licenza del progetto è già decisa (#9, §8): codice AGPL-3.0, documentazione e dati elaborati CC BY 4.0. ShareAlike (ANAC, Camera) è rinviata (#11). I punti ancora ambigui restano marcati e non abilitano l'integrazione.

**Attribuzione richiesta**: si riporta la formula solo se letta sulla fonte. Dove non c'è, non se ne inventa una: in integrazione si registra la versione di licenza letta e si attribuisce all'ente responsabile.

## 1. Tabella riassuntiva

| #   | Fonte                                          | Ente                     | Accesso                                     | Formato                                    | Licenza (esito)                                                                            | Frequenza                              | Priorità                                            |
| --- | ---------------------------------------------- | ------------------------ | ------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------- | --------------------------------------------------- |
| 1   | ISTAT (comuni/codici, SDMX, confini)           | ISTAT                    | file permalink + API SDMX + zip shapefile   | XLSX, SDMX (XML/JSON/CSV), SHP             | CC BY (4.0; ambiguità 3.0) **[verificato]**                                                | annuale/occasionale; SDMX per dataflow | **P0** (pilota, riuso approvato #11)                |
| 2   | ANPR – Archivio storico comuni                 | Min. Interno             | file CSV statico                            | CSV                                        | CC BY 4.0 **[verificato]**                                                                 | aggiornato (file al 04/06/2026)        | **P0** (dopo il pilota; solo archivio pubblico #11) |
| 3   | dati.gov.it                                    | AgID                     | CKAN API + SPARQL                           | JSON, RDF                                  | CC BY 4.0 (sito) **[verificato]**; per-dataset dal publisher                               | continuo                               | P2 (discovery)                                      |
| 4   | OpenBDAP (RGS)                                 | MEF – RGS                | CKAN-subset API + CSV dump                  | CSV, XML, PDF                              | CC BY (campione 12/12) **[verificato]**                                                    | variabile/"sconosciuta"                | **P1** (solo SIOPE approvato #11)                   |
| 5   | SIOPE                                          | Banca d'Italia / MEF-RGS | download web per anno + dataset in OpenBDAP | CSV                                        | CC BY solo per dataset in OpenBDAP **[verificato]**; sito siope.it senza licenza esplicita | mensile/giornaliero                    | P1 (via OpenBDAP, riuso approvato #11)              |
| 6   | OpenCoesione                                   | PCM – Dip. Coesione      | zip CSV + API REST                          | CSV (zip), JSON                            | CC BY 4.0 **[verificato]**                                                                 | bimestrale (~3 mesi di ritardo)        | **P1**                                              |
| 7   | OpenCUP                                        | MEF-RGS / Sogei          | zip + API (registrazione)                   | zip (formato interno non verificato), JSON | CC BY 4.0 **[verificato]**                                                                 | ~settimanale/mensile (agg. 15/11/2026) | P2 (solo zip pubblico #11; 3,4 GB)                  |
| 8   | ANAC dati aperti                               | ANAC                     | CKAN, zip                                   | CSV, JSON, TTL (zip)                       | **CC BY-SA 4.0** sulle risorse CIG **[verificato-indiretto]**                              | mensile (delta)                        | rinviata (#11, ShareAlike)                          |
| 9   | OpenCivitas                                    | Sogei per MEF            | download CSV/RDF                            | CSV, RDF                                   | **AMBIGUA** (note legali: solo uso personale)                                              | annuale                                | non integrare (#11)                                 |
| 10  | MEF – Dip. Finanze (IRPEF comunale)            | MEF                      | zip CSV statici                             | CSV, RDF                                   | CC BY 3.0 IT **[verificato]**                                                              | annuale                                | P1 (riuso approvato #11)                            |
| 11  | Agenzia Entrate – OMI                          | AdE                      | area riservata (SPID/CIE)                   | CSV                                        | CC BY 4.0 **[verificato-indiretto]**                                                       | semestrale                             | non integrare (#11)                                 |
| 12  | Agenzia Entrate – Cartografia catastale        | AdE                      | download massivo + WFS                      | GML (zip)                                  | CC BY 4.0 **[verificato]**                                                                 | semestrale                             | P3 (pesante)                                        |
| 13  | INPS open data                                 | INPS                     | CKAN API                                    | CSV/JSON/XML/XLS/OWL                       | CC BY (2.393) + IODL 2.0 (104) **[verificato]**                                            | variabile                              | P2                                                  |
| 14  | INAIL open data                                | INAIL                    | zip per regione                             | CSV/XML/RDF (zip)                          | CC BY 4.0 **[verificato]**                                                                 | mensile/semestrale                     | P2                                                  |
| 15  | AGENAS (PNE, trasparenza servizi sanitari)     | AGENAS                   | solo portali web                            | HTML/PDF                                   | **[non verificata]**                                                                       | annuale (PNE)                          | non integrare (#11)                                 |
| 16  | Ministero della Salute                         | Min. Salute              | download file per dataset                   | CSV, XML, JSON                             | IODL 2.0 **[verificato]**                                                                  | giornaliera (farmacie) ecc.            | P2                                                  |
| 17  | MIM – Istruzione                               | MIM                      | download file + SPARQL                      | CSV, JSON, RDF, XML                        | IODL 2.0 **[verificato]**                                                                  | annuale (a.s.)                         | P2                                                  |
| 18  | MUR – Ufficio Statistica                       | MUR                      | CKAN API                                    | CSV, XLSX                                  | IODL 2.0 **[verificato]**                                                                  | annuale                                | P2                                                  |
| 19  | Min. Giustizia (Dg-Stat)                       | Min. Giustizia           | download CSV                                | CSV                                        | "Commons (ODBC_By)" — etichetta ambigua **[verificato]**                                   | mensile/annuale                        | bassa priorità (#11)                                |
| 20  | Min. Interno (Eligendo, amministratori locali) | Min. Interno – DAIT      | download file                               | CSV                                        | **[non verificata]**                                                                       | per tornata / periodico                | non integrare (#11)                                 |
| 21  | Min. Cultura (LOD)                             | MiC                      | SPARQL + download                           | RDF, JSON, TTL                             | CC BY 4.0 (CC0 anagrafe biblioteche) **[verificato]**                                      | variabile                              | P3                                                  |
| 22  | MIT                                            | MIT                      | CKAN (71 dataset)                           | CSV, JSON, XLSX, SHP                       | CC BY 4.0 **[verificato-indiretto]**; portale in manutenzione                              | variabile                              | P3                                                  |
| 23  | Camera dei Deputati                            | Camera                   | SPARQL + dump                               | RDF                                        | **CC BY-SA 4.0** **[verificato]**                                                          | giornaliera                            | rinviata (#11, ShareAlike)                          |
| 24  | Senato della Repubblica                        | Senato                   | SPARQL + dump                               | RDF                                        | CC BY 3.0 **[verificato]**                                                                 | variabile                              | P2 (riuso approvato #11)                            |
| 25  | ISPRA (Linked ISPRA)                           | ISPRA                    | SPARQL + download                           | RDF, CSV [ipotesi]                         | CC BY 4.0 **[verificato]**                                                                 | variabile                              | P2                                                  |
| 26  | ARPA regionali (Lombardia verificata)          | ARPA                     | per regione (Socrata/altro)                 | JSON/CSV                                   | CC0 (ARPA Lombardia) **[verificato]**; altre ARPA [ipotesi]                                | oraria/giornaliera                     | P3                                                  |
| 27  | Protezione Civile (DPC)                        | DPC                      | repository GitHub ufficiale                 | SHP, XML, CSV, JSON                        | CC BY 4.0 **[verificato]**                                                                 | giornaliera                            | P2                                                  |
| 28  | AGCOM                                          | AGCOM                    | download file + BBMap                       | XLSX, JSON-LD                              | CC BY 4.0 (BBMap) **[verificato]**; Osservatorio non verificata                            | trimestrale                            | P3                                                  |
| 29  | Normattiva                                     | IPZS per PCM             | API REST (anonima)                          | AKN, JSON, XML, ZIP                        | CC BY 4.0 **[verificato-indiretto]**                                                       | giornaliera                            | P2                                                  |
| 30  | IPA – Indice PA                                | AgID                     | CKAN API                                    | CSV/JSON/XLSX                              | CC BY 4.0 **[verificato]**                                                                 | giornaliera                            | **P1** (anagrafica enti)                            |
| 31  | Portali open data regionali                    | Regioni                  | CKAN / Socrata                              | vari                                       | per-dataset: CC BY/CC0/IODL/qualche NC **[verificato]**                                    | variabile                              | P2 (selezione)                                      |
| 32  | Portali open data comunali                     | Comuni                   | CKAN                                        | vari                                       | per-dataset: prevalente CC BY **[verificato]**                                             | variabile                              | P3                                                  |

**Conteggio**: 32 fonti censite (la fonte 1 ISTAT include 4 sotto-risorse). **Licenza verificata direttamente: 24**; verificata in modo indiretto: 4 (ANAC, OMI, Normattiva, MIT); ambigua/parziale: 2 (OpenCivitas, SIOPE); non verificata: 2 (AGENAS, Interno). Per ANAC il copyright del sito (CC BY 4.0) è stato riletto ed è verificato; resta indiretta la CC BY-SA 4.0 delle risorse CIG, che è la licenza del dataset, quindi la fonte resta nel gruppo indiretto.

## 2. Entità territoriali e fonti anagrafiche comunali

Argomento centrale per le direttive §13 (identificativi istituzionali, niente join per nome) e per il modello territoriale.

### 2.1 ISTAT — Elenco dei comuni italiani (codici ISTAT e catastali)

- **Pagina ufficiale**: https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/ **[verificato]**
- **Permalink file**: https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.xlsx **[verificato]** — HTTP 200, 1.229.843 byte, `Last-Modified: 2026-02-26`, pagina: "aggiornato al 21 febbraio 2026". La pagina dichiara che l'indirizzo "resterà immutato ad ogni aggiornamento" **[verificato]**.
- **Contenuto** **[verificato]**: foglio dati `CODICI al 21_02_2026` con **7.894 righe** (7.894 codici comune alfanumerici univoci e 7.894 codici catastali univoci), 27 colonne: codice regione, codice UTS sovracomunale, codice provincia (storico), progressivo comune, codice comune alfanumerico (6 car.), denominazione IT/altra lingua, ripartizione, regione, UTS, flag capoluogo, sigla automobilistica, codice comune numerico (+ 3 varianti storiche 1995-2025), **codice catastale**, NUTS1/2/3 2021 e 2024; fogli `NOTE` e `Legenda`.
- **Insidie per il connettore** **[verificato]**: (a) il nome del foglio contiene la data (non hardcodare); (b) intestazioni con a-capo e note `(1)`, `(2)`; (c) formato XLSX, non CSV; (d) il file è un'istantanea alla data, **senza validità temporale** per comune.
- **CSV omonimo** **[verificato]** (28/11/2026): `Elenco-comuni-italiani.csv` nella stessa cartella risponde HTTP 200 ma non è lo stesso dataset. `Last-Modified: 2024-01-26`, Windows-1252, separatore `;`, 26 colonne, circa 7.896 righe. L'XLSX è `Last-Modified: 2026-02-26`, 7.894 comuni, 27 colonne. L'import (#15) legge l'XLSX con `read-excel-file` 9.3.20 (nessuna advisory npm in quel momento; non si usa il pacchetto `xlsx`).
- **Licenza**: note legali ISTAT https://www.istat.it/note-legali/ — "Creative Commons Attribuzione 4.0" (testo https://creativecommons.org/licenses/by/4.0/deed.it) **[verificato]**; il link nello stesso blocco punta a by/3.0/it e il portale OpenCoesione cita ISTAT come CC BY 3.0 → **ambiguità 3.0 vs 4.0** (entrambe richiedono solo attribuzione) **[verificato]**.
- Altri file: elenchi storici al 1/1/2015 e 30/1/2015 (xls) **[verificato]**; archivio zip dei codici Sardegna (csv/xls) **[verificato]** (link in pagina).

- **Ente responsabile**: Istituto nazionale di statistica.
- **Trasformazioni pubblicate dal pilota #15**: l'XLSX è letto per intestazione. I codici territoriali conservano gli zeri iniziali e la provincia è identificata con il codice dell'unità sovracomunale statistica. Sono conservate la denominazione ufficiale e l'eventuale altra lingua. Per la ricerca viene calcolato un campo in minuscolo senza accenti. Il codice NUTS3 dell'unità sovracomunale resta vuoto quando il file ne associa più di uno. I codici comunali ISTAT e catastali duplicati bloccano l'acquisizione.
- **Ultima acquisizione**: il backend registra l'istante, la data di riferimento del foglio, il totale e lo SHA-256 dell'XLSX. L'API espone l'attribuzione ISTAT, la licenza CC BY 4.0 e le date dello snapshot pubblicato.
- **raw_reproducible**: `false`. Il permalink resta lo stesso e il file viene sovrascritto a ogni aggiornamento: l'acquisizione precedente non è garantita riscaricabile.

### 2.2 ISTAT — Variazioni amministrative e territoriali dei comuni

- **File**: `Variazioni-amministrative-e-territoriali-dei-comuni-Anni-1991-2025.xlsx` (https://www.istat.it/wp-content/uploads/2024/09/Variazioni-amministrative-e-territoriali-dei-comuni-Anni-1991-2025.xlsx) **[verificato]** — HTTP 200, 51 KB, `Last-Modified: 2025-01-09`.
- **ATTENZIONE** **[verificato]**: contiene solo **tavole aggregate** (Tavole 1–5: variazioni per tipologia, regione, ripartizione, per decennio) — **NON** un elenco di variazioni per singolo comune. Non è utilizzabile per costruire la storia dei comuni.
- Pagina cita anche "Bilancio annuale demografia comunale 1991-2025" (xlsx, link in pagina) **[verificato]** (contenuto non ispezionato).
- **Per-comune**: ISTAT rimanda a **SITUAS** (https://situas.istat.it/, report "Variazioni unità territoriali") **[verificato]** che è un'applicazione web (SPA); **API/export automatizzabile non verificato** → **[ipotesi]** che esista un export per report; da indagare prima di contare su SITUAS. Fonte alternativa verificata: 2.3.

- **Ente responsabile**: Istituto nazionale di statistica.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.

### 2.3 ANPR — Archivio storico dei comuni (Ministero dell'Interno)

- **Pagina**: https://www.anagrafenazionale.interno.it/area-tecnica/archivio-storico-dei-comuni/ **[verificato]** (https://www.anpr.interno.it/ reindirizza qui).
- **File**: https://www.anagrafenazionale.interno.it/wp-content/uploads/ANPR_archivio_comuni.csv **[verificato]** — HTTP 200, `text/csv`, UTF-8, `Last-Modified: 2026-06-05`, pagina: "aggiornato al 4 giugno 2026".
- **Struttura** **[verificato]**: 19.364 righe, colonne `ID, DATAISTITUZIONE, DATACESSAZIONE, CODISTAT, CODCATASTALE, DENOMINAZIONE_IT, DENOMTRASLITTERATA, ALTRADENOMINAZIONE, …, ID_PROVINCIA, IDPROVINCIAISTAT, IDREGIONE, IDPREFETTURA, STATO, SIGLAPROVINCIA, FONTE, DATAULTIMOAGG, COD_DENOM`. `STATO` = `A` (attivo, 7.894) / `C` (cessato, 11.470). Validità temporale per record (`DATAISTITUZIONE` min 1861-03-17; attivi con `DATACESSAZIONE=9999-12-31`). Pagina: variazioni di denominazione, codice catastale, provincia, codice ISTAT con date di inizio/fine validità; "concordato con Istat".
- **Riconciliazione con elenco ISTAT** **[verificato]**: i 7.894 comuni attivi coincidono per **codice catastale al 100%**; per **codice ISTAT** coincidono 7.517, **differiscono 377 comuni, tutti in Sardegna** (es. catastale A069: ISTAT `113001`, ANPR `090001`) per la riforma delle province sarde. → per i comuni **attivi** la chiave di raccordo robusta è il **codice catastale (Belfiore)**, con tabella di raccordo per i codici ISTAT.
- **Storia — il codice non è l'identità** **[verificato]** (analisi del file): su 19.364 record ci sono 9.865 codici catastali e 13.674 codici ISTAT distinti; **3.413 codici catastali hanno più di un codice ISTAT nel tempo** (cambi di provincia/riordino), **366 codici ISTAT hanno più di un catastale**, 785 catastali hanno più denominazioni (es. `F378`: Repno → Rupin Grande → Monrupino → Monrupino-Repentabor, con codici ISTAT `801124` e `032002`), e **22 sovrapposizioni temporali** tra record con lo stesso catastale. Il file non indica predecessori/successori (fusioni, scorpori) **[non disponibile]**. → Serve un'**identità interna stabile** del comune e record di versione con validità (issue #6).
- **Licenza**: note legali https://www.anagrafenazionale.interno.it/note-legali/ — CC-BY 4.0 (open by default, art. 52 CAD) per dati e contenuti del sito, salvo diversa indicazione e salvo contenuti di terzi **[verificato]** (rilettura 28/11/2026). La stessa pagina porta, come esempio, «attribuzione Ministero dell'Interno» più l'indirizzo di provenienza; i dati della sezione «Numeri» sono in CC0 1.0 **[verificato]**. L'archivio storico resta «concordato con Istat» (pagina dell'archivio).
- **Attribuzione richiesta**: «Ministero dell'Interno», con indirizzo di provenienza **[verificato]**.
- **Limiti**: nessun changelog/versione ufficiale; `Last-Modified` come unico indicatore; codifica delle denominazioni in maiuscolo senza accenti ("ABANO") **[verificato]**.
- **Accesso ai dati anagrafici ANPR veri e propri**: richiede adesione a PDND (solo PA) **[verificato]** → **[non disponibile]** per il progetto; non pianificato.

- **Ente responsabile**: Ministero dell'Interno.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Decisione PO (#11)**: fonte successiva al pilota ISTAT; solo l'archivio storico pubblico. Nessuna adesione PDND e nessuna registrazione.
- **raw_reproducible**: `false`. Nessun changelog ufficiale: il CSV è sostituito sul posto e l'acquisizione precedente non è garantita riscaricabile.

### 2.4 ISTAT — Confini amministrativi

- Pagina: https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/ **[verificato]** (aggiornata 2 marzo 2026).
- File zip shapefile per anno: generalizzati `…/generalizzati/2026/Limiti01012026_g.zip` (HTTP 200, 10,4 MB) **[verificato]**; non generalizzati `…/non_generalizzati/2026/Limiti01012026.zip`; serie 1991, 2001, 2011 e 2002–2026 (WGS84 UTM32N) **[verificato]**. Licenza: come ISTAT (CC BY) **[verificato]**.
- Uso previsto: mappe (MapLibre/PostGIS) in fase successiva; non per la pipeline pilota.

- **Ente responsabile**: Istituto nazionale di statistica.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.

### 2.5 IPA — Indice dei domicili digitali delle PA (codici ente)

- https://indicepa.gov.it/ipa-dati/ **[verificato]**; CKAN: https://indicepa.gov.it/ipa-dati/api/3/action/package_list e `package_search` **[verificato]** — 27 dataset, licenza `CC-BY-4.0`, formati XLSX/JSON/TXT; aggiornamento giornaliero (pagina: dati aggiornati 28/11/2026) **[verificato]**.
- Valore: **codice IPA** degli enti (direttive §13) e anagrafica enti; la presenza del codice ISTAT del comune nei tracciati è **[ipotesi]** (non ispezionati i tracciati).
- **Ente responsabile**: AgID.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.

### 2.6 Altre fonti anagrafiche territoriali

- **Anagrafe Enti OpenBDAP** (RGS): "Anagrafe Enti – Ente / Unità Organizzativa / Classificazione D.lgs. 118/2011" (tra i più scaricati) **[verificato]** — vedi §3.5; utile per codice fiscale/IPA ↔ comune.
- **Interno (DAIT)**: usa propri codici (`codice_regione`, `codice_provincia`, `codice_comune` a 4 cifre, es. "0010") — **non** coincidono con i codici ISTAT **[verificato]** → serve raccordo.
- **Catasto (AdE)**: codice catastale come chiave, vedi §3.11.

### 2.7 Sintesi tecnica per il modello territoriale

1. **Identità interna stabile** (surrogata) del comune + versioni con validità; codice catastale e codice ISTAT sono _attributi con validità_ (non identità: vedi §2.3, F378 e Sardegna). Per i comuni attivi il raccordo avviene per catastale.
2. Storia: base su ANPR archivio (validità per record) + istantanea ISTAT corrente per attributi statistici (ripartizione, NUTS, UTS, flag capoluogo).
3. SITUAS come fonte di riscontro per le variazioni, solo se emerge un export ufficiale.
4. Per i dati con località (OpenCoesione, OMI, SIOPE, MEF-DF) il join avviene per codice (ISTAT o catastale), mai per nome (§13).

## 3. Schede fonte

> Convenzione: "Stato integrazione" = `non iniziata`, salvo le eccezioni del PO segnate sulla scheda (#11). Ogni scheda ha **Ente responsabile**, **Trasformazioni** = nessuna (da definire in #6) e **Ultima acquisizione** = mai acquisita. "Copertura temporale" indica quanto osservato; dove non osservato è marcato. I dataset restano `enabled=false` finché `license.reuse_status` non è `approved`.

### 3.1 ISTAT

- **Nome**: ISTAT — classificazioni territoriali, IstatData (SDMX), confini.
- **Ente responsabile**: Istituto nazionale di statistica.
- **URL**: https://www.istat.it/ ; https://esploradati.istat.it/ **[verificato]**.
- **Dataset chiave**: elenco comuni (2.1), variazioni (2.2), confini (2.4); **IstatData**: 5.032 dataflow nel catalogo SDMX (`/SDMXWS/rest/dataflow/IT1?detail=allstubs`, HTTP 200, 2,3 MB) **[verificato]**; tra questi `22_389` "Popolazione residente al 1° gennaio – ultimo anno disponibile", `164_164_DF_DCIS_RICPOPRES2011_2` "Bilancio demografico 2001–2018", `164_305_…` (1991–2001), `30_1008` "Reddito persone fisiche (Irpef) – comuni" **[verificato]** (esistenza; **granularità comunale [ipotesi]** da verificare sulle DSD).
- **Accesso**: API REST SDMX 2.1 `https://esploradati.istat.it/SDMXWS/rest` (swagger v1/v2 pubblicati; specifica OpenAPI HVD https://esploradati.istat.it/HVD/swagger/v2/sdmx-rest.yaml HTTP 200) **[verificato]**; nessuna autenticazione **[verificato]** (chiamate effettuate anonime).
- **Formato**: SDMX-ML 2.1 **[verificato]** (risposta `application/vnd.sdmx.structure+xml; version=2.1`); SDMX-JSON/SDMX-CSV tramite header `Accept` **[ipotesi]** (da verificare con la specifica OpenAPI ISTAT in fase di sviluppo).
- **Licenza**: CC BY (4.0; ambiguità 3.0) — https://www.istat.it/note-legali/ **[verificato]**.
- **Frequenza**: per dataflow (variabile) **[ipotesi]**; elenco comuni: aggiornamento annuale + variazioni (file 26/02/2026) **[verificato]**.
- **Copertura geografica**: nazionale, livelli variabili per dataflow **[ipotesi]**. **Temporale**: variabile.
- **Limitazioni**: **5 query al minuto per IP; oltre il limite blocco di 1–2 giorni** (https://www.istat.it/classificazioni-e-strumenti/web-services-sdmx/) **[verificato]**; risposte potenzialmente molto grandi → filtrare sempre.
- **Criticità**: il blocco 1–2 giorni è un rischio operativo alto per l'IP della VM di produzione: serve throttling a ≤ 4 req/min e cache dei metadati; la documentazione cita sia endpoint legacy sia `rest/v2`/HVD (`/rest/v2` "potrebbe non essere attivo" **[ipotesi]**).
- **Trasformazioni e acquisizione**: per l'Elenco comuni si veda §2.1. SDMX e confini sono da integrare.
- **Stato integrazione**: Elenco comuni implementato nel pilota #15, con riuso approvato dal PO (#11), attribuzione e licenza CC BY 4.0. Il riuso delle altre fonti richiede una decisione per dataset.
- **raw_reproducible**: `false` solo per l'Elenco comuni (§2.1). SDMX e confini per anno non sono marcati: il documento non li indica come sovrascritti.

### 3.2 dati.gov.it

- **Ente responsabile**: AgID. **URL**: https://www.dati.gov.it/ **[verificato]**.
- **Dataset chiave**: catalogo nazionale dei metadati: 76.636 id (`package_list`), 76.350 risultati in `package_search` **[verificato]**.
- **Accesso**: CKAN `https://www.dati.gov.it/opendata/api/3/action/package_list|package_show|package_search` **[verificato]**; SPARQL su metadati `https://lod.dati.gov.it/sparql` (ASK → `true`) **[verificato]**; documentazione https://www.dati.gov.it/api (agg. 21/11/2024) **[verificato]**. (Nota: `/api/3/action/...` senza `/opendata` e `/sparql` sul dominio www danno 404 **[verificato]**.)
- **Formato**: JSON (CKAN), RDF/SPARQL. **Licenza**: contenuti del sito CC BY 4.0 (https://www.dati.gov.it/note-legali, link https://creativecommons.org/licenses/by/4.0/legalcode.it) **[verificato]**; i **dati** catalogati restano sotto la licenza dichiarata dal publisher.
- **Frequenza**: continua (harvesting) **[ipotesi]**. **Copertura**: nazionale, centinaia di publisher. **Temporale**: n/d.
- **Limitazioni**: è un catalogo di metadati, non i dati; qualità dei metadati eterogenea **[ipotesi]**; contiene cataloghi federati di vari soggetti (anche regionali/comunali) → filtrare per publisher istituzionale.
- **Criticità**: nessun rate limit documentato **[non disponibile]**; usarlo per _discovery_ e monitoraggio, non come sorgente primaria (strategia §2: acquisizione diretta dall'ente).
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.3 ANAC

- **Ente responsabile**: Autorità Nazionale Anticorruzione. **URL**: https://dati.anticorruzione.it/opendata (portale CKAN "Public Procurement – Italy") **[verificato-indiretto]**.
- **Dataset chiave** **[verificato-indiretto]**: CIG annuali (`cig-2023`, `cig-2025`, …) con file mensili `cig_json_AAAA_MM.zip` / `cig_csv_…` (es. `cig_json_2025_02.zip` 255,7 MB), **CIG aggiornamenti delta** (mensili; ultimo risultato "20260401-cig_json"), Turtle (`cig_ttl_…`). Altri dataset (bandi, aggiudicatari, SA, varianti…) [ipotesi — non enumerati].
- **Accesso**: download diretto zip da `https://dati.anticorruzione.it/opendata/download/dataset/<dataset>/filesystem/<file>.zip`; CKAN `…/opendata/api/3/…` [ipotesi: stesso schema CKAN, non testato].
- **Formato**: ZIP di JSON/CSV/TTL. **Licenza**: **CC BY-SA 4.0** (campo licenza della risorsa, `license type` = `w3id.org/italia/controlled-vocabulary/licences/A31_CCBYSA40`) **[verificato-indiretto]**; il sito istituzionale (https://www.anticorruzione.it/copyright) dichiara CC-BY 4.0 per i contenuti del sito **[verificato]** (pagina letta il 28/11/2026). La licenza **CC BY-SA 4.0 delle risorse CIG** resta **[verificato-indiretto]** (portale dati non rileggibile, 403/WAF) → **incoerenza**: per i dataset prevale la licenza della risorsa.
- **Frequenza**: mensile (dataset delta), "Ultimo aggiornamento" 2026-04-02 per il dataset delta **[verificato-indiretto]**. **Copertura**: nazionale; **temporale**: dal 2008 per SCP/CIG [ipotesi] — annuale per anno di pubblicazione.
- **Limitazioni**: file molto grandi (centinaia di MB per mese); schema JSON annidato **[ipotesi]**.
- **Criticità**: (1) **il WAF di ANAC blocca (HTTP 200 con "Request Rejected") le richieste dal box e anche WebFetch** → accesso programmatico da produzione **non verificato**, possibili blocchi per bot/IP datacenter; (2) **CC BY-SA 4.0 = ShareAlike**, **rinviata dal PO (#11)**: si rivaluta all'integrazione, idealmente dopo un parere legale minimo. La licenza del progetto è già in #9.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: rinviata: CC BY-SA 4.0 da rivalutare all'integrazione, idealmente dopo un parere legale minimo (#11).

### 3.4 SIOPE

- **Ente responsabile**: Banca d'Italia (gestione) / MEF-RGS (titolarità accesso). **URL**: https://www.siope.it/Siope/ **[verificato]**.
- **Base normativa** **[verificato-indiretto]**: DL 66/2014 art. 8 c. 3 e DM MEF n. 47989 del 30/05/2014: dal 16/06/2014 accesso libero senza password (https://www.rgs.mef.gov.it/VERSIONE-I/e_government/amministrazioni_pubbliche/siope/modalita_di_accesso_al_siope/).
- **Dataset chiave**: incassi/pagamenti codificati per ente (giornalieri/mensili), aggregati nazionali/regionali/provinciali per comparto; pagamenti dello Stato **[verificato-indiretto]**. Il sito offre funzioni Enti/Aggregati/**Download massivo per anno**/Confronti/Serie storiche **[verificato]** (footer "Copyright 2015 – Banca d'Italia, Vers. 3.0.15").
- **Accesso**: (a) sito web con sessione JSP (download massivo per anno, non API) **[verificato]**; (b) **dataset SIOPE pubblicati su OpenBDAP** ("SIOPE Movimenti cumulati mensili di Spesa/Entrata" per regione/anno, dati osservati al 20/11/2026) con CKAN e CSV dump **[verificato]** → via preferita.
- **Formato**: CSV (OpenBDAP). **Licenza**: i dataset SIOPE in OpenBDAP risultano `cc-by` (verificato su campione di dataset SIOPE) **[verificato]**; il sito siope.it **non riporta una licenza esplicita** nelle pagine esaminate **[non disponibile]**.
- **Frequenza**: mensile (OpenBDAP). **Copertura**: enti pubblici italiani (comuni, province, regioni, sanità, università…) **[verificato-indiretto]**; **temporale**: serie storiche, estensione esatta **[ipotesi]**.
- **Limitazioni**: dati di **cassa** (non competenza) — interpretare per codice gestionale.
- **Criticità**: due canali (siope.it vs OpenBDAP) con possibili differenze; scegliere OpenBDAP. `www.siopeplus.it` non risponde **[verificato]** (non pertinente: SIOPE+ è altro flusso).
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata; riuso approvato solo per i dataset SIOPE pubblicati su OpenBDAP (#11). Il sito siope.it non è approvato (licenza non esplicita).

### 3.5 OpenBDAP (Banca Dati Amministrazioni Pubbliche — RGS/MEF)

- **Ente responsabile**: MEF – Ragioneria Generale dello Stato. **URL**: https://bdap-opendata.rgs.mef.gov.it/ (portale open data) ; https://openbdap.rgs.mef.gov.it/ **[verificato]**.
- **Dataset chiave** **[verificato]**: 3.886 dataset (`package_list`), temi: Anagrafe enti PA, Opere pubbliche (MOP), Bilancio finanziario dello Stato, Gestione delle spese dello Stato, Sanità (CE/SP/LA enti SSN), Bilanci enti PA (Regioni, enti locali), Debito, Cassa (SIOPE), Pubblico impiego, Italia e UE.
- **Accesso**: sottoinsieme API CKAN v1/v2/v3 `https://bdap-opendata.rgs.mef.gov.it/SpodCkanApi/api/3/action/{package_list,package_show,group_list,license_list…}` **[verificato]** (documentato in https://bdap-opendata.rgs.mef.gov.it/content/api); download CSV via `…/SpodCkanApi/api/3/datastore/dump/<UUID>` **[verificato]** (URL registrati in `http://`, non https).
- **Formato**: CSV (datastore dump), XML (OData proxy), PDF di descrizione **[verificato]**.
- **Licenza**: `license_id = cc-by` ("CC BY – Libero riuso citando la fonte") su **12/12** dataset campionati a caso **[verificato]**; `license_list` espone CC BY, CC BY-NC, ecc. **[verificato]** → verificare per ogni dataset in fase di integrazione. Termini e condizioni sito: https://openbdap.rgs.mef.gov.it/it/Home/TerminiECondizioni (esclusione responsabilità) **[verificato]**.
- **Frequenza**: molti dataset con `update_frequency = UNKNOWN/"Sconosciuta"` nei metadati **[verificato]** (campione); date `metadata_modified` da 2016 a 2026; pagina home mostra aggiornamenti recenti (05/11/2026) **[verificato]**.
- **Copertura geografica**: nazionale + dettaglio regionale/ente; **temporale**: da serie storiche (es. rendiconti 2016) a 2026 **[verificato]**.
- **Limitazioni**: metadati di frequenza inaffidabili; nomi dataset e UUID eterogenei; non ho verificato quote/rate limit **[non disponibile]**.
- **Criticità**: URL dump in http; volumi grandi per i dataset SIOPE/bilanci enti; necessario catalogo locale degli UUID.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata. Il PO ha approvato i dataset SIOPE in CC BY su OpenBDAP (#11), non l'intero catalogo: gli altri dataset restano `enabled=false` finché la licenza letta non è approvata.

### 3.6 OpenCoesione

- **Ente responsabile**: Presidenza del Consiglio – Dipartimento per le politiche di coesione (con MEF-RGS per il monitoraggio). **URL**: https://opencoesione.gov.it/ **[verificato]**.
- **Dataset chiave** **[verificato]**: progetti (tracciato esteso) per cicli 2007-13, 2014-20, 2021-27 (es. `progetti_esteso.zip`, 269.572.981 byte, `Last-Modified` 2026-10-31), per regione, tema, fondo; soggetti/beneficiari; aggregati; accordi di coesione; elenchi affidamenti/processi valutativi; metadati xlsx.
- **Accesso**: download zip CSV (https://opencoesione.gov.it/it/opendata/) e **API REST** radice https://opencoesione.gov.it/it/api/ (JSON con risorse `progetti, soggetti, aggregati, temi, nature, programmi, territori`, `data_aggiornamento: 20260831`) **[verificato]**.
- **Formato**: CSV compresso (zip); JSON via API **[verificato]**.
- **Licenza**: **CC BY 4.0** https://creativecommons.org/licenses/by/4.0/deed.it (pagina open data; pagina licenza https://opencoesione.gov.it/it/licenza/) **[verificato]**; i dati ISTAT incorporati restano CC BY 3.0 **[verificato]**.
- **Frequenza**: **bimestrale**, pubblicazione a ~3 mesi dalla data di riferimento; ultimo "novembre 2026 su dati al 31/08/2026" **[verificato]**.
- **Copertura geografica**: nazionale con localizzazione territoriale (regione/provincia/comune) **[verificato in pagina; codice di localizzazione nei tracciati [ipotesi]]**; **temporale**: 2007–2027 (cicli) **[verificato]**.
- **Limitazioni**: ritardo ~3 mesi; progetti con informazioni meno recenti (campo `Data_YYYYMMDD`) **[verificato]**.
- **Criticità**: nessuna bloccante rilevata; file grandi (ma gestibili: centinaia di MB). Rate limit API non documentato **[non disponibile]**.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.7 OpenCUP

- **Ente responsabile**: MEF-RGS / Sistema CUP (portale Sogei). **URL**: https://www.opencup.gov.it/portale/web/opencup/home **[verificato]**.
- **Dataset chiave** **[verificato]**: "OpenData Complessivo" (elenco complessivo dei CUP, dati al 2026-11-15, caricato 23/11/2026), per area (Nord-Ovest, Nord-Est, Centro, Sud, Isole), elenco CUP revocati e cancellati.
- **Accesso**: zip diretto `…/portale/documents/21195/299152/OpendataComplessivo.zip/<uuid>` (**3.430.219.501 byte ≈ 3,4 GB**, HTTP 200) **[verificato]**; **API REST** `https://api.sogei.it/rgs/opencup/o/extServiceApi/v1/opendataes/cup/<CUP>` e `…/soggettotitolare/<P.IVA>` — **richiede registrazione** (chiamata anonima → HTTP 401 "Invalid client id or secret") **[verificato]**.
- **Formato**: "dato alfanumerico" (zip); struttura interna (CSV?) **[non verificata]**; API JSON/HTML **[verificato]**.
- **Licenza**: **CC BY 4.0** (https://www.opencup.gov.it/portale/web/opencup/licenza-cc-by) **[verificato]**.
- **Frequenza**: aggiornamenti ravvicinati (dati al 15/11, caricamento 23/11) → [ipotesi] settimanale/mensile. **Copertura**: nazionale, per progetto di investimento pubblico; **temporale**: dalla nascita del CUP (2003) [ipotesi].
- **Limitazioni**: file monolitico da 3,4 GB; l'API richiede credenziali.
- **Criticità**: il PO (#11) ha escluso la registrazione. Si usa solo lo zip pubblico (CC BY 4.0); l'API resta fuori. Volume rilevante per la VM di sviluppo (3,4 GB).
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata; solo lo zip pubblico (CC BY 4.0), nessuna API e nessuna registrazione (#11).

### 3.8 OpenCivitas

- **Ente responsabile**: Sogei S.p.A. per MEF (fabbisogni standard). **URL**: https://www.opencivitas.it/portale/ **[verificato]** (`opencivitas.it` senza `www` non risponde; `http://` → HTTP 500) **[verificato]**.
- **Dataset chiave**: fabbisogni standard dei comuni delle **Regioni a Statuto Ordinario** per annualità 2015–2019, 2021–2023 (dati 2023 pubblicati l'01/10/2026) **[verificato-indiretto]**; CSV/RDF in https://www.opencivitas.it/portale/open-data (esempi: `…/portale/documents/20118/0/2023_Ind_RIFIUTI_01_IT.csv/<uuid>`) **[verificato]**.
- **Accesso**: download file dal portale; API **[non disponibile]** (non trovata).
- **Formato**: CSV, RDF. **Licenza**: **AMBIGUA** — le note legali (https://www.opencivitas.it/portale/note-legali) dicono che il sito e i dati "possono essere consultati solo per uso personale … e non possono in nessun caso essere utilizzati a fini commerciali … senza il preventivo consenso di Sogei" **[verificato]**; la pagina open data dichiara i dati "accessibili, fruibili e riutilizzabili" **[verificato]**; il campo licenza delle pagine dataset non è stato recuperabile (404) **[non disponibile]**.
- **Frequenza**: annuale. **Copertura geografica**: solo RSO (non RSS: Sicilia, Sardegna, FVG, VdA, TAA) **[verificato-indiretto]**. **Temporale**: 2015–2023.
- **Limitazioni**: solo comuni RSO; i CSV usano chiavi/codici da decodificare con metadati (enti, variabili) **[ipotesi]**.
- **Criticità**: **conflitto di licenza** → il PO (#11) ha deciso di **non integrare** finché Sogei/MEF non chiariscono la licenza (contatto indicato: assistenzaentilocali@sogei.it, da usare solo previa autorizzazione). Per la spesa dei comuni sono alternative verificate OpenBDAP/SIOPE.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non integrare finché Sogei/MEF non chiariscono la licenza (#11).

### 3.9 MEF — Dipartimento delle Finanze (statistiche fiscali)

- **Ente responsabile**: MEF – Dipartimento delle Finanze. **URL**: https://www.finanze.gov.it/it/statistiche-fiscali/ ; Open data IRPEF comunale: https://www.finanze.gov.it/it/statistiche-fiscali/open-data-comunale-principali-variabili-irpef/ → https://www1.finanze.gov.it/finanze/analisi_stat/public/index.php?opendata=yes **[verificato]** (`https://www.finanze.gov.it/opendata` → 403 **[verificato]**).
- **Dataset chiave** **[verificato]**: "Redditi e principali variabili IRPEF su base comunale" (CSV/RDF zip, anni di dichiarazione **2000–2024**) e "su base **sub**comunale" (CAP/sezioni). Esempio: `v_4_0_0/contenuti/Redditi_e_principali_variabili_IRPEF_su_base_comunale_CSV_2024.zip` (1.028.668 byte, `Last-Modified` 2026-04-23).
- **Accesso**: download zip statici. **Formato**: CSV, RDF.
- **Licenza**: **CC BY 3.0 IT** **[verificato]**. La pagina indica `http://creativecommons.org/licenses/by/3.0/it/` come tipo licenza; in http quella URL risponde 500, in https risponde 200 (https://creativecommons.org/licenses/by/3.0/it/, 28/11/2026). Usare https.
- **Attribuzione richiesta**: non estratta come formula distinta; la licenza CC BY 3.0 IT esige l'attribuzione all'ente (MEF – Dipartimento delle Finanze).
- **Frequenza**: annuale. **Copertura**: ogni comune; **temporale** 2000–2024 (anno dichiarazione).
- **Limitazioni**: confusione anno dichiarazione/anno d'imposta (l'etichetta "2025 a.i. 2024" nelle aria-label del file vs nome file 2024) **[verificato]** → da chiarire nella documentazione dei campi; comuni con pochi contribuenti oscurati [ipotesi].
- **Criticità**: nessuna bloccante. Lo stesso dato è replicato in ISTAT SDMX (`30_1008`) → scegliere la fonte primaria (MEF).
- **Altro MEF (non esaminato)**: "Capacità fiscale dei Comuni" (RSO) **[ipotesi: dataset aperto, da verificare]**.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata; riuso approvato dal PO (#11), con attribuzione e registrazione della versione letta (CC BY 3.0 IT).

### 3.10 Agenzia delle Entrate — OMI (quotazioni immobiliari)

- **Ente responsabile**: Agenzia delle Entrate. **URL**: https://www.agenziaentrate.gov.it/portale/web/guest/schede/fabbricatiterreni/omi/banche-dati/quotazioni-immobiliari **[verificato]** (ultimo semestre pubblicato: 1° semestre 2026, pagina aggiornata 15/10/2026).
- **Dataset chiave**: quotazioni per zona OMI/comune/tipologia (min/max €/mq, compravendita e locazione), perimetri zone OMI, volumi di compravendita (dettaglio comunale) **[verificato-indiretto]** (https://www.agenziaentrate.gov.it/portale/schede/fabbricatiterreni/omi/forniture-dati-omi).
- **Accesso**: "Forniture dati OMI" — download gratuito **solo per utenti dell'area riservata** (servizi telematici; autenticazione) **[verificato-indiretto]**; consultazione web libera dal 1° sem. 2006 **[verificato]**.
- **Formato**: CSV. **Licenza**: servizi/banche dati OMI "con licenza CC-BY 4.0"; obbligo di citare «Agenzia delle Entrate – OMI» **[verificato-indiretto]**; condizioni d'uso (https://www.agenziaentrate.gov.it/portale/schede/fabbricatiterreni/omi/banche-dati/quotazioni-immobiliari/condizioni-contrattuali-qi) più restrittive su vendita/cessione della banca dati **[verificato-indiretto]** → incoerenza da chiarire.
- **Attribuzione richiesta**: «Agenzia delle Entrate – OMI» **[verificato-indiretto]**.
- **Frequenza**: semestrale. **Copertura**: comuni censiti al catasto; **temporale**: dal 1° sem. 2004 (download) / 2006 (consultazione).
- **Limitazioni**: serie storiche non confrontabili prima del 2004; quotazioni "di larga massima".
- **Criticità**: **l'acquisizione automatica richiede autenticazione (SPID/CIE/Entratel)** → non conforme a "niente account". Il PO (#11) ha deciso di non integrare: accesso riservato escluso e licenza non chiarita dall'ente.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non integrare finché l'ente non chiarisce la licenza; l'accesso riservato è escluso (#11).

### 3.11 Agenzia delle Entrate — Cartografia catastale

- **URL**: https://www.agenziaentrate.gov.it/portale/download-massivo-cartografia-catastale **[verificato]**; WFS INSPIRE `https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/owfs01.php` **[verificato-indiretto; non testato]**.
- **Dataset**: particelle catastali (e fogli) in GML, download nazionale o regionale, ZIP per comune **[verificato]**. **Formato**: GML (XML) in ZIP.
- **Licenza**: CC-BY 4.0 per il servizio di download massivo (https://creativecommons.org/licenses/by/4.0/deed.it) **[verificato]**; "direttiva open data" AdE: riuso gratuito CC BY 4.0, API e download in blocco **[verificato]** (https://www.agenziaentrate.gov.it/portale/open-data).
- **Frequenza**: semestrale **[verificato]**. **Copertura**: nazionale (esclusi territori con catasto tavolare [ipotesi]).
- **Limitazioni/Criticità**: volumi molto elevati; sistema RDN2008 [ipotesi]; utile solo per fase mappe/immobili.
- **Ente responsabile**: Agenzia delle Entrate.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.12 INPS

- **Ente responsabile**: INPS. **URL**: https://www.inps.it/it/it/dati-e-bilanci/open-data.html ; **CKAN**: https://opendata.inps.it/opendata/api/3/action/package_list **[verificato]** (documentato in https://www.inps.it/it/it/dati-e-bilanci/open-data/api-inps.html).
- **Dataset** **[verificato]**: **2.517** dataset; formati CSV 2.514, JSON 2.136, XML 2.130, XLS 1.493, OWL 620, RDF Turtle 128 (es. "Agricoli autonomi – aziende per aliquota contributiva…", "Accertato lordo programmato e consuntivo 2013").
- **Licenza** **[verificato]** (facet `license_id`): `cc-by` 2.393 dataset; Italian Open Data License v2.0 (`https://www.dati.gov.it/content/italian-open-data-license-v20`) 104. Note legali INPS: [non trovate].
- **Frequenza**: variabile per dataset **[ipotesi]**; **copertura**: prevalentemente nazionale/regionale/provinciale **[ipotesi]**; **temporale**: serie 2011–… per dataset (es. 2011–2015) **[verificato su nomi]**.
- **Limitazioni**: molti dataset "a fotografia" per periodo (non serie continue), rischio duplicazione tematica; granularità comunale non verificata.
- **Criticità**: catalogo ampio → serve selezione tematica (pensioni, NASpI, assegno unico…) **[ipotesi]**.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.13 INAIL

- **Ente responsabile**: INAIL. **URL**: https://dati.inail.it/portale/it.html (`https://dati.inail.it/opendata/` reindirizza qui) **[verificato]**.
- **Dataset** **[verificato]**: Infortuni sul lavoro e Malattie professionali, "dati con cadenza mensile" e "semestrale", **per regione** (es. Lombardia: pubblicato 03/11/2026, data rilevazione 30/09/2026, copertura 2025-2026); tabelle riepilogative; pagine "Interroga i dati (SPARQL)" e "Open API" esistono **[verificato (esistenza); non testate]**.
- **Accesso**: zip per regione/formato `https://dati.inail.it/opendata/downloads/daticoncadenzamensileinfortuni/zip/DatiConCadenzaMensileInfortuni<Regione>_{csv,xml,rdf}.zip` (Lombardia CSV ≈ 3,4 MB) **[verificato]**.
- **Licenza**: "CCBy 4.0" (campo licenza della pagina dataset) **[verificato]**.
- **Frequenza**: mensile/semestrale **[verificato]**. **Copertura geografica**: regionale; luogo dell'evento a livello **provincia** (codice ISTAT) **[ipotesi]**; **non comunale** **[ipotesi]**. **Temporale**: finestre mobili recenti (es. 2025-2026) **[verificato]**.
- **Limitazioni**: dati per regione (file separati); granularità sub-regionale limitata.
- **Criticità**: nomi file con pattern per regione/periodicità; nessuna versione storica esplicita (finestra mobile) → il nostro storico dovrà conservare snapshot.
- **raw_reproducible**: `false`. Finestre mobili, senza versione storica esplicita: l'acquisizione precedente non è garantita riscaricabile.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.14 AGENAS

- **Ente responsabile**: Agenzia nazionale per i servizi sanitari regionali. **URL**: https://www.agenas.gov.it/ ; PNE https://pne.agenas.it/ ; Portale trasparenza servizi sanitari https://www.portaletrasparenzaservizisanitari.it/ **[verificato]** (raggiungibili).
- **Dataset chiave**: Programma Nazionale Esiti (indicatori di esito/volume ospedalieri; edizione 2025: 218 indicatori) **[verificato-indiretto]** (https://pne.agenas.it/assets/documentation/report/agenas_pne_report_2025.pdf); tempi di attesa (portale trasparenza) **[verificato]** (sola esistenza).
- **Accesso**: portali web (PNE è una SPA); report PDF; **nessun dataset aperto/API trovato** (`/open-data`, `/opendata` → 404; `dati.agenas.gov.it` non risolve) **[verificato]**. Pagine istituzionali storiche indicano accesso PNE con registrazione per operatori **[verificato-indiretto]**; **stato attuale [ipotesi]**.
- **Licenza**: **[non disponibile]** (nessuna dicitura trovata nelle pagine accessibili).
- **Frequenza**: annuale (PNE). **Copertura**: ospedali/ASL nazionali. **Temporale**: 2015–2024 (ed. 2025) **[verificato-indiretto]**.
- **Limitazioni/Criticità**: assenza di open data strutturati verificati → **non integrabile** allo stato; chiedere ad AGENAS (tramite PM/PO) se esiste export e licenza.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non integrare finché AGENAS non chiarisce licenza ed eventuale export (#11).

### 3.15 Ministero della Salute

- **URL**: https://www.dati.salute.gov.it/ (portale open data; `www.salute.gov.it/portale/opendata/` presente) **[verificato]**.
- **Dataset** **[verificato]**: Farmacie, Dispositivi medici, Distributori di farmaci, Fitosanitari (prima pagina del catalogo; il catalogo è paginato, altri dataset **[ipotesi]**, es. strutture del SSN).
- **Accesso**: download file per dataset, URL con data nel nome (es. `/sites/default/files/opendata/FRM_FARMA_5_20261128.csv`) **[verificato]**; API/CKAN **[non disponibile]** (nessun endpoint trovato; `catalog.rdf` 404).
- **Formato**: CSV, XML, JSON **[verificato]**. **Licenza**: **IODL 2.0** (https://www.dati.gov.it/iodl/2.0/) **[verificato]**.
- **Frequenza**: per dataset (Farmacie: **giornaliera**, ultimo aggiornamento 28/11/2026) **[verificato]**. **Copertura**: nazionale; **temporale**: snapshot corrente (+ storico non verificato).
- **Limitazioni**: nome file variabile (data) → il connettore deve leggere la pagina del dataset per ricavare il link.
- **Criticità**: nessun catalogo machine-readable (DCAT) verificato → scraping HTML delle pagine ufficiali (consentito dai termini? **verificare**).
- **Ente responsabile**: Ministero della Salute.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.16 MIM — Ministero dell'Istruzione e del Merito

- **URL**: https://dati.istruzione.it/opendata/ **[verificato]**.
- **Dataset** **[verificato]**: ambito Scuola (Scuole = anagrafe scuole statali, Studenti, Personale scuola, Sistema Nazionale di Valutazione, Edilizia scolastica, Adozioni libri di testo), PON, Bilancio integrato delle scuole, ANIST.
- **Accesso**: download per anno scolastico (es. Scuole: CSV ≈13 MB per a.s., 2015/16–2026/27, dati al 01/09/2026; file `SCUANAAUTPAR<AAAA><AA><data>.csv`) e **endpoint SPARQL** (pagina https://dati.istruzione.it/opendata/opendata/sparql) **[verificato]** (query SPARQL non testata).
- **Formato**: CSV, JSON, RDF, XML **[verificato]**. **Licenza**: **IODL 2.0** **[verificato]**. La pagina dataset linka `http://www.dati.gov.it/iodl/2.0/`, che in http risponde 500; usare https://www.dati.gov.it/iodl/2.0/ (HTTP 200, 28/11/2026).
- **Frequenza**: annuale (per a.s.) con aggiornamenti infra-annuali (es. edilizia scolastica) **[verificato]**. **Copertura**: nazionale (scuole statali per il dataset Scuole; paritarie **[ipotesi]** separate). **Temporale**: dal 2015/16.
- **Limitazioni**: pagine in ISO-8859-1; nomi file con date.
- **Criticità**: nessuna bloccante; verificare presenza codice ISTAT/catastale comune nel tracciato **[ipotesi]**.
- **Ente responsabile**: Ministero dell'Istruzione e del Merito.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.17 MUR — Ufficio di Statistica

- **URL**: https://dati-ustat.mur.gov.it/ **[verificato]**; CKAN `…/api/3/action/package_list` (70 dataset) **[verificato]**; cataloghi DCAT `catalog.jsonld|ttl|n3|xml` linkati **[verificato]**.
- **Dataset**: iscritti, laureati, personale universitario, AFAM, contribuzione e interventi DSU ecc., serie storiche (es. 1997–2001 personale universitario) **[verificato]**.
- **Formato**: CSV, XLSX **[verificato]**. **Licenza**: **IODL 2.0** (`license_id: IODL-2.0`; attribuzione «MIUR, Ufficio Statistica e Studi») **[verificato]**.
- **Attribuzione richiesta**: «MIUR, Ufficio Statistica e Studi» **[verificato]**.
- **Frequenza**: annuale; ultimo `metadata_modified` 2026-11-19 **[verificato]**. **Copertura**: nazionale/ateneo/(provincia–comune [ipotesi]). **Temporale**: dal 1997.
- **Criticità**: nessuna rilevata; dataset multipli per periodo.
- **Ente responsabile**: MUR – Ufficio di Statistica.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.18 Ministero della Giustizia — Dg-Stat

- **URL**: https://datiestatistiche.giustizia.it/ (HTTP 200) **[verificato]**; `webstat.giustizia.it` → HTTP 500 **[verificato]**; pagina storica https://www.giustizia.it/giustizia/it/mg_1_14_1.page senza dataset elencati **[verificato]**.
- **Dataset** **[verificato]**: Flussi civili Tribunali ordinari e Corti d'appello (2014–2025, annuale, mod. 14/05/2026), Flussi penali per ufficio (2005–2025), Durata procedimenti penali, Clearance rate/Disposition time, Monitoraggio mensile tribunali (2019–2026, mensile).
- **Accesso**: pagine dettaglio + CSV (es. metadati `/cmsresources/cms/documents/Flussi_Civile_TOCA_metadati.csv`); API **[non disponibile]**.
- **Formato**: CSV. **Licenza**: etichetta "**Commons (ODBC_By)**" **[verificato]** — non corrisponde a un nome SPDX noto; probabile _Open Data Commons Attribution (ODC-By)_ **[ipotesi]** → **chiarire**.
- **Frequenza**: annuale/mensile. **Copertura**: per distretto/ufficio giudiziario (non per comune). **Temporale**: dal 2005/2014.
- **Criticità**: licenza dall'etichetta ambigua; granularità ufficio≠comune (raccordo ufficio→comune necessario).
- **Ente responsabile**: Ministero della Giustizia – Dg-Stat.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata; bassa priorità, dopo verifica del testo di licenza (#11).

### 3.19 Ministero dell'Interno (Eligendo; amministratori locali)

- **URL**: https://elezionistorico.interno.gov.it/ (archivio storico, sezione Open data: https://elezionistorico.interno.gov.it/eligendo/opendata.php) e https://dait.interno.gov.it/elezioni/open-data **[verificato]**.
- **Dataset**: risultati elettorali dal 1946 (Costituente, politiche dal 1948, europee dal 1979, referendum dal 1946, regionali dal 1970, amministrative recenti) **[verificato]** (descrizione); **Anagrafe amministratori locali e regionali** (41 risultati), CSV: `sindaciincarica.csv`, `ammcom.csv` (26,7 MB), `ammprov.csv`, `ammreg.csv`, `maggiororgano.csv`, per provincia; aggiornato al 24/08/2026 **[verificato]**.
- **Accesso**: download CSV statici (separatore `;`, UTF-8; prime righe di intestazione extra: titolo e data di aggiornamento) **[verificato]**; formato dei file elettorali **[non verificato]**.
- **Licenza**: **[non disponibile]** — nessuna dicitura trovata sulle pagine open data esaminate né note legali raggiungibili.
- **Frequenza**: per tornata elettorale / aggiornamento periodico (amministratori: 24/08/2026) **[verificato]**. **Copertura**: nazionale per comune; **temporale** 1946→oggi (elezioni).
- **Limitazioni/Criticità**: (1) **dati personali** nell'anagrafe amministratori (cognome, nome, data e luogo di nascita, titolo di studio, professione) **[verificato]** → decisione PO (#11): non si acquisiscono nel bootstrap; in seguito solo campi istituzionali minimi dopo GDPR; (2) codici comune/provincia propri del Ministero (non ISTAT) **[verificato]**; (3) licenza non dichiarata → non integrare finché l'ente non la chiarisce (#11).
- **Ente responsabile**: Ministero dell'Interno – DAIT.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non integrare finché l'ente non chiarisce la licenza; nessun dato personale nel bootstrap e nelle prime release (#11).

### 3.20 Ministero della Cultura

- **URL**: https://dati.cultura.gov.it/ **[verificato]**; SPARQL https://dati.cultura.gov.it/sparql (ASK → `true`) **[verificato]**; `dati.beniculturali.it/sparql` reindirizza qui **[verificato]**; `catalogo.beniculturali.it` → 403 dal box **[verificato]**.
- **Dataset**: linked open data (luoghi della cultura, ecc.), dataset scaricabili in rdf/xml, turtle, json **[verificato]**; Anagrafe delle biblioteche italiane (CC0) **[verificato]**.
- **Licenza**: **CC BY 4.0** salvo eccezioni: Anagrafe biblioteche **CC0**; immagini ICCD/Catalogo generale esclusi (DM 161/2023) (https://dati.cultura.gov.it/licenze-e-condizioni-duso/) **[verificato]**.
- **Frequenza/copertura**: variabile **[ipotesi]**; nazionale.
- **Criticità**: esclusione immagini; API REST dedicata (https://dati.cultura.gov.it/api_/) **non esaminata**.
- **Ente responsabile**: Ministero della Cultura.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.21 MIT — Ministero delle Infrastrutture e dei Trasporti

- **URL**: https://dati.mit.gov.it/catalog (CKAN) **[verificato-indiretto]**: il portale risponde **503 "Sito temporaneamente non disponibile – il portale è in manutenzione"** dal box in tutti i test del 28/11/2026 **[verificato]**.
- **Dataset** **[verificato-indiretto]**: 71 dataset (SCP Banca dati contratti pubblici, elenco opere AINOP, opere incompiute, concessioni demaniali marittime, incidentalità stradale 2001–2018, patenti di guida, scioperi trasporti, ENAC…); formati CSV/JSON/XLSX/SHP.
- **Accesso**: CKAN `https://dati.mit.gov.it/catalog/api/3/…` e DCAT `catalog.ttl|jsonld|xml` **[ipotesi — non testabili per la manutenzione]**.
- **Licenza**: filtro `license_id=CC-BY-4.0` sul catalogo **[verificato-indiretto]**; licenza per ciascun dataset **[non verificata]**.
- **Criticità**: portale non disponibile durante i test; verificare ripetutamente prima di pianificare.
- **Ente responsabile**: Ministero delle Infrastrutture e dei Trasporti.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.22 Camera dei Deputati

- **URL**: https://dati.camera.it/ **[verificato]**; SPARQL https://dati.camera.it/sparql (query di prova OK) **[verificato]**; download https://dati.camera.it/it/download **[verificato-indiretto]**.
- **Dataset**: LOD (743.513.637 triple RDF, 128 classi, aggiornati 25/11/2026): anagrafica e deputati/mandati, organi, atti, votazioni, iter legis, governi, dibattiti, BPR **[verificato]**.
- **Formato**: RDF/XML, Turtle, risultati SPARQL JSON **[verificato]**. **Licenza**: **CC BY-SA 4.0** ("Creative Commons – Attribuzione – Condividi allo stesso modo", dalla documentazione OCD https://dati.camera.it/ocd-rappresentazione-semantica-e-documentazione; link nel footer del portale https://creativecommons.org/licenses/by-sa/4.0/) **[verificato]**.
- **Frequenza**: endpoint SPARQL aggiornato **ogni giorno** **[verificato-indiretto]**. **Copertura**: legislature 1848→oggi.
- **Criticità**: **ShareAlike rinviata dal PO (#11)**. Dati personali dei deputati: nessuno nel bootstrap. Un'eventuale ingestione successiva esclude i campi non istituzionali e passa dalla valutazione GDPR (#11): solo nome e cognome, carica, ente, date di mandato. Rate limit endpoint non documentato **[non disponibile]**.
- **Ente responsabile**: Camera dei Deputati.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: rinviata: CC BY-SA 4.0 da rivalutare all'integrazione, idealmente dopo un parere legale minimo (#11). Nessun dato personale nel bootstrap.

### 3.23 Senato della Repubblica

- **URL**: https://dati.senato.it/sito/home **[verificato]**; SPARQL https://dati.senato.it/sparql (query di prova OK) **[verificato]**.
- **Dataset**: LOD su senatori, mandati, gruppi, votazioni, disegni di legge; testi legislativi su repository GitHub del Senato (sperimentale) **[verificato]**.
- **Licenza**: **CC BY 3.0** (https://dati.senato.it/sito/19?testo_generico=24) **[verificato]**. **Formato**: RDF/linked data, SPARQL.
- **Frequenza/copertura**: variabile **[ipotesi]**; nazionale.
- **Criticità**: riuso CC BY 3.0 approvato (#11). Dati personali dei senatori: stessa regola di Camera e Interno, nessun dato personale nel bootstrap; in seguito solo campi istituzionali minimi dopo GDPR, mai i campi non istituzionali (#11). Rate limit non documentato **[non disponibile]**.
- **Ente responsabile**: Senato della Repubblica.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata; riuso CC BY 3.0 approvato dal PO (#11), con attribuzione e versione letta. Nessun dato personale nel bootstrap.

### 3.24 ISPRA — Linked ISPRA

- **URL**: https://dati.isprambiente.it/ **[verificato]** (dataset: Acque di balneazione, Aree urbane, Consumo di suolo, EURING, Luoghi, …); SPARQL https://dati.isprambiente.it/sparql (pagina HTTP 200) **[verificato]**; elenco banche dati ISPRA https://www.isprambiente.gov.it/it/banche-dati **[verificato]**.
- **Licenza**: "Il sito ed i dati in esso pubblicati sono rilasciati con **CC BY 4.0**" **[verificato]**; note legali ISPRA https://www.isprambiente.gov.it/it/note-legali: CC-BY 4.0 **[verificato]**.
- **Formato**: RDF/SPARQL; download CSV [ipotesi]. **Frequenza**: variabile **[ipotesi]**; **copertura**: nazionale (consumo di suolo per comune [ipotesi]).
- **Limitazioni**: CKAN API → 404 **[verificato]** (solo LOD); molte altre banche dati ISPRA sono web app non open data **[ipotesi]**.
- **Ente responsabile**: ISPRA.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.25 ARPA regionali

- **Stato**: eterogeneità: ogni ARPA/regione ha il proprio portale. **Verificato**: ARPA Lombardia pubblica su https://www.dati.lombardia.it (Socrata/SODA API): es. "Dati sensori aria" (`nicp-bhqi`, aggiornato 28/11/2026), "Stazioni qualità dell'aria", licenza **CC0 1.0** (`creativecommons.org/publicdomain/zero/1.0/legalcode`), attribution "ARPA LOMBARDIA" **[verificato]** (via API `api/views/…` e `api/catalog/v1`).
- **Attribuzione richiesta** (solo ARPA Lombardia, dove verificata): «ARPA LOMBARDIA» **[verificato]**.
- **Altre ARPA** (ARPAE, ARPA Piemonte, …): `dati.arpa.emr.it` non risolve **[verificato]**; non verificate **[ipotesi]**.
- **Criticità**: nessuno standard nazionale; copertura a macchia di leopardo → progettare adapter per portale, non per ente; verifica per ogni regione.
- **Ente responsabile**: nessun ente nazionale unico. Per la scheda verificata: ARPA Lombardia. Le altre ARPA non sono verificate **[ipotesi]**.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.26 Protezione Civile (DPC)

- **URL**: organizzazione GitHub ufficiale https://github.com/pcm-dpc (27 repository pubblici, API `users/pcm-dpc` riletta il 28/11/2026; il censimento iniziale ne contava 28) **[verificato]**; `dati.protezionecivile.it` → 403 dal box **[verificato]**.
- **Dataset** **[verificato]**: Bollettino di criticità idrogeologica/idraulica (`DPC-Bollettini-Criticita-Idrogeologica-Idraulica`, 156 zone di allerta, **ogni giorno entro le 16:00**, push 2026-11-28), Bollettini vigilanza meteo, Rete Accelerometrica Nazionale (RAN), mappe (`DPC-Mappe`), Centri storici/rischio sismico (CC-BY-4.0), COVID-19 (archiviato nei fatti: ultimo push 2025-01-10), IT-alert.
- **Accesso**: repository GitHub (raw/zip) **[verificato]**; formati SHP, XML, PDF, CSV/JSON (a seconda del repository) **[verificato]** per il bollettino (README).
- **Licenza**: **CC-BY-4.0** (README dei repository bollettini e file LICENSE) **[verificato]**; nota: l'API GitHub rileva `NOASSERTION` per diversi repo (licenza non autodetected) → leggere README/LICENSE per ciascun repo **[verificato]**.
- **Frequenza**: giornaliera (bollettini). **Copertura**: nazionale per zone di allerta (non comuni; raccordo zona→comuni necessario [ipotesi]).
- **Limitazioni**: limiti di rate GitHub (60/h anonimo) → usare release/archive o clone.
- **Ente responsabile**: Dipartimento della Protezione Civile (organizzazione GitHub `pcm-dpc`) **[verificato]**.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.27 AGCOM

- **URL**: https://www.agcom.it/ **[verificato]**; BBMap: termini https://www.agcom.it/index.php/termini-e-condizioni **[verificato]**; Osservatorio sulle comunicazioni n.3/2026 con allegato "OPEN DATA Oss. 3-2026.xlsx" (HTTP 200, 483.738 byte, 16/11/2026) **[verificato]**.
- **Dataset**: Osservatorio (open data XLSX, cadenza ~trimestrale), mappatura reti di accesso Internet/BBMap (open data hub, JSON-LD) **[verificato]** / [verificato-indiretto] per JSON-LD.
- **Licenza**: BBMap: **CC BY 4.0** (citare Portale BBMap) **[verificato]**; Osservatorio: **[non disponibile]**. `https://www.agcom.it/dati-aperti` → 404 **[verificato]**.
- **Attribuzione richiesta**: per BBMap, «Portale BBMap» **[verificato]**; per l'Osservatorio, non estratta.
- **Copertura**: nazionale; BBMap con dettaglio territoriale fine **[ipotesi]**.
- **Criticità**: assenza di un catalogo open data unificato; formato XLSX.
- **Ente responsabile**: AGCOM.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.28 Normattiva (open data)

- **Ente responsabile**: Istituto Poligrafico e Zecca dello Stato per la PCM. **URL**: https://dati.normattiva.it/ **[verificato]**; portale legislazione https://www.normattiva.it/ **[verificato]**.
- **Accesso**: **API REST anonima** `https://api.normattiva.it/t/normattiva.api/bff-opendata/v1/api/v1/collections/collection-predefinite` (HTTP 200, JSON; collezioni con `formatoCollezione` O/M/V, `numeroAtti`, `dataCreazione 2026-11-28`) **[verificato]**; specifiche tecniche PDF (82 pagine) https://dati.normattiva.it/assets/come_fare_per/API_Normattiva_OpenData.pdf (HTTP 200) **[verificato]**; export asincroni (richiesta + conferma via token/email) **[verificato-indiretto]**.
- **Formato**: Akoma Ntoso/LegalDocML, NormeInRete XML, JSON, HTML, PDF, EPUB, RTF, URI ELI **[verificato-indiretto]**.
- **Licenza**: dal 1° gennaio 2026 **CC BY 4.0** per atti in versione originaria, vigente (point-in-time) e multivigente (https://dati.normattiva.it/Dati-disponibili) **[verificato-indiretto]**; fase sperimentale 2025 con "CC BY 4.0 NC" **[verificato-indiretto]** → verificare che la pagina attuale confermi CC BY 4.0 (la pagina è una SPA, non leggibile con curl). Avviso legale: i testi **non hanno carattere di ufficialità**; fa fede la Gazzetta Ufficiale (https://dati.normattiva.it/note-legali) **[verificato-indiretto]**.
- **Frequenza**: collezioni aggiornate giornalmente [ipotesi: `dataCreazione` odierna]. **Copertura**: legislazione statale. **Temporale**: dal Regno d'Italia (atti pubblicati su Normattiva).
- **Limitazioni**: richieste on-demand asincrone con conferma via email (non automatizzabili) **[verificato-indiretto]**; usare collezioni preconfezionate.
- **Criticità**: licenza storicamente cambiata (NC fino al 31/12/2025) → conservare data di acquisizione e licenza vigente alla data; carattere non ufficiale dei testi da riportare nel portale.
- **raw_reproducible**: `false`. La licenza è cambiata nel tempo e le collezioni possono essere sostituite: va conservata la coppia data di acquisizione e licenza vigente. L'acquisizione precedente non è garantita riscaricabile.
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.29 Portali open data regionali

Esito verifiche API (28/11/2026, `package_search`/catalog di sola lettura) **[verificato]**:

| Regione/Provincia aut.         | Portale                                                                                   | Piattaforma    | N. dataset | Licenze prevalenti (campo licenza)                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------- | -------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lombardia                      | https://www.dati.lombardia.it                                                             | Socrata (SODA) | 3.456      | CC0 2.976; CC BY 4.0 261; IODL 2.0 66; CC BY-SA 6; nessuna 146                                                                                                                          |
| Toscana                        | https://dati.toscana.it                                                                   | CKAN           | 12.512     | CC BY 7.553 + CC BY 4.0 (2.300+1.960); CC BY-SA 476; IODL 32; **NC 37** (`cc-nc` 12 + `other-nc` 17 + `cc-by-nc-4.0` 7 + `cc-by-nc-sa-4.0` 1; facet `license_id` riletta il 28/11/2026) |
| Emilia-Romagna                 | https://dati.emilia-romagna.it                                                            | CKAN           | 2.651      | CC BY 4.0 1.623; CC BY 3.0 44; CC0 12; altre                                                                                                                                            |
| Puglia                         | https://dati.puglia.it                                                                    | CKAN           | 2.095      | CC BY 4.0 (897+696) ; CC BY 270; IODL 95; CC0 75; CC BY-SA 36; NC presente                                                                                                              |
| Trento (PAT)                   | https://dati.trentino.it                                                                  | CKAN           | 3.329      | CC BY 3.273; CC0 55                                                                                                                                                                     |
| Lazio                          | https://dati.lazio.it                                                                     | CKAN           | 406        | CC BY 4.0 350; CC BY 34; IODL 11; CC BY-SA 3; `other-pd` 8 (facet riletta il 28/11/2026)                                                                                                |
| Veneto, Sardegna, Piemonte     | portali raggiungibili (HTTP 200) ma **API CKAN standard non trovata ai percorsi provati** | n/d            | n/d        | **[non verificato]**                                                                                                                                                                    |
| Campania, Sicilia, FVG, Umbria | errori TLS/certificato dal box                                                            | n/d            | n/d        | **[non verificato]**                                                                                                                                                                    |

- **Accesso**: CKAN `…/api/3/action/*` (alcuni con prefisso `/ckan` o `/catalog`) o Socrata `…/api/catalog/v1`, `…/api/views/<id>.json` **[verificato]**. **Formato**: variabile (CSV/JSON/…).
- **Limitazioni/Criticità**: licenza **per singolo dataset** (presenti NC e BY-SA → filtro obbligatorio in ingestione); dataset eterogenei, spesso regionali "ritagli" di dati nazionali; i cataloghi regionali includono dataset di terzi/harvest [ipotesi]; qualità e aggiornamento variabili.
- **Ente responsabile**: ciascuna Regione o Provincia autonoma titolare del portale in tabella (non un ente unico).
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

### 3.30 Portali open data comunali

- Verificati via API CKAN **[verificato]**: **Milano** https://dati.comune.milano.it (2.624 dataset: CC BY 2.392, CC0 44, `other-at` 186, NC 2; la home risponde 403 a `curl` ma le API rispondono con User-Agent standard); **Roma Capitale** https://dati.comune.roma.it/catalog/api/3/… (365 dataset: CC BY 340, BY-SA 14, NC 11); **Bologna** https://dati.comune.bologna.it/dati (HTTP 200; API standard non trovata ai percorsi provati) **[non verificato]**.
- **Criticità**: dataset comunali numerosi e non uniformi; per CosaSuccedeInItalia l'uso sensato è **selettivo** (grandi città, dataset standard) e dopo la fonte nazionale. NC/ShareAlike come sopra.
- **Ente responsabile**: ciascun Comune titolare del portale citato (Milano, Roma Capitale, Bologna verificati in scheda; non un ente unico).
- **Trasformazioni**: nessuna (nessun connettore avviato; da definire in #6).
- **Ultima acquisizione**: mai acquisita.
- **Stato integrazione**: non iniziata.

## 4. Priorità proposta

Criteri: valore per i cittadini, stabilità/semplicità tecnica, licenza chiara, copertura comunale, dipendenze (il territorio viene prima).

| Livello                           | Fonti                                                                                                                                                                                                                         | Motivazione                                                                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0 – Fondamenta (v0.1.x)**      | 1 (ISTAT elenco comuni, pilota), 2 (ANPR archivio storico pubblico, subito dopo)                                                                                                                                              | Confermate dal PO (#11). Chiavi territoriali; file singoli; CC BY; nessun account. ANPR solo il CSV pubblico, non la PDND                                                                      |
| **P1 – Prime tematiche comunali** | 10 MEF IRPEF (riuso approvato #11), 5 SIOPE via OpenBDAP (riuso approvato #11), 4 OpenBDAP solo per quei dataset SIOPE, 6 OpenCoesione, 30 IPA                                                                                | MEF e SIOPE/OpenBDAP sono approvati con attribuzione e versione letta. OpenCoesione e IPA restano in coda: CC BY verificata, ma `enabled=false` finché `license.reuse_status` non è `approved` |
| **P2 – Ampliamento**              | 3 dati.gov.it (discovery), 13 INPS, 14 INAIL, 16 Salute, 17 MIM, 18 MUR, 24 Senato (riuso approvato #11, senza dati personali), 25 ISPRA, 27 DPC, 29 Normattiva, 7 OpenCUP (solo zip pubblico, #11), 31 regionali selezionati | Valore alto; restano `enabled=false` finché il riuso non è `approved`. OpenCUP senza registrazione                                                                                             |
| **Rinviate (#11)**                | 8 ANAC, 23 Camera (entrambe CC BY-SA 4.0)                                                                                                                                                                                     | Si rivalutano all'integrazione, idealmente dopo un parere legale minimo                                                                                                                        |
| **Non integrare (#11)**           | 9 OpenCivitas, 11 OMI, 15 AGENAS, 20 Interno                                                                                                                                                                                  | Finché l'ente non chiarisce la licenza. Interno: anche divieto di dati personali nel bootstrap                                                                                                 |
| **P3 – Differite**                | 12 Catasto (volumi), 19 Giustizia (bassa priorità #11, dopo il testo di licenza), 21 MiC, 22 MIT (portale in manutenzione), 26 ARPA, 28 AGCOM, 32 comunali                                                                    | Non prioritarie, oppure bloccate da volume o dal portale                                                                                                                                       |

## 5. Prima fonte pilota — proposta motivata

**Proposta confermata dal PO (#11): ISTAT — Elenco dei comuni italiani (XLSX permalink, CC BY 4.0)**, con passo successivo l'archivio storico ANPR (solo il CSV pubblico).

Motivazioni (tutte **[verificate]** salvo indicato):

1. **Permalink dichiarato immutabile** (`…/storage/codici-unita-amministrative/Elenco-comuni-italiani.xlsx`) e file piccolo (1,2 MB, 7.894 righe, 27 colonne).
2. **Licenza CC BY** (ISTAT) → rischio legale minimo (solo attribuzione).
3. **Nessun rate limit/WAF** incontrati; un solo GET.
4. **Chiavi istituzionali** richieste dalle direttive §13: codice ISTAT, codice catastale, sigla provincia, regione, NUTS; 100% di unicità su ISTAT e catastale.
5. **Fondamentale per tutte le altre fonti** (join per codice, mai per nome) → la pipeline pilota produce valore riutilizzato subito.
6. **Esercita l'intera pipeline** (download, checksum, parsing XLSX, validazione schema, dedup, versionamento, run log, pubblicazione ultima versione valida) con un dato deterministico e piccolo.
7. **Validazione incrociata reale**: confronto con ANPR (catastale 100% coincidente; 377 divergenze di codice ISTAT in Sardegna) — ottimo test di qualità del dato.

Rischi e mitigazioni:

- XLSX anziché CSV → parser dedicato con lettura per intestazione (non per indice), foglio individuato come primo foglio dati; test con fixture.
- Nome foglio con data e intestazioni multi-riga → normalizzazione header e **hash dello schema** (se cambia, il run fallisce senza pubblicare).
- Nessun changelog ufficiale → rilevare cambi con checksum SHA-256 + `Last-Modified`/`ETag`; il file cambia al più alcune volte l'anno.
- Il file ISTAT è un'istantanea: la storia (validità temporale) viene dall'ANPR.

Alternativa considerata: **ANPR archivio storico comuni (CSV)** come pilota — CSV UTF-8 pulito e con validità temporale, ma meno "ufficialmente stabile" (nome file in `wp-content/uploads` di un sito WordPress; nessun permalink dichiarato) → proposto come step 2.

## 6. Criticità trasversali (elenco)

1. **Licenze ShareAlike** (ANAC CC BY-SA 4.0, Camera CC BY-SA 4.0): rinviate dal PO (#11). Si rivalutano all'integrazione, idealmente dopo un parere legale minimo.
2. **Licenze ambigue/incoerenti**: OpenCivitas (uso personale vs riutilizzabili), Giustizia ("ODBC_By"), ISTAT (3.0/4.0), OMI (CC BY 4.0 vs condizioni d'uso), regionali con dataset NC.
3. **Blocchi di accesso**: ANAC WAF (richieste del box rifiutate), 403 su `finanze.gov.it/opendata`, `dati.protezionecivile.it`, `catalogo.beniculturali.it`; MIT in manutenzione (503). Da riverificare dalla VM di produzione, senza aggirare i blocchi.
4. **Rate limit ISTAT SDMX** (5/min/IP, blocco 1–2 giorni): throttling e cache obbligatori.
5. **Autenticazione/registrazione**: il PO (#11) ha escluso ogni registrazione. Solo accessi pubblici anonimi. OpenCUP solo zip pubblico; OMI non si integra; ANPR solo archivio storico pubblico (niente PDND).
6. **Dati personali** (Interno amministratori; Camera/Senato parlamentari): decisione PO (#11). Nessuno nel bootstrap e nelle prime release. In seguito, solo dopo GDPR, campi istituzionali minimi (nome e cognome, carica, ente, date di mandato); mai data o luogo di nascita, titolo di studio o professione. Mai in log, repository o fixture.
7. **Codici non coerenti** tra fonti: ISTAT vs ANPR (377 Sardegna), Interno (codici propri), OMI/Catasto (catastale) → tabella di raccordo.
8. **Metadati di frequenza inaffidabili** (OpenBDAP "Sconosciuta") → monitoraggio proprio (checksum, Last-Modified).
9. **Volumi**: OpenCUP 3,4 GB; ANAC centinaia di MB per mese; Catasto → streaming, `COPY`, esecuzione solo nel worker.
10. **Variazioni storiche per comune**: il file ISTAT "variazioni 1991–2025" è aggregato; per-comune serve ANPR (verificato) o SITUAS (da verificare).

## 7. Prossimi passi proposti (nessuno avviato)

1. Concordare con Backend il modello dei metadati (issue #6) prima di scrivere codice.
2. Su indicazione del PM: aprire issue per il connettore pilota (ISTAT elenco comuni) e per quello ANPR; branch `feature/<n>-…`.
3. Le decisioni di licenza, accesso e dati personali chieste al PO sono registrate in §8 (#11 e #9). Restano aperti il parere legale sulle ShareAlike rinviate e il chiarimento degli enti per le fonti «non integrare».
4. Riverificare le fonti bloccate (ANAC, MIT, regionali con errori TLS) da ambiente di produzione/CI.

## 8. Decisioni del Product Owner (#11 e #9)

Registrate il 28/11/2026 a partire da [issue #11](https://github.com/CosaSuccedeInItalia/csi/issues/11#issuecomment-7245288976) e da [issue #9](https://github.com/CosaSuccedeInItalia/csi/issues/9#issuecomment-7245287788). Non sono un parere legale. Ogni dataset resta `enabled=false` finché `license.reuse_status` non è `approved`.

### Licenze di riuso (#11)

- Approvate, con attribuzione e registrazione della versione di licenza effettivamente letta: **ISTAT** (CC BY 4.0; nelle note legali resta il link a 3.0), **MEF – Dipartimento delle Finanze** (CC BY 3.0 IT), **Senato** (CC BY 3.0), **SIOPE tramite i dataset OpenBDAP** in CC BY. L'approvazione di OpenBDAP non copre l'intero catalogo: `license_list` include anche CC BY-NC, quindi gli altri dataset si verificano uno per uno.
- Rinviate, da rivalutare al momento dell'integrazione e idealmente dopo un parere legale minimo: **ANAC** e **Camera** (CC BY-SA 4.0).
- Non integrare finché l'ente non chiarisce la licenza: **OpenCivitas**, **OMI**, **Interno**, **AGENAS**.
- **Giustizia**: bassa priorità, dopo la verifica del testo di licenza («ODBC_By»).

### Accesso (#11)

Nessuna registrazione. Solo accessi pubblici anonimi. OpenCUP solo tramite lo zip pubblico (CC BY 4.0). OMI fuori. ANPR solo l'archivio storico pubblico, non i dati anagrafici via PDND.

### Dati personali (#11)

Nessuno nel bootstrap e nelle prime release. In seguito, solo dopo valutazione GDPR, campi istituzionali minimi (nome e cognome, carica, ente, date di mandato); mai data o luogo di nascita, titolo di studio o professione. Nessun dato personale in log, repository o fixture. Vale per Interno, Camera e Senato. La retention dei grezzi è allineata in fondo a questo file.

### Fonte pilota (#11)

Prima fonte: ISTAT Elenco comuni (XLSX, CC BY 4.0). Successiva: archivio storico ANPR.

### Licenza del progetto (#9)

Codice: **AGPL-3.0**. Documentazione e dati elaborati dal progetto: **CC BY 4.0**, sempre con attribuzione alla fonte originale. Restano valide le licenze delle singole fonti. Il file `LICENSE` non fa parte di questa PR: è previsto con la documentazione iniziale (#8).

## Politica di conservazione dei file grezzi (scelta operativa rivedibile)

Scelta rivedibile, confermata da CSI - PM il 28/11/2026. Vale per la fase di sviluppo e si rivede dopo i primi dataset reali.

- I file grezzi si conservano solo quando servono alla riproducibilità di un'acquisizione.
- La retention è configurabile. Il valore predefinito è di conservare le ultime 2 acquisizioni valide per ciascun dataset.
- I dataset con `raw_reproducible=false` non sono garantiti riscaricabili dalla fonte ufficiale (permalink sovrascritto, nessun changelog, finestra mobile, oppure licenza che cambia e va tenuta insieme alla data di acquisizione). Per questi si conservano tutte le acquisizioni valide. Si può fare override per dataset, via configurazione.
- Già marcati `raw_reproducible=false`: ISTAT Elenco comuni (§2.1 e, solo per quel dataset, §3.1), ANPR archivio storico (§2.3), INAIL (§3.13), Normattiva (§3.28). Il documento non ne indica altre con la stessa certezza. Il Ministero della Salute ha lo storico «non verificato» (§3.15) e non è marcato finché non si accerta se le versioni restano in linea.
- Per ogni dataset servono una stima delle dimensioni e un controllo dello spazio disco nel worker, prima di conservare le acquisizioni.
- Backup esterni o storage a pagamento richiedono l'autorizzazione del PO. Sul worker non c'è un backup dei grezzi oltre la retention configurata.
- **Dati personali.** I grezzi che contengono dati personali non si acquisiscono nel bootstrap né nelle prime release (decisione del PO, #11). Esempio: anagrafe degli amministratori del Ministero dell'Interno (§3.19: cognome, nome, data e luogo di nascita, titolo di studio, professione). In seguito, solo dopo valutazione GDPR, si possono persistere i campi istituzionali minimi (nome e cognome, carica, ente, date di mandato); mai data o luogo di nascita, titolo di studio o professione. Se un'acquisizione fosse autorizzata: retention minima, minimizzazione prima della persistenza, accesso ristretto e cancellazione alla scadenza. Nessun dato personale in log, repository o fixture. La stessa regola vale per Camera e Senato (§3.22, §3.23): l'ingestione esclude i campi non istituzionali e passa dalla stessa valutazione.
- Il dimensionamento definitivo dello storage sarà stabilito dopo l'acquisizione dei primi dataset reali.
