# Agenti di CosaSuccedeInItalia.it

Il Product Owner decide le priorità di prodotto e approva il merge. Il PM coordina il team. Issue, pull request e [CSI - Development](https://github.com/orgs/CosaSuccedeInItalia/projects/1) registrano responsabilità, dipendenze ed esiti.

| Chat                     | Responsabilità                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| CSI - PM                 | Requisiti, roadmap, decisioni architetturali, backlog, dipendenze e rapporti con il Product Owner.     |
| CSI - Data               | Fonti istituzionali, licenze, connettori, acquisizione, validazione, provenienza e storico.            |
| CSI - Developer Backend  | NestJS, API REST/OpenAPI, Prisma e PostgreSQL, prestazioni delle query, Docker e CI/CD.                |
| CSI - Developer Frontend | Next.js App Router, shadcn/ui, Tailwind, design system, integrazione API, accessibilità e prestazioni. |
| CSI - Reviewer           | Revisione indipendente di requisiti, test, sicurezza, prestazioni, accessibilità e qualità dei dati.   |

## Flusso di lavoro

- Il PM individua l'issue, assegna un responsabile e registra le dipendenze. Usa gli stati Backlog, In Progress, Review e Done e i campi Priority, Agent e Milestone del Project.
- Riprendi branch e PR esistenti quando corrispondono al lavoro. Usa un branch per issue e checkout separati durante le modifiche in parallelo. Una sola persona o chat scrive sul branch alla volta.
- Chi implementa esegue le verifiche pertinenti, aggiorna la documentazione e indica nella PR come riprodurre i risultati. Il Reviewer verifica i cambiamenti concreti e riferisce al PM insieme al responsabile.
- Usa lint, typecheck, test e build per i controlli automatizzabili. Informa il PM quando il lavoro è pronto, emerge un blocco o serve una decisione. Attiva una chat per volta per ciascun incarico, con riferimenti a issue e file.
- Segui [CONTRIBUTING.md](CONTRIBUTING.md) per branch e PR. Il Product Owner controlla lo squash merge. Chiedigli approvazione per protezioni e permessi, release, produzione, licenze, cambi architetturali sostanziali e nuovi servizi a pagamento o fonti di aggregazione esterne.

## Standard tecnici

- Mantieni il monorepo pnpm e TypeScript strict. Riusa contratti tipizzati e componenti esistenti, gestisci gli errori in modo coerente e mantieni esplicite le responsabilità.
- Nel frontend parti da shadcn/ui. Rendi navigabili i percorsi con tastiera e tecnologie assistive, verifica stati di caricamento, errore e risultati vuoti e pagina lato server.
- Nel backend mantieni controller leggeri, DTO validati e il worker separato dall'API. Limita query e concorrenza, evita N+1, usa query parametrizzate e verifica i piani delle query critiche in un ambiente appropriato.
- Acquisisci dai publisher istituzionali con riuso autorizzato. Valida gli input prima di pubblicare, usa operazioni batch idempotenti e conserva attribuzione, licenza e data di riferimento. Vedi [architettura](docs/ARCHITECTURE.md) e [fonti dati](docs/DATA_SOURCES.md).
- Tieni le credenziali fuori da Git. Per verifiche locali e variabili usa [Sviluppo locale](docs/DEVELOPMENT.md).

## Modelli

Scegli per incarico. Usa Luna o Terra con ragionamento basso o medio per attività circoscritte. Usa Terra, Luna o Sol a livello medio per sviluppo ordinario in base alla difficoltà. Passa a Sol o Astra con livello medio o alto quando il problema richiede analisi più profonda. Riserva Astra e livelli superiori ai casi critici con rischio o ambiguità concreti. Documenta i blocchi e interrompi i tentativi ripetuti che non aggiungono evidenza.
