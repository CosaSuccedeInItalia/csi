import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import { ExplanationTooltip } from './explanation-tooltip';
import { QuirinaleSourceLink } from './quirinale-guide';
import type {
  QuirinaleChapter,
  QuirinaleOutsideChapterItem,
  QuirinaleSource,
} from './quirinale-contract';

const accountingColumns = [
  { key: 'competence', label: 'Competenza' },
  { key: 'cash', label: 'Cassa' },
  { key: 'residual', label: 'Residui' },
];

function amount(value: number | null) {
  return value === null ? null : value / 100;
}

function sourceDetails(source: QuirinaleSource, description?: string) {
  return (
    <div className="grid gap-1 text-sm">
      {description && <p className="text-muted-foreground">{description}</p>}
      <p>
        <QuirinaleSourceLink source={source}>Apri la fonte della voce</QuirinaleSourceLink>
      </p>
    </div>
  );
}

const titleNames: Record<QuirinaleChapter['direction'], Record<number, string>> = {
  spese: {
    1: 'Spese correnti',
    2: 'Spese in conto capitale',
    3: 'Partite di giro · Spese',
    4: 'Anticipazione di fondi',
  },
  entrate: {
    1: 'Trasferimenti dello Stato',
    2: 'Entrate integrative',
    3: 'Partite di giro · Entrate',
    4: 'Restituzione di fondi',
  },
};
const titleBadges: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };

export function quirinaleChapterGroup({ direction, titleNumber }: QuirinaleChapter) {
  const label = direction === 'spese' ? 'Spese' : 'Entrate';
  return {
    id: `${direction}-title-${titleNumber ?? 'other'}`,
    label:
      titleNumber === null
        ? `${label} · Altri capitoli`
        : (titleNames[direction][titleNumber] ?? `${label} · Titolo ${titleNumber}`),
    badge: titleNumber === null ? undefined : (titleBadges[titleNumber] ?? String(titleNumber)),
  };
}

function chapterRow(chapter: QuirinaleChapter, year: number, index: number) {
  const name = chapter.shortTitle.trim() || 'Capitolo senza denominazione nella fonte';
  const searchableLabel = `${chapter.code} ${name} ${chapter.title} ${chapter.description}`;
  const rowCode = `${chapter.direction}-${chapter.code}`;
  const slug = chapter.code.replace(/[^a-zA-Z0-9_-]+/g, '-') || 'senza-codice';
  return {
    code: rowCode,
    label: searchableLabel,
    anchor: `quirinale-${year}-${chapter.direction}-${slug}-${index}`,
    before: null,
    after: null,
    accountingValues: {
      competence: amount(chapter.plannedAccrualCents),
      cash: amount(chapter.plannedCashCents),
      residual: amount(chapter.plannedResidualCents),
    },
    content: (
      <div className="flex min-w-0 items-start gap-1">
        <ChapterDisclosure>
          <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-muted-foreground group-open:rotate-90"
            >
              ›
            </span>
            <span className="mt-0.5 shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
              {chapter.code}
            </span>
            <span className="min-w-0 wrap-break-word font-medium">{name}</span>
          </summary>
        </ChapterDisclosure>
        {chapter.description && <ExplanationTooltip label={name} text={chapter.description} />}
      </div>
    ),
    expandedContent: (
      <div className="grid gap-3">
        {chapter.categoryNumber !== null && (
          <p className="text-xs text-muted-foreground">Categoria {chapter.categoryNumber}</p>
        )}
        {sourceDetails(chapter.source, chapter.description)}
        {chapter.subitems.length === 0 && (
          <p className="text-sm text-muted-foreground">Sottovoci non disponibili.</p>
        )}
      </div>
    ),
    ...(chapter.subitems.length > 0
      ? {
          breakdown: {
            label: 'Importi documentati delle sottovoci',
            items: chapter.subitems.map((subitem, subIndex) => ({
              key: `${rowCode}-subitem-${subIndex}`,
              name: subitem.title.trim() || 'Sottovoce senza denominazione nella fonte',
              values: {
                competence: amount(subitem.plannedAccrualCents),
                cash: amount(subitem.plannedCashCents),
                residual: amount(subitem.plannedResidualCents),
              },
              description: (
                <div className="grid gap-1">
                  <span>{subitem.title.trim() || 'Sottovoce senza denominazione nella fonte'}</span>
                  {subitem.evidence && subitem.evidence !== 'fonte_istituzionale' && (
                    <span className="text-xs text-muted-foreground">
                      Evidenza della sottovoce: {subitem.evidence}
                      {/(?:MEF|trasferiment)/i.test(subitem.evidence) &&
                        ' · Questa evidenza non rappresenta pagamenti interni per capitolo.'}
                    </span>
                  )}
                  <QuirinaleSourceLink source={subitem.source}>
                    Fonte della sottovoce
                  </QuirinaleSourceLink>
                </div>
              ),
            })),
          },
        }
      : {}),
  };
}

function outsideRow(
  item: QuirinaleOutsideChapterItem,
  direction: 'entrate' | 'spese',
  index: number,
) {
  const label = item.title.trim() || 'Posta senza denominazione nella fonte';
  const code = `outside-${direction}-${index}`;
  return {
    code,
    label,
    anchor: `quirinale-${direction}-${code}`,
    before: null,
    after: null,
    accountingValues: {
      competence: amount(item.amountCents),
      cash: amount(item.plannedCashCents ?? null),
      residual: amount(item.plannedResidualCents ?? null),
    },
    content: (
      <ChapterDisclosure>
        <summary className="flex cursor-pointer items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
          <span className="shrink-0 rounded border border-border px-1 text-xs">Fuori capitolo</span>
          <span>{label}</span>
        </summary>
      </ChapterDisclosure>
    ),
    expandedContent: sourceDetails(
      item.source,
      'Posta documentata al di fuori della codifica per capitolo.',
    ),
  };
}

export function QuirinaleChapterGrid({
  year,
  chapters,
  outsideChapterItems = [],
}: {
  year: number;
  chapters: QuirinaleChapter[];
  outsideChapterItems?: QuirinaleOutsideChapterItem[];
}) {
  const directions = ['spese', 'entrate'] as const;
  return (
    <section className="grid gap-6" aria-label={`Dettaglio preventivo Quirinale ${year}`}>
      {directions.map((direction) => {
        const records = chapters.filter((chapter) => chapter.direction === direction);
        const grouped = new Map<string, QuirinaleChapter[]>();
        for (const chapter of records) {
          const { id } = quirinaleChapterGroup(chapter);
          grouped.set(id, [...(grouped.get(id) ?? []), chapter]);
        }
        const groups = [...grouped.values()].map((rows) => ({
          ...quirinaleChapterGroup(rows[0]!),
          income: direction === 'entrate',
          rows: rows.map((chapter, index) => chapterRow(chapter, year, index)),
        }));
        const outside = outsideChapterItems.filter((item) => item.direction === direction);
        if (outside.length > 0) {
          groups.push({
            id: `${direction}-outside-items`,
            label: `${direction === 'spese' ? 'Spese' : 'Entrate'} · Poste documentate fuori capitolo`,
            badge: 'Extra',
            income: direction === 'entrate',
            rows: outside.map((item, index) => outsideRow(item, direction, index)),
          });
        }

        const title = direction === 'spese' ? 'Spese previste' : 'Entrate previste';
        return (
          <section
            key={direction}
            className="grid gap-3"
            aria-labelledby={`quirinale-${direction}`}
          >
            <div className="grid gap-1">
              <h2 id={`quirinale-${direction}`} className="text-lg font-semibold">
                {title} per capitolo
              </h2>
              <p className="text-sm text-muted-foreground">
                Competenza, cassa e residui per ogni voce e sottovoce. Il consuntivo interno e i
                pagamenti non sono disponibili; le poste fuori capitolo sono mantenute in un gruppo
                separato.
              </p>
            </div>
            <ChapterGrid
              groups={groups}
              year={year}
              beforeLabel="Riferimento"
              afterLabel="Importo"
              accountingColumns={accountingColumns}
              groupPrefix={`quirinale-${year}-${direction}`}
              caption={`${title} Quirinale ${year} per capitolo, competenza, cassa e residui`}
            />
          </section>
        );
      })}
    </section>
  );
}
