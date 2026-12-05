import type { ReactNode } from 'react';

import {
  BudgetDocumentLinks,
  ClosedBudgetDetails,
  ClosedChaptersComparison,
} from './budget-comparison';
import { ChapterDisclosure, ChapterGrid } from './chapter-grid';
import chapterAudit from './senato-chapter-audit.json';
import type { SenatoDocument, SenatoPageSource } from './senato-data';
import { parseEuroAmount, senatoImportedActual, sourcePageUrl } from './senato-model';
import { getSenatoPaymentSources, getSenatoPaymentSplit } from './senato-payments';

type ChapterAudit = {
  motivo: string;
  confronto?: number[];
  rendiconto: string;
  riepilogo?: string;
  verifica_addizionale?: string;
  riconciliato_da_sottovoci?: boolean;
};

const audits: Record<string, Record<string, ChapterAudit>> = chapterAudit;
const titles = [
  { id: 'I', label: 'Spese correnti' },
  { id: 'II', label: 'Spese in conto capitale' },
  { id: 'III', label: 'Partite di giro' },
] as const;
const normalizedCode = (code: string) => code.split('.').map(Number).join('.');
const normalizedName = (label: string) =>
  label
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const euros = (cents?: number | null) => (cents == null ? null : cents / 100);
const pageUrl = (source?: SenatoPageSource) =>
  sourcePageUrl(source?.url, source?.pagina_pdf ?? source?.pagine_pdf?.[0]);

type SpendChapter = {
  code: string;
  label: string;
  title: (typeof titles)[number]['id'];
  amount: number | null;
  href?: string | null;
  reconciliation?: ChapterAudit;
};

function spendingChapters(document: SenatoDocument, year: number): SpendChapter[] {
  if (document.esercizio === year && document.capitoli.spese.length) {
    return document.capitoli.spese.flatMap((chapter) => {
      const title =
        chapter.tipo === 'spesa_corrente'
          ? 'I'
          : chapter.tipo === 'spesa_capitale'
            ? 'II'
            : chapter.tipo === 'partita_di_giro'
              ? 'III'
              : null;
      if (!title) return [];
      const audit = audits[year]?.[`spese/${chapter.codice}`];
      return [
        {
          code: chapter.codice,
          label: chapter.denominazione,
          title,
          amount: audit ? (audit.confronto?.[1] ?? null) : euros(chapter.consuntivo_centesimi),
          href: pageUrl(chapter.fonte),
        },
      ];
    });
  }
  return (document.capitoli_storici?.capitoli ?? []).flatMap((chapter) => {
    const title = titles[chapter.titolo_bilancio - 1]?.id;
    if (!title || chapter.esercizio !== year || chapter.direzione !== 'spese') return [];
    const audit = audits[year]?.[`spese/${chapter.codice}`];
    return [
      {
        code: chapter.codice,
        label: chapter.denominazione,
        title,
        amount: audit
          ? (audit.confronto?.[1] ?? null)
          : chapter.confronto_automatico_ammesso
            ? parseEuroAmount(chapter.consuntivo_euro)
            : null,
        href: sourcePageUrl(chapter.fonte_url, chapter.pagina_pdf),
        reconciliation: audit?.riconciliato_da_sottovoci ? audit : undefined,
      },
    ];
  });
}

function PaymentSources({ split }: { split?: ReturnType<typeof getSenatoPaymentSplit> }) {
  return getSenatoPaymentSources(split).map(({ href, label }) =>
    href ? (
      <span key={href}>
        {' · '}
        <a className="underline underline-offset-2" href={href}>
          {label}
        </a>
      </span>
    ) : null,
  );
}

export function SenatoClosedBudget({
  year,
  document,
  archive = document,
  annual,
}: {
  year: number;
  document: SenatoDocument;
  archive?: SenatoDocument;
  annual: ReactNode;
}) {
  const beforeYear = year - 1;
  const records = archive.serie_annuale?.consuntivi ?? [];
  const currentRecord =
    senatoImportedActual(document) ?? records.find(({ esercizio }) => esercizio === year);
  const previous = records.find(({ esercizio }) => esercizio === beforeYear);
  const current = spendingChapters(document, year);
  const prior = spendingChapters(archive, beforeYear);
  const split = getSenatoPaymentSplit(year, currentRecord);
  const previousSplit = previous ? getSenatoPaymentSplit(beforeYear, previous) : undefined;
  const paymentMetrics = [
    {
      label: 'Accantonamenti · titoli I–II',
      field: 'reserved',
      computed: 'reservedComputed',
      qualifier: 'Calcolati per differenza',
    },
    {
      label: 'Pagamenti effettivi · titoli I–II',
      field: 'paid',
      computed: 'paidComputed',
      qualifier: 'Ricostruiti da fonti ufficiali',
    },
  ] as const;
  const rows = current.map((chapter) => {
    const matches = prior.filter(
      (candidate) =>
        chapter.title === candidate.title &&
        normalizedCode(chapter.code) === normalizedCode(candidate.code) &&
        normalizedName(chapter.label) === normalizedName(candidate.label),
    );
    const reference = matches.length === 1 ? matches[0] : undefined;
    return {
      ...chapter,
      before: reference?.amount ?? null,
      after: chapter.amount,
      anchor: `senato-confronto-${chapter.title}-${chapter.code.replaceAll('.', '-')}`,
      reference,
    };
  });
  const title = `Spese a rendiconto ${beforeYear} e ${year}`;
  return (
    <ClosedBudgetDetails
      year={year}
      previousYear={previous?.esercizio}
      metrics={[
        {
          label: 'Spesa a rendiconto · titoli I–II',
          before: parseEuroAmount(previous?.consuntivo_spese_titoli_I_II_netto_risparmi_euro),
          after: parseEuroAmount(currentRecord?.consuntivo_spese_titoli_I_II_netto_risparmi_euro),
        },
        ...paymentMetrics.map(({ label, field, computed, qualifier }) => ({
          label,
          before: euros(previousSplit?.[field]),
          after: euros(split?.[field]),
          missingLabel: 'Importo non separato',
          computed: { before: previousSplit?.[computed], after: split?.[computed] },
          details: (
            <div className="grid gap-2">
              <p>
                {year} ·{' '}
                {split?.[field] == null
                  ? 'Importo non separato nel rendiconto.'
                  : split[computed]
                    ? qualifier
                    : 'Importo pubblicato.'}
                <PaymentSources split={split} />
              </p>
              {previous && (
                <p>
                  {beforeYear} ·{' '}
                  {previousSplit?.[field] == null
                    ? 'Importo non separato nel rendiconto.'
                    : previousSplit[computed]
                      ? qualifier
                      : 'Importo pubblicato.'}
                  <PaymentSources split={previousSplit} />
                </p>
              )}
              {split?.[computed] && split.note && <p>{split.note}</p>}
              {previousSplit?.[computed] && previousSplit.note && <p>{previousSplit.note}</p>}
            </div>
          ),
        })),
      ]}
      chapters={rows.filter(({ title }) => title !== 'III')}
      measure="nelle spese a rendiconto dei titoli I–II"
      annual={annual}
      comparison={
        <ClosedChaptersComparison title={title}>
          <p className="text-sm text-muted-foreground">
            Il consuntivo del Senato può includere accantonamenti. Confrontiamo i capitoli con
            codice, denominazione e importi verificati in entrambi gli anni.
            {!previous && ` Il rendiconto ${beforeYear} non è presente nello storico.`}
          </p>
          <ChapterGrid
            groups={titles.map(({ id, label }) => ({
              id,
              label,
              rows: rows
                .filter(({ title }) => title === id)
                .map((chapter) => {
                  const { code, label, reference } = chapter;
                  const sources = [
                    { year: beforeYear, chapter: reference },
                    { year, chapter },
                  ];
                  const articles =
                    document.esercizio === year
                      ? (document.articoli ?? []).filter(({ codice_rendiconto }) => {
                          const [direction, title, group] = codice_rendiconto.split('.');
                          return (
                            direction === 'S' &&
                            normalizedCode(`${title}.${group}`) === normalizedCode(code)
                          );
                        })
                      : [];
                  return {
                    ...chapter,
                    breakdown: articles.length
                      ? {
                          label: 'Sottovoci del capitolo',
                          items: [
                            {
                              heading: `Sottovoci del rendiconto ${year} · confronto per sottovoce non disponibile`,
                            },
                            ...articles.map((article) => ({
                              name: article.codice_rendiconto,
                              before: null,
                              after: euros(article.consuntivo_centesimi),
                              description: (
                                <span className="flex flex-wrap items-baseline gap-x-2">
                                  <span className="font-mono text-muted-foreground">
                                    {article.codice_rendiconto}
                                  </span>
                                  <span>{article.denominazione}</span>
                                  {pageUrl(article.fonte_rendiconto) && (
                                    <a
                                      className="underline underline-offset-2"
                                      href={pageUrl(article.fonte_rendiconto) ?? undefined}
                                    >
                                      Rendiconto
                                    </a>
                                  )}
                                </span>
                              ),
                            })),
                          ],
                        }
                      : undefined,
                    content: (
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
                              {chapter.before == null || chapter.after == null
                                ? 'Confronto non disponibile'
                                : chapter.reconciliation || reference?.reconciliation
                                  ? 'Importo riconciliato'
                                  : 'Spesa a rendiconto'}
                            </span>
                          </span>
                        </summary>
                      </ChapterDisclosure>
                    ),
                    expandedContent: (
                      <div className="grid gap-2">
                        {sources.map(({ year: sourceYear, chapter: source }) => {
                          const audit = source?.reconciliation;
                          return audit ? (
                            <p key={sourceYear} className="text-xs text-muted-foreground">
                              {sourceYear} · {audit.motivo}
                            </p>
                          ) : null;
                        })}
                        <BudgetDocumentLinks
                          sources={sources.flatMap(({ year: sourceYear, chapter: source }) => {
                            const audit = source?.reconciliation;
                            return audit
                              ? [
                                  { label: `Prospetto ${sourceYear}`, href: audit.rendiconto },
                                  { label: `Riepilogo ${sourceYear}`, href: audit.riepilogo },
                                  {
                                    label: `Relazione ${sourceYear}`,
                                    href: audit.verifica_addizionale,
                                  },
                                ]
                              : [{ label: `Consuntivo ${sourceYear}`, href: source?.href }];
                          })}
                        />
                      </div>
                    ),
                  };
                }),
            }))}
            year={year}
            beforeLabel={String(beforeYear)}
            afterLabel={String(year)}
            caption={title}
            groupPrefix="senato-consuntivo"
            requireCompleteGroup
            showComparableSubtotal
          />
        </ClosedChaptersComparison>
      }
    />
  );
}
