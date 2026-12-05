import 'server-only';

import { cache } from 'react';

import { money } from './amounts';
import type { BudgetYear } from './camera-data';
import deputyHistory from './camera-deputati-in-carica.json';

type Observation = {
  referenceDate: string;
  scope: 'total' | 'permanent';
  count: number;
  sourceUrl: string;
};

const loadStaff = cache(async (): Promise<Observation[]> => {
  const backend = process.env.BACKEND_URL?.trim();
  if (!backend) return [];
  const response = await fetch(new URL('/api/v1/bilanci/camera/personale', backend), {
    cache: 'no-store',
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`Lettura del personale Camera fallita (${response.status})`);
  return (await response.json()) as Observation[];
});

const number = new Intl.NumberFormat('it-IT', { useGrouping: true });
const date = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'UTC' });

function ReferenceDate({ value }: { value: string }) {
  return <time dateTime={value.slice(0, 10)}>{date.format(new Date(value))}</time>;
}

const scopeLabel = {
  total: 'Personale dell’Amministrazione',
  permanent: 'Personale a tempo indeterminato',
};

const seatsSource =
  'https://documenti.camera.it/_dati/leg19/lavori/documentiparlamentari/IndiceETesti/002/005/INTERO.pdf#page=1';

const deputies = [
  ['1000', 'Indennità'],
  ['1005', 'Rimborsi del mandato'],
] as const;
const employees = [
  ['1010', 'Retribuzioni'],
  ['1015', 'Contributi a carico della Camera'],
  ['1020', 'Oneri accessori'],
] as const;

export function BudgetPeopleCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="camera-budget-panel">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      {children}
    </article>
  );
}

function Spending({
  entry,
  chapters,
}: {
  entry: BudgetYear;
  chapters: readonly (readonly [string, string])[];
}) {
  const actual = entry.consuntivo !== null;
  const source = actual ? entry.fonteConsuntivo : entry.fontePreventivo;
  const rows = chapters.map(([code, label]) => {
    const pair = entry.capitoli[code];
    const record = actual ? pair?.consuntivo : pair?.preventivo;
    return {
      code,
      label,
      amount: record ? ('pagato' in record ? record.pagato : record.competenza) : null,
      page: record?.pagina,
    };
  });
  return (
    <BudgetPeopleSpending
      label={`${actual ? 'Spesa pagata' : 'Spesa prevista'} · ${entry.anno}`}
      rows={rows.map(({ page, ...row }) => ({
        ...row,
        href: source && page ? `${source}#page=${page}` : undefined,
      }))}
    />
  );
}

export function BudgetPeopleSpending({
  label,
  rows,
  separated = true,
}: {
  label: string;
  rows: { code: string; label: string; amount: number | null; href?: string | null }[];
  separated?: boolean;
}) {
  const total = rows.every(({ amount }) => amount !== null)
    ? rows.reduce((sum, { amount }) => sum + (amount ?? 0), 0)
    : null;

  return (
    <div className={separated ? 'mt-4 border-t border-border pt-3' : 'mt-3'}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">
        {money(total == null ? null : total / 100)}
      </p>
      <dl className="mt-2 grid gap-1 text-sm">
        {rows.map(({ code, label, amount, href }) => (
          <div key={code} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">
              {href ? (
                <a href={href} className="underline underline-offset-2">
                  {label}
                </a>
              ) : (
                label
              )}
            </dt>
            <dd className="shrink-0 tabular-nums">{money(amount == null ? null : amount / 100)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export async function CameraStaff({
  entry,
  overview = false,
}: {
  entry: BudgetYear;
  overview?: boolean;
}) {
  const history = await loadStaff();
  const observations = overview
    ? history
    : history.filter((item) => item.referenceDate.slice(0, 4) === String(entry.anno));
  const latest = overview
    ? observations[0]
    : (observations.find(({ scope }) => scope === 'total') ?? observations[0]);
  const year = entry.anno;
  const inOffice = (deputyHistory as Partial<Record<number, (typeof deputyHistory)['2026']>>)[year];
  const seats = year < 2022 ? '630' : year === 2022 ? '630 → 400' : '400';

  return (
    <section aria-labelledby="camera-staff" className="grid gap-3">
      <h2 id="camera-staff" className={overview ? 'text-base font-semibold' : 'sr-only'}>
        Deputati e dipendenti della Camera
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <BudgetPeopleCard title="Deputati">
          <div className={inOffice ? 'grid grid-cols-2 gap-3' : undefined}>
            <div className="min-w-0">
              <p className="mt-1 text-xl font-semibold tabular-nums">{seats}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {year === 2022
                  ? 'Seggi previsti prima e dopo l’avvio della XIX legislatura, il 13 ottobre 2022'
                  : 'Seggi previsti dalla Costituzione'}
              </p>
              <a
                href={seatsSource}
                className="mt-1 inline-block text-sm underline underline-offset-4"
              >
                Fonte ufficiale
              </a>
            </div>
            {inOffice && (
              <div className="min-w-0 border-s border-border ps-3">
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {number.format(inOffice.count)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Deputati in carica al <ReferenceDate value={inOffice.referenceDate} />
                </p>
                <a
                  href={inOffice.sourceUrl}
                  className="mt-1 inline-block text-sm underline underline-offset-4"
                >
                  Fonte ufficiale · Mandati parlamentari
                </a>
              </div>
            )}
          </div>
          {!overview && <Spending entry={entry} chapters={deputies} />}
        </BudgetPeopleCard>
        <BudgetPeopleCard title="Dipendenti dell’Amministrazione">
          {latest ? (
            <>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {number.format(latest.count)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {scopeLabel[latest.scope]} al <ReferenceDate value={latest.referenceDate} />
              </p>
              <a
                href={latest.sourceUrl}
                className="mt-1 inline-block text-sm underline underline-offset-4"
              >
                Fonte ufficiale
              </a>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Conteggio non disponibile per il {year}.
            </p>
          )}
          {!overview && <Spending entry={entry} chapters={employees} />}
        </BudgetPeopleCard>
      </div>
      {observations.length > 1 && (
        <details className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer font-medium">Storico delle rilevazioni</summary>
          <ul className="mt-2 divide-y divide-border">
            {observations.map((item) => (
              <li
                key={`${item.referenceDate}-${item.scope}`}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
              >
                <strong className="tabular-nums">{number.format(item.count)}</strong>
                <span className="text-muted-foreground">
                  {scopeLabel[item.scope]} · <ReferenceDate value={item.referenceDate} />
                </span>
                <a href={item.sourceUrl} className="underline underline-offset-4">
                  Fonte
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
