import type { Metadata } from 'next';

import releases from './releases.json';

export const metadata: Metadata = { title: 'Changelog' };

const releaseDate = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function ChangelogPage() {
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Changelog</h1>
      {releases.map(({ version, date, title, changes }) => (
        <article key={version} className="grid gap-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="rounded-md border border-border px-2 text-sm font-medium">
              {`v${version}`}
            </span>
            <time className="text-sm text-muted-foreground" dateTime={date}>
              {releaseDate.format(new Date(date))}
            </time>
            <h2 className="text-lg font-semibold">{title}</h2>
          </div>
          <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
            {changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
