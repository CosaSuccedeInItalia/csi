import { BudgetClosing, BudgetClosingSection } from './budget-closing';
import {
  ClosingBar,
  ClosingRow,
  ClosingValue,
  closingColumns,
  closingHeroValue,
  closingPanel,
} from './budget-closing-layout';
import { getCameraIncomeTotal, type BudgetYear } from './camera-data';

type PdfSource = { url: string; pagina: number; pagine?: number[] };

function ClosingSources({ label, sources }: { label: string; sources: (PdfSource | undefined)[] }) {
  const links = new Map<string, number>();
  for (const source of sources) {
    if (!source) continue;
    for (const page of [source.pagina, ...(source.pagine ?? [])]) {
      links.set(`${source.url}#page=${page}`, page);
    }
  }

  if (!links.size) return null;
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span>{links.size === 1 ? 'Fonte PDF' : 'Fonti PDF'}</span>
      {[...links].map(([href, page]) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="rounded-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={`Fonte PDF · ${label} · pagina ${page}`}
        >
          p. {page}
        </a>
      ))}
    </div>
  );
}

function ResidualBalance({
  id,
  title,
  item,
  year,
  total,
  current,
  sources,
}: {
  id: string;
  title: string;
  item: string;
  year: number;
  total: number | undefined;
  current: number | undefined;
  sources: (PdfSource | undefined)[];
}) {
  const prior =
    total != null && current != null && current >= 0 && total >= current ? total - current : null;

  return (
    <section aria-labelledby={id} className={closingPanel}>
      <div>
        <h4 id={id} className="text-sm font-semibold">
          {title}
        </h4>
        <p className="text-xl font-semibold tabular-nums">
          <ClosingValue cents={total} />
        </p>
      </div>
      {prior != null && total != null && total > 0 && current != null && (
        <ClosingBar value={current} scale={total} fill="bg-violet-600 dark:bg-violet-400" />
      )}
      <dl className="divide-y divide-border">
        <ClosingRow
          label={`${item} del ${year}`}
          cents={current}
          swatch="bg-violet-600 dark:bg-violet-400"
        />
        <ClosingRow
          label={`${item} degli anni precedenti`}
          cents={prior}
          swatch="bg-muted-foreground/30"
        />
      </dl>
      <ClosingSources label={title} sources={sources} />
    </section>
  );
}

function cashBreakdown(entry: BudgetYear, cashDelta: number | null) {
  const ordinaryReceipts = getCameraIncomeTotal(entry);
  const ordinaryPaid = entry.consuntivo?.pagato;
  const giroReceipts = Object.values(entry.entrate?.consuntivo ?? {}).flatMap((chapter) =>
    chapter?.partiteDiGiro ? [chapter] : [],
  );
  const giroPayments = Object.values(entry.capitoli).flatMap((chapter) =>
    chapter?.consuntivo?.titolo === 'IV' ? [chapter.consuntivo] : [],
  );
  if (
    cashDelta == null ||
    ordinaryReceipts == null ||
    ordinaryPaid == null ||
    !giroReceipts.length ||
    !giroPayments.length
  )
    return null;

  const ordinaryDelta = ordinaryReceipts - ordinaryPaid;
  const giroCollected = giroReceipts.reduce((total, chapter) => total + chapter.incassato, 0);
  const detailedGiroPaid = giroPayments.reduce((total, chapter) => total + chapter.pagato, 0);
  const publishedPaid = entry.chiusura?.pagamentiComplessivi;
  const giroPaid = publishedPaid == null ? detailedGiroPaid : publishedPaid - ordinaryPaid;
  const giroDelta = giroCollected - giroPaid;

  return {
    ordinaryDelta,
    giroDelta,
    giroCollected,
    giroPaid,
    detailDifference: giroPaid - detailedGiroPaid,
    reconciliation: cashDelta - ordinaryDelta - giroDelta,
  };
}

function CameraActualClosing({ entry }: { entry: BudgetYear }) {
  const year = entry.anno;
  const closing = entry.chiusura;
  const sources = closing?.fonti;
  const initialCash = entry.preventivo.fondoCassaIniziale;
  const finalCash = closing?.fondoCassaFinale;
  const cashDelta = initialCash != null && finalCash != null ? finalCash - initialCash : null;
  const breakdown = cashBreakdown(entry, cashDelta);
  const cashScale =
    initialCash != null && finalCash != null && initialCash >= 0 && finalCash >= 0
      ? Math.max(initialCash, finalCash)
      : 0;
  const initialCashPage = entry.preventivo.paginaFondoCassaIniziale;
  const initialCashSource = initialCashPage
    ? { url: entry.fontePreventivo, pagina: initialCashPage }
    : undefined;

  return (
    <BudgetClosingSection
      title={`Come si è chiuso il ${year}`}
      description="Camera dei deputati · Conto consuntivo"
    >
      <div className={closingColumns}>
        <section aria-labelledby="camera-closing-surplus" className={closingPanel}>
          <div>
            <h3 id="camera-closing-surplus" className="text-sm font-semibold">
              Avanzo di amministrazione finale
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={closing?.avanzoAmministrazioneFinale} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Risultato contabile riportato al {year + 1}.
            </p>
          </div>
          <dl className="divide-y divide-border">
            <ClosingRow
              label="Avanzo a inizio anno"
              cents={closing?.avanzoAmministrazioneIniziale}
            />
            <ClosingRow
              label="Risultato della gestione dell’anno"
              cents={closing?.risultatoCompetenza}
              signed
            />
            <ClosingRow
              label="Vecchi impegni cancellati"
              cents={closing?.residuiPassiviPregressiCancellati}
              signed
            />
            <ClosingRow
              label="Vecchi crediti cancellati"
              cents={
                closing?.residuiAttiviPregressiCancellati == null
                  ? null
                  : -closing.residuiAttiviPregressiCancellati
              }
              signed
            />
          </dl>
          <ClosingSources
            label="Avanzo di amministrazione"
            sources={[
              sources?.avanzoAmministrazioneFinale,
              sources?.avanzoAmministrazioneIniziale,
              sources?.risultatoCompetenza,
              sources?.residuiPassiviPregressiCancellati,
              sources?.residuiAttiviPregressiCancellati,
            ]}
          />
        </section>

        <section aria-labelledby="camera-closing-cash" className={closingPanel}>
          <div>
            <h3 id="camera-closing-cash" className="text-sm font-semibold">
              Fondo di cassa a fine anno
            </h3>
            <p className={closingHeroValue}>
              <ClosingValue cents={finalCash} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Liquidità al 31 dicembre, incluse le partite di giro.
            </p>
          </div>
          <dl>
            <ClosingRow label={`Inizio ${year}`} cents={initialCash}>
              {cashScale > 0 && initialCash != null && (
                <ClosingBar value={initialCash} scale={cashScale} fill="bg-muted-foreground/80" />
              )}
            </ClosingRow>
            <ClosingRow label={`Fine ${year}`} cents={finalCash}>
              {cashScale > 0 && finalCash != null && (
                <ClosingBar
                  value={finalCash}
                  scale={cashScale}
                  fill="bg-teal-600 dark:bg-teal-400"
                />
              )}
            </ClosingRow>
          </dl>
          <dl className="divide-y divide-border border-t border-border">
            {breakdown && (
              <>
                <ClosingRow
                  label="Saldo senza partite di giro"
                  cents={breakdown.ordinaryDelta}
                  signed
                />
                <ClosingRow
                  label="Partite di giro · incassi meno pagamenti"
                  cents={breakdown.giroDelta}
                  signed
                >
                  <span className="text-xs text-muted-foreground">
                    Incassi <ClosingValue cents={breakdown.giroCollected} /> · Pagamenti{' '}
                    <ClosingValue cents={breakdown.giroPaid} />
                  </span>
                </ClosingRow>
                {breakdown.reconciliation !== 0 && (
                  <ClosingRow
                    label="Differenza fra i prospetti"
                    cents={breakdown.reconciliation}
                    signed
                  />
                )}
              </>
            )}
            <ClosingRow label="Variazione totale di cassa" cents={cashDelta} signed />
          </dl>
          {breakdown != null && breakdown.detailDifference !== 0 && (
            <p className="text-xs text-muted-foreground">
              Il totale dei pagamenti pubblicato differisce dalla somma dei capitoli delle partite
              di giro di <ClosingValue cents={Math.abs(breakdown.detailDifference)} />. Il raccordo
              usa il totale pubblicato.
            </p>
          )}
          <ClosingSources
            label="Fondo di cassa"
            sources={[sources?.fondoCassaFinale, initialCashSource, sources?.pagamentiComplessivi]}
          />
        </section>
      </div>

      <section aria-labelledby="camera-closing-residuals">
        <header className="border-y border-border bg-muted/40 px-4 py-2.5">
          <h3 id="camera-closing-residuals" className="text-sm font-semibold">
            Somme ancora aperte al 31 dicembre
          </h3>
          <p className="text-xs text-muted-foreground">Incluse le partite di giro.</p>
        </header>
        <div className={closingColumns}>
          <ResidualBalance
            id="camera-closing-payable"
            title="Da pagare"
            item="Impegni"
            year={year}
            current={closing?.residuiPassiviNuovi}
            total={closing?.residuiPassiviFinali}
            sources={[sources?.residuiPassiviFinali, sources?.residuiPassiviNuovi]}
          />
          <ResidualBalance
            id="camera-closing-receivable"
            title="Da incassare"
            item="Crediti"
            year={year}
            current={closing?.residuiAttiviNuovi}
            total={closing?.residuiAttiviFinali}
            sources={[sources?.residuiAttiviFinali, sources?.residuiAttiviNuovi]}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-muted/40 px-4 py-3">
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold">Stanziamenti definitivi senza impegno</h3>
          <p className="text-sm text-muted-foreground">
            Spese autorizzate per cui non è stato assunto un obbligo. Partite di giro escluse.
          </p>
          <ClosingSources
            label="Stanziamenti definitivi senza impegno"
            sources={[sources?.economieStanziamenti]}
          />
        </div>
        <p className="text-lg font-semibold tabular-nums">
          <ClosingValue cents={closing?.economieStanziamenti} />
        </p>
      </div>
      {closing?.impiegoAvanzo != null && (
        <div className="border-t border-border px-4 py-2">
          <dl>
            <ClosingRow label="Impiego dell’avanzo" cents={closing.impiegoAvanzo} />
          </dl>
          <ClosingSources label="Impiego dell’avanzo" sources={[sources?.impiegoAvanzo]} />
        </div>
      )}
    </BudgetClosingSection>
  );
}

export function CameraClosing({ entry }: { entry: BudgetYear }) {
  if (!entry.consuntivo) {
    const { fondoCassaIniziale, paginaFondoCassaIniziale, cassa, competenza, pagina } =
      entry.preventivo;
    return (
      <BudgetClosing
        title="Da quali risorse parte il preventivo"
        description="Importi di apertura e previsioni dell’anno. La chiusura sarà disponibile a consuntivo."
        metrics={[
          {
            label: 'Fondo di cassa iniziale',
            cents: fondoCassaIniziale,
            description:
              'Liquidità riportata a inizio anno, esposta a parte rispetto ai nuovi incassi.',
            source: paginaFondoCassaIniziale
              ? `${entry.fontePreventivo}#page=${paginaFondoCassaIniziale}`
              : null,
          },
          {
            label: 'Stanziamenti per le spese dell’anno',
            cents: competenza,
            description:
              'Risorse previste per assumere impegni nell’anno. Il grafico usa la previsione di cassa, che comprende anche pagamenti per impegni precedenti.',
            source: `${entry.fontePreventivo}#page=${pagina}`,
          },
          {
            label: 'Quota per spese di anni precedenti',
            cents: cassa - competenza,
            description:
              'Quota che il preventivo di cassa aggiunge agli stanziamenti dell’anno per obblighi già registrati.',
            source: `${entry.fontePreventivo}#page=${pagina}`,
          },
        ]}
      />
    );
  }

  return <CameraActualClosing entry={entry} />;
}
