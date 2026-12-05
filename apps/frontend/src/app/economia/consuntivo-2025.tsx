import type { BudgetYear, CameraSnapshot } from './camera-data';
import { ClosedBudgetDetails, ClosedChaptersComparison } from './budget-comparison';
import type { ReactNode } from 'react';
import explanations from './camera-spiegazioni.json';
import { change, money } from './amounts';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { ExplanationTooltip } from './explanation-tooltip';

const titles = ['I', 'II', 'III', 'IV'] as const;
type Comparison = CameraSnapshot['comparison'];
type Chapter = Comparison['capitoli'][number];
type Explanation = { breve: string; dettaglio: string };
const copy: Record<string, { breve: string; sottovoci: Record<string, Explanation> }> =
  explanations;

const measures = [
  [
    'stanziamento_definitivo',
    'Stanziamento definitivo',
    'Somme autorizzate dopo le variazioni dell’anno',
    'È lo stanziamento iniziale dopo le variazioni approvate durante l’anno.',
  ],
  [
    'pagamenti_competenza',
    'Pagamenti per impegni dell’anno',
    'Uscite per spese impegnate nell’anno',
    'Somme pagate durante l’anno per obblighi di spesa assunti nello stesso esercizio.',
  ],
  [
    'pagamenti_residui',
    'Pagamenti per impegni di anni precedenti',
    'Uscite per spese già impegnate',
    'Somme pagate nell’anno a fronte di obblighi registrati prima dell’inizio dell’esercizio.',
  ],
  [
    'pagamenti_totali',
    'Pagamenti totali',
    'Somme uscite nell’anno',
    'Somma dei pagamenti per impegni dell’anno e di quelli per impegni di anni precedenti.',
  ],
] as const;

function ExplainedLabel({ label, breve, dettaglio }: Explanation & { label: string }) {
  return (
    <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1">
        <span className="block">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{breve}</span>
      </div>
      <ExplanationTooltip label={label} text={dettaglio} />
    </div>
  );
}

function ChapterTitle({ code, label, known }: { code: string; label: string; known?: Chapter }) {
  const description = copy[code];
  return (
    <div className="flex items-start gap-1">
      <ChapterDisclosure>
        <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-muted-foreground group-open:rotate-90"
          >
            ›
          </span>
          <span className="mt-0.5 shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
            {code}
          </span>
          <span className="min-w-0">
            <span className="block wrap-break-word font-medium">{label}</span>
            <span className="block text-xs text-muted-foreground">
              {description ? `${description.breve} · ` : ''}Impegni del capitolo
            </span>
          </span>
        </summary>
      </ChapterDisclosure>
      {known && <ExplanationTooltip label={label} text={known.spiegazione} />}
    </div>
  );
}

const euros = (cents?: number | null) => (cents == null ? null : cents / 100);

function publishedMeasures(entry?: BudgetYear) {
  if (!entry?.consuntivo) return [null, null, null, null];
  const giro = Object.values(entry.capitoli).reduce(
    (totals, chapter) => {
      const row = chapter?.consuntivo;
      if (row?.titolo === 'IV') {
        totals.impegni += row.impegni;
        totals.pagato += row.pagato;
      }
      return totals;
    },
    { impegni: 0, pagato: 0 },
  );
  const pagamentiComplessivi =
    entry.chiusura?.pagamentiComplessivi ?? entry.consuntivo.pagato + giro.pagato;
  return [
    euros(entry.consuntivo.impegni),
    euros(giro.impegni),
    euros(pagamentiComplessivi),
    euros(pagamentiComplessivi - entry.consuntivo.pagato),
  ];
}

const detailedYear = (year?: number) => (year === 2024 ? '2024' : year === 2025 ? '2025' : null);
const metricLabels = [
  'Impegni dei titoli I–III',
  'Impegni delle partite di giro',
  'Pagamenti complessivi (incluse partite di giro)',
];
const actualRow = (entry: BudgetYear | undefined, code: string) =>
  entry?.capitoli[code]?.consuntivo;

export function CameraClosedBudget({
  entry,
  previous,
  data,
  annual,
}: {
  entry: BudgetYear;
  previous?: BudgetYear;
  data: Comparison;
  annual: ReactNode;
}) {
  const { anno: year } = entry;
  const beforeYear = year - 1;
  const currentDetailYear = detailedYear(year);
  const previousDetailYear = detailedYear(previous?.anno);
  const beforeMeasures = publishedMeasures(previous);
  const afterMeasures = publishedMeasures(entry);
  const knownChapters = new Map(data.capitoli.map((chapter) => [chapter.codice, chapter]));
  const codes = [
    ...new Set([...Object.keys(entry.capitoli), ...Object.keys(previous?.capitoli ?? {})]),
  ].sort();
  const chapters = codes.flatMap((code) => {
    const before = actualRow(previous, code);
    const after = actualRow(entry, code);
    const record = after ?? before;
    if (!record) return [];
    const known = knownChapters.get(code);
    const left = previousDetailYear ? known?.[previousDetailYear] : null;
    const right = currentDetailYear ? known?.[currentDetailYear] : null;
    const label = right || left ? (known?.nome ?? record.nome) : record.nome;
    return [{ code, known, label, title: record.titolo, before, after, left, right }];
  });
  const title = `Impegni dei consuntivi ${beforeYear} e ${year}`;

  return (
    <ClosedBudgetDetails
      year={year}
      previousYear={previous?.anno}
      metrics={metricLabels.map((label, index) => ({
        label,
        before: beforeMeasures[index] ?? null,
        after: afterMeasures[index] ?? null,
      }))}
      chapters={chapters
        .filter(({ title }) => title !== 'IV')
        .map(({ code, label, before, after }) => ({
          anchor: `capitolo-${code}`,
          label: copy[code]?.breve ?? label,
          before: euros(before?.impegni),
          after: euros(after?.impegni),
        }))}
      measure="negli impegni dei titoli I–III"
      note={
        afterMeasures[3] != null && (
          <>
            I pagamenti complessivi includono <strong>{money(afterMeasures[3])}</strong> di partite
            di giro. La card «Entrate e spese» mostra i pagamenti propri della Camera, al netto di
            questi flussi.
          </>
        )
      }
      annual={annual}
      comparison={
        <ClosedChaptersComparison title={title}>
          <p className="text-sm text-muted-foreground">
            La riga del capitolo mostra gli impegni, cioè gli obblighi di spesa registrati
            nell’anno. Apri un capitolo per leggere i pagamenti totali e consultare le fonti.
            {!previous &&
              ` Il dettaglio per capitolo del ${beforeYear} non è disponibile nella serie.`}
          </p>
          <ChapterGrid
            year={year}
            groupPrefix="titolo"
            caption={title}
            beforeLabel={String(beforeYear)}
            afterLabel={String(year)}
            requireCompleteGroup
            showComparableSubtotal
            groups={titles.map((id) => ({
              id,
              label: data.titoli[id],
              rows: chapters
                .filter(({ title }) => title === id)
                .map(({ code, label, known, before, after, left, right }) => {
                  const subitems = (known?.sottovoci ?? []).flatMap((item) => {
                    const before =
                      left && previousDetailYear ? item[previousDetailYear]?.impegni : null;
                    const after =
                      right && currentDetailYear ? item[currentDetailYear]?.impegni : null;
                    if (before == null && after == null) return [];
                    const explanation = copy[code]?.sottovoci[item.nome];
                    return [
                      {
                        name: item.nome,
                        before: before ?? null,
                        after: after ?? null,
                        description: explanation ? (
                          <ExplainedLabel label={item.nome} {...explanation} />
                        ) : (
                          item.nome
                        ),
                      },
                    ];
                  });
                  const rows = measures.flatMap(([key, label, breve, dettaglio]) => {
                    const leftValue =
                      left?.[key] ?? (key === 'pagamenti_totali' ? euros(before?.pagato) : null);
                    const rightValue =
                      right?.[key] ?? (key === 'pagamenti_totali' ? euros(after?.pagato) : null);
                    if (leftValue == null && rightValue == null) return [];
                    return [
                      ...(key === 'stanziamento_definitivo'
                        ? [{ heading: 'Budget definitivo · stanziamento dopo le variazioni' }]
                        : []),
                      ...(key === (left || right ? 'pagamenti_competenza' : 'pagamenti_totali')
                        ? [
                            {
                              heading:
                                'Pagamenti effettivi · impegni dell’anno + impegni degli anni precedenti',
                            },
                          ]
                        : []),
                      {
                        name: label,
                        total: key === 'pagamenti_totali',
                        before: leftValue,
                        after: rightValue,
                        description: (
                          <ExplainedLabel label={label} breve={breve} dettaglio={dettaglio} />
                        ),
                      },
                    ];
                  });
                  return {
                    code,
                    anchor: `capitolo-${code}`,
                    label,
                    comparisonUnavailable:
                      year === 2022 && code === '4005' && before && after
                        ? 'Dal 2022 include un altro organo oltre all’Ufficio parlamentare di bilancio.'
                        : undefined,
                    before: euros(before?.impegni),
                    after: euros(after?.impegni),
                    breakdown: {
                      label: 'Dettaglio del capitolo',
                      items: [
                        ...(subitems.length
                          ? [{ heading: 'Ripartizione degli impegni del capitolo' }]
                          : []),
                        ...subitems,
                        ...rows,
                      ],
                    },
                    content: <ChapterTitle code={code} label={label} known={known} />,
                    expandedContent: (
                      <div className="grid gap-3 p-2">
                        {data.scostamenti_sottovoci
                          .filter(
                            (entry) =>
                              entry.capitolo === code &&
                              [beforeYear, year].includes(Number(entry.anno)),
                          )
                          .map((entry) => (
                            <p key={entry.anno} className="text-xs text-muted-foreground">
                              Nel {entry.anno} la somma delle sottovoci differisce dagli impegni del
                              capitolo di {change(entry.somma_sottovoci_meno_impegni_capitolo)}. Gli
                              importi sono quelli pubblicati.
                            </p>
                          ))}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                          {[
                            { entry: previous, row: before, detail: left },
                            { entry, row: after, detail: right },
                          ].map(({ entry, row, detail }) => {
                            if (!entry) return null;
                            const page = detail?.pagina_pdf_importi ?? row?.pagina;
                            if (!entry.fonteConsuntivo || !page) {
                              return (
                                <span key={entry.anno}>Capitolo assente nel {entry.anno}</span>
                              );
                            }
                            return (
                              <a
                                key={entry.anno}
                                className="underline underline-offset-2"
                                href={`${entry.fonteConsuntivo}#page=${page}`}
                              >
                                Consuntivo {entry.anno}, pag. {page}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    ),
                  };
                }),
            }))}
          />
        </ClosedChaptersComparison>
      }
    />
  );
}
