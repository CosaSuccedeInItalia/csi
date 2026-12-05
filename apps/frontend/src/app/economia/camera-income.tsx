import { money } from './amounts';
import { BudgetDocumentLinks } from './budget-comparison';
import { getCameraIncomeTotal, type BudgetYear } from './camera-data';
import { ChapterDisclosure } from './chapter-grid';
import { StandardBudgetChapters } from './standard-budget-chapters';

const titles = {
  I: 'Trasferimenti dallo Stato',
  II: 'Entrate integrative',
  III: 'Entrate previdenziali',
  IV: 'Partite di giro in entrata',
};
const inEuros = (cents?: number | null) => (cents == null ? null : cents / 100);

export function CameraIncome({ entry }: { entry: BudgetYear }) {
  const { anno: year, entrate } = entry;
  const titleLabels =
    year === 2015
      ? { I: titles.I, II: 'Entrate integrative e previdenziali', III: titles.IV }
      : titles;
  const forecast = entrate?.preventivo;
  const forecastOnly = entry.consuntivo === null;
  const actual = entrate?.consuntivo;
  const codes = Object.keys({ ...forecast, ...(forecastOnly ? {} : actual) });
  if (!codes.length) return null;

  const rows = codes.flatMap((code) => {
    const planned = forecast?.[code];
    const received = actual?.[code];
    const chapter = forecastOnly ? planned : (received ?? planned);
    if (!chapter) return [];
    const sameChapter =
      planned &&
      received &&
      received.titolo === planned.titolo &&
      received.partiteDiGiro === planned.partiteDiGiro;
    const showActual = received && !forecastOnly;
    const plannedCash = inEuros(planned?.cassa);
    const actualCash = inEuros(received?.incassato);
    const detail = [
      ...(planned
        ? [
            { heading: `Preventivo ${year}` },
            { name: 'Previsione iniziale di competenza', amount: planned.competenza / 100 },
          ]
        : []),
      ...(showActual
        ? [
            { heading: `Consuntivo ${year}` },
            ...(received.previsioneDefinitiva == null
              ? []
              : [
                  {
                    name: 'Previsione definitiva di competenza',
                    amount: received.previsioneDefinitiva / 100,
                  },
                ]),
            { name: 'Accertato nell’anno', amount: received.accertato / 100 },
            { name: 'Incassato per entrate dell’anno', amount: received.incassatoCompetenza / 100 },
            {
              name: 'Incassato per entrate di anni precedenti',
              amount: received.incassatoResidui / 100,
            },
            { name: 'Totale incassato', amount: received.incassato / 100 },
            ...(received.incassatoPubblicato == null
              ? []
              : [
                  {
                    name: 'Totale stampato nel PDF',
                    amount: received.incassatoPubblicato / 100,
                    description:
                      'Totale stampato nel PDF (il valore usato è la somma verificata degli incassi dell’anno e dei residui)',
                  },
                ]),
          ]
        : []),
    ];

    return [
      {
        title: chapter.titolo,
        code,
        anchor: `camera-entrata-${year}-${code}`,
        label: chapter.nome,
        before: plannedCash,
        after: actualCash,
        comparisonUnavailable:
          planned && received && !sameChapter ? 'Perimetro diverso' : undefined,
        breakdown: detail.length ? { label: '', items: detail } : undefined,
        content: (
          <ChapterDisclosure>
            <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-muted-foreground group-open:rotate-90"
              >
                ›
              </span>
              <span className="shrink-0 rounded border border-border bg-muted/50 px-1 font-mono text-[11px] text-muted-foreground">
                {code}
              </span>
              <span className="min-w-0 wrap-break-word font-medium">{chapter.nome}</span>
            </summary>
            <BudgetDocumentLinks
              sources={[
                {
                  label: `Preventivo ${year}`,
                  href: planned ? `${entry.fontePreventivo}#page=${planned.pagina}` : null,
                },
                {
                  label: `Consuntivo ${year}`,
                  href:
                    showActual && entry.fonteConsuntivo
                      ? `${entry.fonteConsuntivo}#page=${received.pagina}`
                      : null,
                },
              ]}
            />
          </ChapterDisclosure>
        ),
      },
    ];
  });

  const total = getCameraIncomeTotal(entry);
  return (
    <StandardBudgetChapters
      direction="entrate"
      year={year}
      groupPrefix={`camera-entrate-${year}`}
      note={
        total != null && (
          <p className="mt-1 text-sm tabular-nums">
            {forecastOnly ? 'Incassi previsti' : 'Totale incassato'} ·{' '}
            {year === 2015 ? 'titoli I–II' : 'titoli I–III'} <strong>{money(total / 100)}</strong>
          </p>
        )
      }
      groups={Object.entries(titleLabels).map(([id, label]) => ({
        id,
        label,
        income: true,
        rows: rows.filter((row) => row.title === id),
      }))}
    />
  );
}
