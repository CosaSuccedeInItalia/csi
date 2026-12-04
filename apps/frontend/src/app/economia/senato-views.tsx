import Link from 'next/link';
import type {
  SenatoArticle,
  SenatoChapter,
  SenatoDocument,
  SenatoHistoryEntry,
  SenatoPageSource,
  SenatoSnapshot,
} from './senato-data';
import {
  articleAssociationLabel,
  annualNetTotal,
  euroDifferenceFromCents,
  euroFromCents,
  formatDate,
  formatEuroAmount,
  getSenatoReviewNotes,
  getSenatoYearTotals,
  parseEuroAmount,
  percentageDifference,
  sourcePageUrl,
  summarizeYearToYear,
} from './senato-model';

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });

export function SenatoUnavailable() {
  return (
    <section className="senato-empty camera-budget-panel" aria-labelledby="senato-empty-title">
      <span className="senato-empty-mark" aria-hidden="true">
        S
      </span>
      <div>
        <h1 id="senato-empty-title">Bilancio del Senato</h1>
        <p>
          I dati del Senato non sono disponibili in questa sessione. Quando una raccolta sarà
          attiva, qui troverai preventivi, consuntivi, fonti e dettaglio annuale.
        </p>
      </div>
    </section>
  );
}

function ExternalSource({
  source,
  children,
}: {
  source?: SenatoPageSource | null;
  children: React.ReactNode;
}) {
  const href = sourcePageUrl(source?.url, source?.pagina_pdf);
  if (!href) return null;
  return (
    <a className="senato-source-link" href={href} target="_blank" rel="noreferrer">
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}

function SourceLinks({ chapter }: { chapter: SenatoChapter }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <ExternalSource source={chapter.fonti_preventivo}>Fonte preventivo</ExternalSource>
      <ExternalSource source={chapter.fonte}>Fonte rendiconto</ExternalSource>
    </div>
  );
}

function TotalCard({ label, value, note }: { label: string; value: number | null; note: string }) {
  return (
    <article className="senato-total-card">
      <h3>{label}</h3>
      <p className="senato-total-value">{euroFromCents(value)}</p>
      <p className="senato-total-note">{note}</p>
    </article>
  );
}

export function SenatoYearSummary({ snapshot }: { snapshot: SenatoSnapshot }) {
  const totals = getSenatoYearTotals(snapshot.payload);
  const change =
    totals.final == null || totals.actual == null
      ? null
      : {
          amount: totals.actual - totals.final,
          percent: percentageDifference(totals.actual, totals.final),
        };
  const bars = [
    { key: 'initial', label: 'Previsione iniziale · titoli I–II', value: totals.initial },
    { key: 'final', label: 'Previsione definitiva · titoli I–II', value: totals.final },
    { key: 'actual', label: 'Consuntivo · titoli I–II', value: totals.actual },
  ];
  const max = Math.max(0, ...bars.map(({ value }) => value ?? 0));

  return (
    <section className="grid gap-3" aria-labelledby="senato-year-summary">
      <div className="grid gap-1">
        <h2 id="senato-year-summary" className="text-lg font-semibold">
          Spese {snapshot.referenceYear}
        </h2>
        <p className="text-sm text-muted-foreground">
          Le tre misure coprono i capitoli di spesa corrente e in conto capitale; le partite di giro
          restano distinte.
        </p>
      </div>
      <div className="senato-totals-grid">
        {bars.map(({ key, label, value }) => (
          <TotalCard
            key={key}
            label={label}
            value={value}
            note={
              key === 'actual'
                ? 'Somma dei consuntivi dei capitoli nello stesso perimetro.'
                : 'Importo riportato nel documento.'
            }
          />
        ))}
        {totals.paidTotal != null && (
          <TotalCard
            label="Somme effettivamente erogate"
            value={totals.paidTotal}
            note="Totale della quadratura generale pubblicata; perimetro distinto dai titoli I–II."
          />
        )}
      </div>
      <figure className="camera-budget-panel senato-totals-chart">
        <figcaption>
          <h3 className="font-semibold">Previsione e consuntivo per i titoli I–II</h3>
          <p className="text-xs text-muted-foreground">
            Le barre usano la stessa selezione di capitoli; non sono mostrate misure mancanti.
          </p>
        </figcaption>
        <ul className="senato-bar-list">
          {bars.map(({ key, label, value }) => (
            <li key={key} className="senato-bar-row">
              <div className="senato-bar-copy">
                <span>{label}</span>
                <strong>{euroFromCents(value)}</strong>
              </div>
              <div className="senato-bar-track" aria-hidden="true">
                <span
                  className={`senato-bar-fill senato-bar-fill-${key}`}
                  style={{ width: value == null || max === 0 ? '0%' : `${(value / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="senato-chart-note">
          {change
            ? `Consuntivo rispetto alla previsione definitiva: ${euroDifferenceFromCents(change.amount)}${change.percent ? ` (${change.percent})` : ''}.`
            : 'Scostamento non calcolabile: manca una delle misure necessarie.'}
        </p>
      </figure>
    </section>
  );
}

function ChapterRow({ chapter }: { chapter: SenatoChapter }) {
  return (
    <tr>
      <th scope="row" className="senato-chapter-name">
        <details>
          <summary>
            <span className="senato-code">{chapter.codice}</span>
            <span>{chapter.denominazione}</span>
          </summary>
          <div className="senato-chapter-details">
            {chapter.spiegazione && <p>{chapter.spiegazione}</p>}
            <SourceLinks chapter={chapter} />
          </div>
        </details>
      </th>
      <td>{euroFromCents(chapter.previsione_iniziale_centesimi)}</td>
      <td>{euroFromCents(chapter.previsione_definitiva_centesimi)}</td>
      <td>{euroFromCents(chapter.consuntivo_centesimi)}</td>
    </tr>
  );
}

function ChapterTable({ title, chapters }: { title: string; chapters: SenatoChapter[] }) {
  if (chapters.length === 0) return null;
  return (
    <section className="grid gap-2" aria-label={title}>
      <h3 className="text-base font-semibold">{title}</h3>
      <div className="senato-table-wrap">
        <table className="senato-table">
          <thead>
            <tr>
              <th scope="col">Capitolo</th>
              <th scope="col">Previsione iniziale</th>
              <th scope="col">Previsione definitiva</th>
              <th scope="col">Consuntivo</th>
            </tr>
          </thead>
          <tbody>
            {chapters.map((chapter) => (
              <ChapterRow key={`${chapter.tipo}-${chapter.codice}`} chapter={chapter} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ArticlesSection({ payload }: { payload: SenatoDocument }) {
  const articles = payload.articoli ?? [];
  const suspended = payload.associazioni_sospese ?? [];
  const unassociated = articles.filter((article) =>
    article.associazione?.includes('non_individuata'),
  );
  const ambiguous = payload.righe_ambigue_estrazione ?? [];
  const unassociatedBudget = payload.righe_preventivo_non_associate ?? [];

  if (!articles.length && !suspended.length && !ambiguous.length && !unassociatedBudget.length) {
    return <p className="text-sm text-muted-foreground">Dettaglio per articolo non disponibile.</p>;
  }

  return (
    <div className="grid gap-3">
      {articles.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Voci del rendiconto e stato dell’associazione <span>({articles.length})</span>
          </summary>
          <div className="senato-table-wrap mt-3">
            <table className="senato-table senato-article-table">
              <thead>
                <tr>
                  <th scope="col">Voce del rendiconto</th>
                  <th scope="col">Preventivo iniziale</th>
                  <th scope="col">Previsione definitiva</th>
                  <th scope="col">Consuntivo</th>
                  <th scope="col">Confronto</th>
                  <th scope="col">Fonti</th>
                </tr>
              </thead>
              <tbody>
                {articles.map((article) => (
                  <ArticleRow
                    key={`${article.codice_rendiconto}-${article.codice_preventivo ?? 'n/a'}`}
                    article={article}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {suspended.length > 0 && (
        <details className="senato-disclosure" open>
          <summary>
            Confronti sospesi <span>({suspended.length})</span>
          </summary>
          <ul className="senato-suspended-list">
            {suspended.map((item) => (
              <li key={`${item.codice_preventivo}-${item.codice_rendiconto}`}>
                <div className="senato-suspended-title">
                  <strong>{item.codice_preventivo}</strong>
                  <span aria-hidden="true">↔</span>
                  <strong>{item.codice_rendiconto}</strong>
                </div>
                <p>
                  {item.denominazione_preventivo} · {item.denominazione_rendiconto}
                </p>
                <p className="text-sm text-muted-foreground">{item.motivo}</p>
                <div className="flex flex-wrap gap-3 text-xs">
                  <ExternalSource source={item.fonte_preventivo}>Pagina preventivo</ExternalSource>
                  <ExternalSource source={item.fonte_rendiconto}>Pagina rendiconto</ExternalSource>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {unassociated.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {unassociated.length} voci del rendiconto non hanno un’associazione verificata al
          preventivo; i relativi importi non sono usati per calcolare scostamenti.
        </p>
      )}
      {ambiguous.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Righe con estrazione ambigua <span>({ambiguous.length})</span>
          </summary>
          <ul className="grid gap-2 pt-3 text-sm">
            {ambiguous.map((row, index) => (
              <li key={`${row.codice_originale ?? 'riga'}-${index}`}>
                <strong>{row.codice_originale ?? 'Riga senza codice'}</strong>
                {row.pagina_pdf && <> · pagina {row.pagina_pdf}</>}
                {row.esito && <> · {row.esito}</>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {unassociatedBudget.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Righe di preventivo non associate <span>({unassociatedBudget.length})</span>
          </summary>
          <p className="pt-3 text-sm text-muted-foreground">
            Queste righe restano escluse dai confronti automatici.
          </p>
        </details>
      )}
    </div>
  );
}

function ArticleRow({ article }: { article: SenatoArticle }) {
  const suspended = article.associazione?.includes('sospesa') ?? false;
  const unassigned = article.associazione?.includes('non_individuata') ?? false;
  const canCompare =
    !suspended &&
    !unassigned &&
    article.previsione_definitiva_centesimi != null &&
    article.consuntivo_centesimi != null;
  const delta = canCompare
    ? article.consuntivo_centesimi! - article.previsione_definitiva_centesimi!
    : null;
  const percent = canCompare
    ? percentageDifference(article.consuntivo_centesimi!, article.previsione_definitiva_centesimi!)
    : null;
  return (
    <tr>
      <th scope="row">
        <span className="senato-code">{article.codice_rendiconto}</span>
        <span className="block">{article.denominazione}</span>
        {article.codice_preventivo && (
          <span className="senato-muted-line">Preventivo {article.codice_preventivo}</span>
        )}
      </th>
      <td>{euroFromCents(article.previsione_iniziale_centesimi)}</td>
      <td>{euroFromCents(article.previsione_definitiva_centesimi)}</td>
      <td>{euroFromCents(article.consuntivo_centesimi)}</td>
      <td>
        {canCompare ? (
          <>
            {euroDifferenceFromCents(delta!)}
            {percent ? <span className="senato-muted-line">{percent}</span> : null}
          </>
        ) : article.associazione ? (
          articleAssociationLabel(article.associazione)
        ) : (
          'Non calcolabile'
        )}
      </td>
      <td>
        <div className="grid justify-items-start gap-1">
          <ExternalSource source={article.fonte_preventivo}>Preventivo</ExternalSource>
          <ExternalSource source={article.fonte_rendiconto}>Rendiconto</ExternalSource>
        </div>
      </td>
    </tr>
  );
}

function SenatoReviewNotes({ payload }: { payload: SenatoDocument }) {
  const notes = getSenatoReviewNotes(payload);
  if (!payload.stato && notes.length === 0) return null;
  return (
    <section className="senato-review-note" aria-label="Stato e limiti della raccolta">
      {payload.stato && (
        <p>
          <strong>Stato della raccolta:</strong> {payload.stato.replaceAll('_', ' ')}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="list-disc space-y-1 ps-5">
          {notes.map((note, index) => (
            <li key={`${index}-${note}`}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SenatoDetailContent({ snapshot }: { snapshot: SenatoSnapshot }) {
  const payload = snapshot.payload;
  const expenses = payload.capitoli.spese.filter(
    (chapter) => chapter.tipo === 'spesa_corrente' || chapter.tipo === 'spesa_capitale',
  );
  const giro = payload.capitoli.spese.filter((chapter) => chapter.tipo === 'partita_di_giro');
  const other = payload.capitoli.spese.filter(
    (chapter) =>
      chapter.tipo !== 'partita_di_giro' &&
      chapter.tipo !== 'spesa_corrente' &&
      chapter.tipo !== 'spesa_capitale',
  );

  return (
    <div className="grid gap-5">
      <SenatoReviewNotes payload={payload} />
      <SenatoYearSummary snapshot={snapshot} />
      <section className="grid gap-4" aria-labelledby="senato-expenses">
        <div className="grid gap-1">
          <h2 id="senato-expenses" className="text-lg font-semibold">
            Capitoli e sottovoci
          </h2>
          <p className="text-sm text-muted-foreground">
            Espandi un capitolo per leggere la spiegazione e aprire la pagina di fonte. I valori
            assenti restano indicati come non disponibili.
          </p>
        </div>
        <ChapterTable title="Spese · titoli I–II" chapters={expenses} />
        <ChapterTable title="Altre voci di spesa" chapters={other} />
        <ChapterTable title="Partite di giro" chapters={giro} />
        <ChapterTable title="Entrate" chapters={payload.capitoli.entrate} />
      </section>
      <section className="grid gap-3" aria-labelledby="senato-articles">
        <div className="grid gap-1">
          <h2 id="senato-articles" className="text-lg font-semibold">
            Rendiconto per articolo
          </h2>
          <p className="text-sm text-muted-foreground">
            Le associazioni non dimostrate sono separate; non generano differenze automatiche.
          </p>
        </div>
        <ArticlesSection payload={payload} />
      </section>
      {payload.impegni_residui_al_2023 && (
        <section className="camera-budget-panel">
          <h2 className="font-semibold">
            Impegni e residui al{' '}
            {payload.impegni_residui_al_2023.data_riferimento ?? 'riferimento pubblicato'}
          </h2>
          {payload.impegni_residui_al_2023.limite && (
            <p className="text-sm text-muted-foreground">
              {payload.impegni_residui_al_2023.limite}
            </p>
          )}
          {payload.impegni_residui_al_2023.quadratura && (
            <p className="text-sm">Quadratura: {payload.impegni_residui_al_2023.quadratura}</p>
          )}
          {payload.impegni_residui_al_2023.verifica && (
            <p className="text-sm text-muted-foreground">
              {payload.impegni_residui_al_2023.verifica}
            </p>
          )}
          <ul className="divide-y divide-border">
            {payload.impegni_residui_al_2023.voci?.map((row, index) => (
              <li
                key={`${row.codice_originale ?? 'voce'}-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span>
                  <span className="senato-code">{row.codice_originale}</span> {row.descrizione}
                </span>
                <span className="font-medium tabular-nums">
                  {euroFromCents(row.importo_centesimi)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SnapshotHistory({
  entries,
  snapshots,
}: {
  entries: SenatoHistoryEntry[];
  snapshots: SenatoSnapshot[];
}) {
  if (entries.length === 0 && snapshots.length === 0) return null;
  const rows = new Map<number, SenatoHistoryEntry>();
  for (const entry of entries) rows.set(entry.referenceYear, entry);
  for (const snapshot of snapshots) rows.set(snapshot.referenceYear, snapshot);
  const orderedRows = [...rows.values()].sort((a, b) => a.referenceYear - b.referenceYear);
  const details = new Map(snapshots.map((snapshot) => [snapshot.referenceYear, snapshot]));
  return (
    <section className="grid gap-3" aria-labelledby="senato-snapshot-history">
      <div className="grid gap-1">
        <h2 id="senato-snapshot-history" className="text-lg font-semibold">
          Bilanci acquisiti
        </h2>
        <p className="text-sm text-muted-foreground">
          Preventivi iniziali, definitivi e consuntivi sono confrontati sui medesimi capitoli di
          spesa. Il dettaglio si apre solo per gli anni disponibili.
        </p>
      </div>
      <div className="senato-table-wrap">
        <table className="senato-table">
          <thead>
            <tr>
              <th scope="col">Esercizio</th>
              <th scope="col">Preventivo iniziale · I–II</th>
              <th scope="col">Preventivo definitivo · I–II</th>
              <th scope="col">Consuntivo · I–II</th>
              <th scope="col">Scostamento consuntivo / definitivo</th>
              <th scope="col">Anno precedente</th>
            </tr>
          </thead>
          <tbody>
            {orderedRows.map((entry) => {
              const snapshot = details.get(entry.referenceYear);
              const totals = snapshot ? getSenatoYearTotals(snapshot.payload) : null;
              const change =
                totals?.final == null || totals.actual == null
                  ? null
                  : {
                      amount: totals.actual - totals.final,
                      percent: percentageDifference(totals.actual, totals.final),
                    };
              const prior = details.get(entry.referenceYear - 1);
              const yearChange = prior && snapshot ? summarizeYearToYear(snapshot, prior) : null;
              return (
                <tr key={entry.id}>
                  <th scope="row">
                    {snapshot ? (
                      <Link
                        className="senato-year-link"
                        href={`/economia/senato/${entry.referenceYear}`}
                      >
                        {entry.referenceYear} <span aria-hidden="true">↗</span>
                      </Link>
                    ) : (
                      entry.referenceYear
                    )}
                    {!snapshot && (
                      <span className="senato-muted-line">Dettaglio non disponibile</span>
                    )}
                  </th>
                  <td>{euroFromCents(totals?.initial)}</td>
                  <td>{euroFromCents(totals?.final)}</td>
                  <td>{euroFromCents(totals?.actual)}</td>
                  <td>
                    {change ? (
                      <>
                        {euroDifferenceFromCents(change.amount)}
                        {change.percent ? (
                          <span className="senato-muted-line">{change.percent}</span>
                        ) : null}
                      </>
                    ) : (
                      'Non calcolabile'
                    )}
                  </td>
                  <td>
                    {yearChange ? (
                      <>
                        <span className="senato-muted-line">Consuntivo</span>
                        {euroDifferenceFromCents(yearChange.actual)}
                        {yearChange.actualPercent ? (
                          <span className="senato-muted-line">{yearChange.actualPercent}</span>
                        ) : null}
                        <span className="senato-muted-line">Previsione definitiva</span>
                        {euroDifferenceFromCents(yearChange.final)}
                        {yearChange.finalPercent ? (
                          <span className="senato-muted-line">{yearChange.finalPercent}</span>
                        ) : null}
                      </>
                    ) : (
                      'Non confrontabile'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AnnualSeries({
  document,
  snapshots,
}: {
  document: SenatoDocument;
  snapshots: SenatoSnapshot[];
}) {
  const series = document.serie_annuale;
  if (!series) return null;
  const consuntivi = [...(series.consuntivi ?? [])].sort((a, b) => a.esercizio - b.esercizio);
  const forecast = series.preventivo_2025;
  const values = consuntivi
    .map((row) => annualNetTotal(row))
    .filter((value): value is number => value !== null);
  if (forecast?.spese_nette_euro) {
    const parsedForecast = parseEuroAmount(forecast.spese_nette_euro);
    if (parsedForecast !== null) values.push(parsedForecast);
  }
  const max = Math.max(0, ...values);
  const detailYears = new Set(snapshots.map(({ referenceYear }) => referenceYear));
  const hasForecast2025Detail = Boolean(document.dettaglio_preventivo_2025);

  return (
    <section className="grid gap-3" aria-labelledby="senato-series-title">
      <div className="grid gap-1">
        <h2 id="senato-series-title" className="text-lg font-semibold">
          Serie storica del bilancio
        </h2>
        {series.metodo && <p className="text-sm text-muted-foreground">{series.metodo}</p>}
      </div>
      {consuntivi.length > 0 && (
        <figure className="camera-budget-panel senato-annual-series">
          <figcaption>
            <h3 className="font-semibold">Consuntivi, spese nette dei risparmi</h3>
            <p className="text-xs text-muted-foreground">
              Perimetro titoli I–II; le partite di giro sono descritte per ciascun esercizio.
            </p>
          </figcaption>
          <ol className="senato-series-bars">
            {consuntivi.map((row) => {
              const amount = annualNetTotal(row);
              const previous = consuntivi.find(
                (candidate) => candidate.esercizio === row.esercizio - 1,
              );
              const previousAmount = previous ? annualNetTotal(previous) : null;
              const comparable =
                amount !== null &&
                previousAmount !== null &&
                row.partite_di_giro_incluse != null &&
                previous?.partite_di_giro_incluse === row.partite_di_giro_incluse;
              const delta = comparable ? amount - previousAmount : null;
              return (
                <li key={row.esercizio} className="senato-series-item">
                  <div className="senato-series-value">
                    <span>
                      {detailYears.has(row.esercizio) ? (
                        <Link
                          className="senato-year-link"
                          href={`/economia/senato/${row.esercizio}`}
                        >
                          {row.esercizio} <span aria-hidden="true">↗</span>
                        </Link>
                      ) : (
                        row.esercizio
                      )}
                    </span>
                    <strong>
                      {formatEuroAmount(row.consuntivo_spese_titoli_I_II_netto_risparmi_euro)}
                    </strong>
                  </div>
                  <div className="senato-series-track" aria-hidden="true">
                    <span
                      style={{
                        width: amount == null || max === 0 ? '0%' : `${(amount / max) * 100}%`,
                      }}
                    />
                  </div>
                  {delta !== null && (
                    <span className="senato-series-delta">
                      {euro.format(delta)} · {percentageDifference(amount!, previousAmount!)} sul
                      precedente
                    </span>
                  )}
                  <span className="senato-series-note">
                    {row.partite_di_giro_incluse == null
                      ? 'Inclusione delle partite di giro non documentata.'
                      : row.partite_di_giro_incluse
                        ? 'Partite di giro incluse.'
                        : 'Partite di giro escluse.'}
                    {row.nota ? ` ${row.nota}` : ''}
                  </span>
                </li>
              );
            })}
            {forecast && (
              <li className="senato-series-item senato-series-forecast">
                <div className="senato-series-value">
                  <span>
                    {detailYears.has(2025) || hasForecast2025Detail ? (
                      <Link className="senato-year-link" href="/economia/senato/2025">
                        2025 · previsione
                      </Link>
                    ) : (
                      '2025 · previsione'
                    )}
                  </span>
                  <strong>{formatEuroAmount(forecast.spese_nette_euro)}</strong>
                </div>
                <div className="senato-series-track" aria-hidden="true">
                  <span
                    style={{
                      width:
                        !forecast.spese_nette_euro || max === 0
                          ? '0%'
                          : `${((parseEuroAmount(forecast.spese_nette_euro) ?? 0) / max) * 100}%`,
                    }}
                  />
                </div>
                <span className="senato-series-note">
                  Consuntivo non disponibile in questa serie. Preventivo lordo:{' '}
                  {formatEuroAmount(forecast.spese_lorde_euro)}.
                  {forecast.nota ? ` ${forecast.nota}` : ''}
                </span>
              </li>
            )}
          </ol>
        </figure>
      )}
      {consuntivi.length > 0 && (
        <details className="senato-disclosure">
          <summary>
            Tabella annuale e fonti <span>({consuntivi.length + (forecast ? 1 : 0)} righe)</span>
          </summary>
          <div className="senato-table-wrap mt-3">
            <table className="senato-table">
              <thead>
                <tr>
                  <th scope="col">Anno</th>
                  <th scope="col">Consuntivo netto risparmi</th>
                  <th scope="col">Consuntivo lordo risparmi</th>
                  <th scope="col">Risparmi nel lordo</th>
                  <th scope="col">Fonte</th>
                </tr>
              </thead>
              <tbody>
                {consuntivi.map((row) => (
                  <tr key={row.esercizio}>
                    <th scope="row">{row.esercizio}</th>
                    <td>
                      {formatEuroAmount(row.consuntivo_spese_titoli_I_II_netto_risparmi_euro)}
                    </td>
                    <td>
                      {formatEuroAmount(row.consuntivo_spese_titoli_I_II_lordo_risparmi_euro)}
                    </td>
                    <td>{formatEuroAmount(row.risparmi_inclusi_nel_lordo_euro)}</td>
                    <td>
                      <ExternalSource
                        source={{ url: row.fonte_url ?? '', pagina_pdf: row.pagina_pdf }}
                      >
                        Apri pagina
                      </ExternalSource>
                    </td>
                  </tr>
                ))}
                {forecast && (
                  <tr>
                    <th scope="row">
                      {detailYears.has(2025) || hasForecast2025Detail ? (
                        <Link className="senato-year-link" href="/economia/senato/2025">
                          2025 · previsione
                        </Link>
                      ) : (
                        '2025 · previsione'
                      )}
                    </th>
                    <td>{formatEuroAmount(forecast.spese_nette_euro)}</td>
                    <td>{formatEuroAmount(forecast.spese_lorde_euro)}</td>
                    <td>{formatEuroAmount(forecast.risparmi_previsti_euro)}</td>
                    <td>
                      <ExternalSource
                        source={{ url: forecast.fonte_url ?? '', pagina_pdf: forecast.pagina_pdf }}
                      >
                        Apri pagina
                      </ExternalSource>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {series.limiti && (
            <ul className="mt-3 list-disc space-y-1 ps-5 text-xs text-muted-foreground">
              {series.limiti.map((limit, index) => (
                <li key={`${index}-${limit}`}>{limit}</li>
              ))}
            </ul>
          )}
        </details>
      )}
    </section>
  );
}

function PersonnelSeries({ document }: { document: SenatoDocument }) {
  const data = document.serie_personale;
  const staff = data?.serie ?? [];
  const senatorData = document.serie_senatori;
  const senators = senatorData?.serie ?? [];
  return (
    <section className="grid gap-3" aria-labelledby="senato-people-title">
      <div className="grid gap-1">
        <h2 id="senato-people-title" className="text-lg font-semibold">
          Persone e Amministrazione
        </h2>
        <p className="text-sm text-muted-foreground">
          I conteggi del personale sono separati dai dati sui senatori e mantengono le date
          pubblicate.
        </p>
      </div>
      <div className="senato-people-grid">
        <article className="camera-budget-panel">
          <h3 className="font-semibold">Personale amministrativo</h3>
          {staff.length ? (
            <div className="senato-table-wrap">
              <table className="senato-table">
                <thead>
                  <tr>
                    <th scope="col">Anno</th>
                    <th scope="col">Data puntuale</th>
                    <th scope="col">Assistenti</th>
                    <th scope="col">Coadiutori</th>
                    <th scope="col">Segretari</th>
                    <th scope="col">Stenografi</th>
                    <th scope="col">Consiglieri</th>
                    <th scope="col">Totale pubblicato</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((row) => (
                    <tr key={row.anno}>
                      <th scope="row">{row.anno}</th>
                      <td>
                        {row.data_puntuale ? formatDate(row.data_puntuale) : 'Non pubblicata'}
                      </td>
                      <td>{row.assistenti ?? '—'}</td>
                      <td>{row.coadiutori ?? '—'}</td>
                      <td>{row.segretari ?? '—'}</td>
                      <td>{row.stenografi ?? '—'}</td>
                      <td>{row.consiglieri ?? '—'}</td>
                      <td>{row.totale_pubblicato ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Conteggi del personale non presenti in questa raccolta.
            </p>
          )}
          {data?.nota && <p className="text-xs text-muted-foreground">{data.nota}</p>}
          {data?.consultato_il && (
            <p className="text-xs text-muted-foreground">
              Consultato il {formatDate(data.consultato_il)}.
            </p>
          )}
          {data?.fonte_url && (
            <ExternalSource source={{ url: data.fonte_url }}>Fonte del personale</ExternalSource>
          )}
        </article>
        <article className="camera-budget-panel">
          <h3 className="font-semibold">Senatori</h3>
          {senators.length ? (
            <div className="senato-table-wrap">
              <table className="senato-table">
                <thead>
                  <tr>
                    <th scope="col">Anno</th>
                    <th scope="col">Data di riferimento</th>
                    <th scope="col">In carica</th>
                    <th scope="col">Senatori a vita inclusi</th>
                    <th scope="col">Altri senatori</th>
                  </tr>
                </thead>
                <tbody>
                  {senators.map((row) => (
                    <tr key={row.anno}>
                      <th scope="row">{row.anno}</th>
                      <td>{row.data ?? 'Non indicata'}</td>
                      <td>{row.in_carica_totale ?? '—'}</td>
                      <td>{row.senatori_a_vita_inclusi ?? '—'}</td>
                      <td>{row.altri_senatori ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Conteggio dei senatori non presente in questa raccolta.
            </p>
          )}
          {senatorData?.metodo && (
            <p className="text-xs text-muted-foreground">{senatorData.metodo}</p>
          )}
          {senatorData?.consultato_il && (
            <p className="text-xs text-muted-foreground">
              Consultato il {formatDate(senatorData.consultato_il)}.
            </p>
          )}
          {senatorData?.fonte && /^https?:\/\//i.test(senatorData.fonte) && (
            <ExternalSource source={{ url: senatorData.fonte }}>Fonte dei conteggi</ExternalSource>
          )}
          {senatorData?.limitazioni && (
            <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
              {senatorData.limitazioni.map((note, index) => (
                <li key={`${index}-${note}`}>{note}</li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}

export function SenatoOverviewContent({
  latest,
  history,
  years,
}: {
  latest: SenatoSnapshot;
  history: SenatoHistoryEntry[];
  years: SenatoSnapshot[];
}) {
  const payload = latest.payload;
  return (
    <div className="grid gap-5">
      <SenatoReviewNotes payload={payload} />
      <SenatoYearSummary snapshot={latest} />
      <SnapshotHistory entries={history} snapshots={years} />
      <AnnualSeries document={payload} snapshots={years} />
      <PersonnelSeries document={payload} />
      <section className="camera-budget-panel">
        <h2 className="font-semibold">Dettaglio dell’ultima acquisizione</h2>
        <p className="text-sm text-muted-foreground">
          Apri il dettaglio annuale per consultare i capitoli, le sottovoci e le associazioni
          mantenute in sospeso.
        </p>
        <Link className="senato-primary-link" href={`/economia/senato/${latest.referenceYear}`}>
          Bilancio {latest.referenceYear} <span aria-hidden="true">→</span>
        </Link>
      </section>
    </div>
  );
}

export function SenatoForecast2025Content({ snapshot }: { snapshot: SenatoSnapshot }) {
  const detail = snapshot.payload.dettaglio_preventivo_2025;
  if (!detail) return null;
  return (
    <div className="grid gap-5">
      <section className="senato-forecast-banner" aria-label="Perimetro della scheda">
        <strong>Solo previsione</strong>
        <span>
          Il documento riguarda il preventivo iniziale 2025. Consuntivo e pagamenti non sono
          disponibili in questa scheda.
        </span>
      </section>
      {detail.controlli && (
        <section className="senato-totals-grid" aria-label="Riepilogo del preventivo 2025">
          <TotalTextCard
            label="Spese nette previste"
            value={detail.controlli.spese_nette_euro}
            note="Al netto dei risparmi indicati nel documento."
          />
          <TotalTextCard
            label="Spese lorde previste"
            value={detail.controlli.spese_lorde_euro}
            note="Importo lordo prima dei risparmi."
          />
          <TotalTextCard
            label="Risparmi previsti"
            value={detail.controlli.risparmi_euro}
            note="Voce distinta del preventivo."
          />
        </section>
      )}
      <section className="grid gap-3" aria-labelledby="senato-2025-articles">
        <div>
          <h2 id="senato-2025-articles" className="text-lg font-semibold">
            Articoli del preventivo iniziale
          </h2>
          <p className="text-sm text-muted-foreground">
            Importi in euro come riportati nel documento, con collegamento alla pagina di fonte.
          </p>
        </div>
        <div className="senato-table-wrap">
          <table className="senato-table">
            <thead>
              <tr>
                <th scope="col">Codice</th>
                <th scope="col">Denominazione</th>
                <th scope="col">Previsione iniziale</th>
                <th scope="col">Fonte</th>
              </tr>
            </thead>
            <tbody>
              {(detail.articoli ?? []).map((article, index) => (
                <tr key={`${article.codice}-${index}`}>
                  <th scope="row">
                    <span className="senato-code">{article.codice}</span>
                  </th>
                  <td>{article.denominazione}</td>
                  <td>{formatEuroAmount(article.previsione_iniziale_euro)}</td>
                  <td>
                    <ExternalSource
                      source={{
                        url: article.fonte_url ?? detail.fonte_url ?? '',
                        pagina_pdf: article.pagina_pdf,
                      }}
                    >
                      Pagina {article.pagina_pdf ?? 'documento'}
                    </ExternalSource>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {detail.quadrature && (
        <details className="senato-disclosure">
          <summary>
            Quadrature dei capitoli <span>({detail.quadrature.length})</span>
          </summary>
          <div className="senato-table-wrap mt-3">
            <table className="senato-table">
              <thead>
                <tr>
                  <th scope="col">Direzione</th>
                  <th scope="col">Capitolo</th>
                  <th scope="col">Somma articoli</th>
                  <th scope="col">Totale documento</th>
                  <th scope="col">Esito</th>
                </tr>
              </thead>
              <tbody>
                {detail.quadrature.map((row, index) => (
                  <tr key={`${row.direzione}-${row.capitolo}-${index}`}>
                    <th scope="row">{row.direzione ?? '—'}</th>
                    <td>{row.capitolo ?? '—'}</td>
                    <td>{formatEuroAmount(row.somma_euro)}</td>
                    <td>{formatEuroAmount(row.totale_documento_euro)}</td>
                    <td>{row.esito ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {detail.limiti && (
        <section className="senato-review-note">
          <h2 className="font-semibold">Limiti documentati</h2>
          <ul className="list-disc space-y-1 ps-5">
            {detail.limiti.map((note, index) => (
              <li key={`${index}-${note}`}>{note}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="camera-budget-panel">
        <h2 className="font-semibold">Fonte del preventivo</h2>
        {detail.documento && <p className="text-sm">{detail.documento}</p>}
        {detail.fonte_url && (
          <ExternalSource source={{ url: detail.fonte_url }}>
            Apri documento ufficiale
          </ExternalSource>
        )}
        {detail.riuso?.stato && (
          <p className="text-sm text-muted-foreground">
            Riuso: {detail.riuso.stato.replaceAll('_', ' ')}
          </p>
        )}
        {detail.stato && (
          <p className="text-sm text-muted-foreground">
            Stato: {detail.stato.replaceAll('_', ' ')}
          </p>
        )}
      </section>
    </div>
  );
}

function TotalTextCard({
  label,
  value,
  note,
}: {
  label: string;
  value?: string | null;
  note: string;
}) {
  return (
    <article className="senato-total-card">
      <h3>{label}</h3>
      <p className="senato-total-value">{formatEuroAmount(value)}</p>
      <p className="senato-total-note">{note}</p>
    </article>
  );
}

export function SenatoHeader({
  snapshot,
  title,
  description,
  backHref,
}: {
  snapshot: SenatoSnapshot;
  title: string;
  description: string;
  backHref?: string;
}) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="camera-budget-heading">
        {backHref && (
          <Link href={backHref} className="text-sm underline underline-offset-4">
            ← Storico Senato
          </Link>
        )}
        <h1>{title}</h1>
        <p>{description}</p>
        <p>
          Importato il <time dateTime={snapshot.importedAt}>{formatDate(snapshot.importedAt)}</time>{' '}
          · riferimento {snapshot.referenceYear}.
        </p>
      </div>
      <span className="senato-content-hash" title={`SHA-256 ${snapshot.contentSha256}`}>
        Fonte acquisita
      </span>
    </header>
  );
}
