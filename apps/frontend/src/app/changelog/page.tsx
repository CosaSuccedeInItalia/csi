import type { Metadata } from 'next';

import releaseNotes from './releases.json';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Le novità e le correzioni di CosaSuccedeInItalia, versione per versione.',
};

type Entry = {
  version: string;
  date: string;
  title: string;
  changes: string[];
};

const changelog: {
  upcoming: Entry | null;
  releases: Entry[];
} = releaseNotes;

const dateFormatter = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'UTC' });

export default function ChangelogPage() {
  const upcoming = process.env.CSI_RELEASE_VERSION ? null : changelog.upcoming;
  const entries = upcoming ? [upcoming, ...changelog.releases] : changelog.releases;

  return (
    <div className="flowly-overview">
      <header className="flowly-overview-heading">
        <h1>Changelog</h1>
        <p>Le novità e le correzioni di CosaSuccedeInItalia, versione per versione.</p>
      </header>

      {entries.length ? (
        <ol aria-label="Versioni di CosaSuccedeInItalia" className="grid max-w-3xl gap-4">
          {entries.map(({ version, date, title, changes }) => (
            <li key={version}>
              <article className="flowly-overview-panel">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">v{version}</span>
                  <time dateTime={date}>{dateFormatter.format(new Date(date))}</time>
                </div>
                <h2 className="mt-2 text-lg font-semibold">{title}</h2>
                {version === upcoming?.version && (
                  <p className="mt-1 text-sm text-muted-foreground">Anteprima</p>
                )}
                <ul className="mt-3 list-disc space-y-2 ps-5 text-sm">
                  {changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              </article>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">Non ci sono ancora versioni pubblicate.</p>
      )}
    </div>
  );
}
