import { money } from './amounts';
import { ChapterDisclosure } from './chapter-grid';
import { ExplanationTooltip } from './explanation-tooltip';
import { QuirinaleSourceLink } from './quirinale-guide';
import { StandardBudgetChapters } from './standard-budget-chapters';
import type {
  QuirinaleChapter,
  QuirinaleOutsideChapterItem,
  QuirinaleSource,
} from './quirinale-contract';

function amount(value: number | null) {
  return value === null ? null : value / 100;
}

function OtherMeasures({
  competence,
  residual,
}: {
  competence: number | null;
  residual: number | null;
}) {
  return (
    <span className="text-xs text-muted-foreground">
      Competenza prevista {money(amount(competence))} · Residui previsti {money(amount(residual))}
    </span>
  );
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
    before: amount(chapter.plannedCashCents),
    after: null,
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
        {chapter.cashSource && (
          <QuirinaleSourceLink source={chapter.cashSource}>
            Fonte di cassa e residui
          </QuirinaleSourceLink>
        )}
        <OtherMeasures
          competence={chapter.plannedAccrualCents}
          residual={chapter.plannedResidualCents}
        />
        {chapter.subitems.length === 0 && (
          <p className="text-sm text-muted-foreground">Sottovoci non disponibili.</p>
        )}
      </div>
    ),
    ...(chapter.subitems.length > 0
      ? {
          breakdown: {
            label: 'Importi documentati delle sottovoci',
            items: chapter.subitems.map((subitem) => ({
              name: subitem.title.trim() || 'Sottovoce senza denominazione nella fonte',
              before: amount(subitem.plannedCashCents),
              after: null,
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
                  {subitem.cashSource && (
                    <QuirinaleSourceLink source={subitem.cashSource}>
                      Fonte di cassa della sottovoce
                    </QuirinaleSourceLink>
                  )}
                  <OtherMeasures
                    competence={subitem.plannedAccrualCents}
                    residual={subitem.plannedResidualCents}
                  />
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
    before: amount(item.plannedCashCents ?? null),
    after: null,
    content: (
      <ChapterDisclosure>
        <summary className="flex cursor-pointer items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
          <span className="shrink-0 rounded border border-border px-1 text-xs">Fuori capitolo</span>
          <span>{label}</span>
        </summary>
      </ChapterDisclosure>
    ),
    expandedContent: (
      <>
        {sourceDetails(item.source, 'Posta documentata al di fuori della codifica per capitolo.')}
        <OtherMeasures competence={item.amountCents} residual={item.plannedResidualCents ?? null} />
      </>
    ),
  };
}

export function QuirinaleChapterGrid({
  direction,
  year,
  chapters,
  outsideChapterItems = [],
  publishedTitles,
}: {
  direction: 'spese' | 'entrate';
  year: number;
  chapters: QuirinaleChapter[];
  outsideChapterItems?: QuirinaleOutsideChapterItem[];
  publishedTitles?: { I: number; II: number };
}) {
  const records = chapters.filter((chapter) => chapter.direction === direction);
  const grouped = new Map<string, QuirinaleChapter[]>();
  for (const chapter of records) {
    const { id } = quirinaleChapterGroup(chapter);
    grouped.set(id, [...(grouped.get(id) ?? []), chapter]);
  }
  const groups = [...grouped.values()].map((rows) => {
    const { titleNumber } = rows[0]!;
    const total =
      titleNumber === 1 ? publishedTitles?.I : titleNumber === 2 ? publishedTitles?.II : undefined;
    return {
      ...quirinaleChapterGroup(rows[0]!),
      income: direction === 'entrate',
      publishedBefore: total === undefined ? undefined : total / 100,
      rows: rows.map((chapter, index) => chapterRow(chapter, year, index)),
    };
  });
  const outside = outsideChapterItems.filter((item) => item.direction === direction);
  if (outside.length > 0) {
    groups.push({
      id: `${direction}-outside-items`,
      label: `${direction === 'spese' ? 'Spese' : 'Entrate'} · Poste documentate fuori capitolo`,
      badge: 'Extra',
      publishedBefore: undefined,
      income: direction === 'entrate',
      rows: outside.map((item, index) => outsideRow(item, direction, index)),
    });
  }

  return (
    <StandardBudgetChapters
      direction={direction}
      groups={groups}
      year={year}
      groupPrefix={`quirinale-${year}-${direction}`}
    />
  );
}
