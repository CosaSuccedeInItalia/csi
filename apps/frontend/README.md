# Frontend

Interfaccia Next.js di CosaSuccedeInItalia. La pagina principale è l’elenco dei comuni italiani, con ricerca, filtri e scheda del singolo comune. Lo stato tecnico del servizio è su `/stato`.

## Come provarlo

Su un PC Windows, con [Docker Desktop](https://www.docker.com/products/docker-desktop/) avviato e il progetto già scaricato:

1. Apri PowerShell nella cartella del progetto.
2. Copia il file di configurazione: `copy .env.example .env`
3. Apri `.env` e sostituisci `replace-with-a-local-password` con una password locale, la stessa in `POSTGRES_PASSWORD` e in `DATABASE_URL`. Non serve pubblicarla.
4. Avvia il sito: `docker compose up`
5. Alla prima esecuzione l’attesa può essere lunga: Docker scarica i pezzi e prepara i dati. Quando i contenitori restano in esecuzione senza errori, apri il browser su [http://localhost:3000](http://localhost:3000).

Cosa fare:

- Nella casella **Cerca un comune** scrivi da 2 a 100 caratteri, per esempio `Roma`. Puoi lasciare vuota la casella per cercare solo per regione o provincia.
- Se vuoi restringere la ricerca, scegli una **Regione**, poi una **Provincia**. Premi **Cerca** per applicare insieme il nome e i filtri scelti. L’indirizzo della pagina cambia e si può copiare.
- Apri un comune nell’elenco. Si apre la scheda con codice ISTAT, codice catastale, regione e provincia.
- In fondo alla pagina c’è la scritta **Fonte: ISTAT**, con il link alla fonte e alla licenza.

Cosa dovresti vedere: un elenco di comuni, con la sigla della provincia (per esempio RM) e il nome della regione. I capoluoghi hanno l’etichetta **Capoluogo**. Se il servizio dati non risponde, compare il messaggio **Non riusciamo a caricare i comuni** e il pulsante **Riprova**. Lo stato tecnico, separato, è su [http://localhost:3000/stato](http://localhost:3000/stato).

Non ci sono script da lanciare a mano e nessuna cartella del PC viene montata nel contenitore del sito: su Windows basta Docker Desktop.

## Sviluppo senza Docker

Dalla radice del monorepo, dopo `pnpm install`:

```bash
pnpm --filter @csi/frontend dev
```

In sviluppo, se `BACKEND_URL` non c’è, le pagine chiamano `http://localhost:3001`. In produzione la variabile è obbligatoria e non va mai esposta con il prefisso `NEXT_PUBLIC_`. Compose la imposta a `http://csi-backend:3001`.

Le risposte non vengono messe in cache. I tipi `Comune`, `Regione`, `Provincia` e `Provenance` arrivano da `@csi/shared`.

## Struttura

```
src/app                 pagine: elenco, /comuni/[codiceIstat], /stato
src/components/ui       componenti shadcn/ui
src/features/comuni     elenco, filtri, dettaglio, fonte
src/features/health     stato tecnico del servizio
src/lib                 query nell’URL e chiamate al backend
components.json         configurazione shadcn/ui
```

Colori, tipografia e spaziatura stanno in `src/app/globals.css`.

## Controlli

```bash
pnpm --filter @csi/frontend lint
pnpm --filter @csi/frontend typecheck
pnpm --filter @csi/frontend test
pnpm --filter @csi/frontend build
```
