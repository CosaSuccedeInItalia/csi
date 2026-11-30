import type { CameraSnapshot } from './camera-data';
import explanations from './camera-spiegazioni.json';
import { change, money } from './amounts';
import { AnnualVariation } from './annual-variation';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { ExplanationTooltip } from './explanation-tooltip';

const toCents = (value?: number | null) => (value == null ? null : Math.round(value * 100));

const years = ['2024', '2025'] as const;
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
    'Risorse disponibili a fine anno',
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

function ChapterTitle({ chapter }: { chapter: Chapter }) {
  const description = copy[chapter.codice];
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
            {chapter.codice}
          </span>
          <span className="min-w-0">
            <span className="block wrap-break-word font-medium">{chapter.nome}</span>
            <span className="block text-xs text-muted-foreground">
              {description.breve} · Impegni del capitolo
            </span>
          </span>
        </summary>
      </ChapterDisclosure>
      <ExplanationTooltip label={chapter.nome} text={chapter.spiegazione} />
    </div>
  );
}

function ChapterDetails({ chapter, data }: { chapter: Chapter; data: Comparison }) {
  const anomalies = data.scostamenti_sottovoci.filter((entry) => entry.capitolo === chapter.codice);

  return (
    <div className="grid gap-3 p-2">
      {anomalies.map((entry) => (
        <p key={entry.anno} className="text-xs text-muted-foreground">
          Nel {entry.anno} la somma delle sottovoci differisce dagli impegni del capitolo di{' '}
          {change(entry.somma_sottovoci_meno_impegni_capitolo)}. Gli importi sono quelli pubblicati.
        </p>
      ))}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {years.map((year) => {
          const record = chapter[year];
          if (!record) return <span key={year}>Capitolo assente nel {year}</span>;
          return (
            <a
              key={year}
              className="underline underline-offset-2"
              href={`${data.fonti[year].url}#page=${record.pagina_pdf_importi}`}
            >
              Consuntivo {year}, pag. {record.pagina_pdf_importi}
            </a>
          );
        })}
      </div>
    </div>
  );
}

export function Consuntivo2025Summary({ data }: { data: Comparison }) {
  const totals = data.totali_verificati;
  const comparable = data.capitoli
    .filter((chapter) => chapter.titolo !== 'IV' && chapter.confronto)
    .sort((a, b) => (b.confronto?.delta_impegni ?? 0) - (a.confronto?.delta_impegni ?? 0));
  const byPercentageMagnitude = (a: Chapter, b: Chapter) => {
    const magnitude = (chapter: Chapter) => {
      const base = chapter['2024']?.impegni;
      return base ? Math.abs((chapter.confronto?.delta_impegni ?? 0) / base) : -1;
    };
    return magnitude(b) - magnitude(a);
  };
  const largestChanges = [
    {
      title: 'Maggiore aumento',
      rows: comparable
        .filter((c) => (c.confronto?.delta_impegni ?? 0) > 0)
        .slice(0, 3)
        .sort(byPercentageMagnitude),
    },
    {
      title: 'Maggiore calo',
      rows: comparable
        .filter((c) => (c.confronto?.delta_impegni ?? 0) < 0)
        .slice(-3)
        .sort(byPercentageMagnitude),
    },
  ];
  const highlights = [
    ['Impegni dei titoli I–III', 'impegni_titoli_I_II_III'],
    ['Impegni delle partite di giro', 'impegni_partite_di_giro'],
    ['Pagamenti complessivi', 'pagamenti_totali'],
  ] as const;

  return (
    <div className="flowly-overview">
      <section aria-label="Riepilogo delle spese" className="grid gap-3 md:grid-cols-3">
        {highlights.map(([label, key]) => (
          <article key={key} className="flowly-overview-panel min-w-0">
            <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
            <p className="mt-1 text-xl font-semibold tabular-nums">{money(totals['2025'][key])}</p>
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              2024 {money(totals['2024'][key])}
            </p>
            <div className="mt-2">
              <AnnualVariation
                year={2025}
                label={label}
                previous={toCents(totals['2024'][key])}
                current={toCents(totals['2025'][key])}
              />
            </div>
          </article>
        ))}
      </section>

      <section aria-labelledby="camera-largest-changes" className="grid gap-3">
        <div>
          <h2 id="camera-largest-changes" className="text-lg font-semibold">
            Le variazioni più grandi
          </h2>
          <p className="text-sm text-muted-foreground">
            Maggiori scostamenti in euro negli impegni dei titoli I–III, mostrati in ordine di
            variazione percentuale.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {largestChanges.map(({ title, rows }) => (
            <article key={title} className="flowly-overview-panel min-w-0">
              <h3 className="text-sm font-semibold">{title}</h3>
              <ul className="mt-2 divide-y divide-border">
                {rows.map((chapter) => (
                  <li
                    key={chapter.codice}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <a
                      className="text-sm underline decoration-border underline-offset-4 hover:decoration-current"
                      href={`#capitolo-${chapter.codice}`}
                    >
                      {copy[chapter.codice].breve}
                    </a>
                    <AnnualVariation
                      year={2025}
                      label={chapter.nome}
                      previous={toCents(chapter['2024']?.impegni)}
                      current={toCents(chapter['2025']?.impegni)}
                    />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export function Consuntivo2025({ data }: { data: Comparison }) {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        La riga del capitolo mostra gli impegni, cioè gli obblighi di spesa registrati nell’anno.
        Per sapere quanto è stato speso, apri il capitolo e leggi Pagamenti totali.
      </p>
      <ChapterGrid
        year={2025}
        groupPrefix="titolo"
        caption="Impegni per capitolo nei consuntivi 2024 e 2025"
        beforeLabel="2024"
        afterLabel="2025"
        groups={titles.map((title) => ({
          id: title,
          label: data.titoli[title],
          rows: data.capitoli
            .filter((chapter) => chapter.titolo === title)
            .map((chapter) => ({
              code: chapter.codice,
              anchor: `capitolo-${chapter.codice}`,
              label: chapter.nome,
              before: chapter['2024']?.impegni ?? null,
              after: chapter['2025']?.impegni ?? null,
              breakdown: {
                label: 'Dettaglio del capitolo',
                items: [
                  ...(chapter.sottovoci.length
                    ? [{ heading: 'Ripartizione degli impegni del capitolo' }]
                    : []),
                  ...chapter.sottovoci.map((item) => ({
                    name: item.nome,
                    before: item['2024']?.impegni ?? null,
                    after: item['2025']?.impegni ?? null,
                    description: (
                      <ExplainedLabel
                        label={item.nome}
                        {...copy[chapter.codice].sottovoci[item.nome]}
                      />
                    ),
                  })),
                  ...measures.flatMap(([key, label, breve, dettaglio]) => [
                    ...(key === 'stanziamento_definitivo'
                      ? [{ heading: 'Budget definitivo · risorse disponibili a fine anno' }]
                      : []),
                    ...(key === 'pagamenti_competenza'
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
                      before: chapter['2024']?.[key] ?? null,
                      after: chapter['2025']?.[key] ?? null,
                      description: (
                        <ExplainedLabel label={label} breve={breve} dettaglio={dettaglio} />
                      ),
                    },
                  ]),
                ],
              },
              content: <ChapterTitle chapter={chapter} />,
              expandedContent: <ChapterDetails chapter={chapter} data={data} />,
            })),
        }))}
      />
    </div>
  );
}
