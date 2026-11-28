import type { Provenance } from '@csi/shared';

export function ProvenanceNote({ provenance }: { provenance: Provenance }) {
  return (
    <aside aria-label="Fonte dei dati" className="flex flex-col gap-2 text-sm leading-relaxed">
      <p>
        <a
          href={provenance.sourceUrl}
          className="font-medium underline underline-offset-4"
          target="_blank"
          rel="noopener noreferrer"
        >
          {provenance.attribution}
        </a>
      </p>
      <p>
        Licenza{' '}
        <a
          href={provenance.licenseUrl}
          className="underline underline-offset-4"
          target="_blank"
          rel="noopener noreferrer"
        >
          {provenance.license}
        </a>
        . Dataset: {provenance.dataset}.
      </p>
      {provenance.referenceDate ? (
        <p>Data di riferimento: {formatProvenanceDate(provenance.referenceDate)}.</p>
      ) : null}
      {provenance.lastAcquiredAt ? (
        <p>Ultimo aggiornamento acquisito: {formatProvenanceDate(provenance.lastAcquiredAt)}.</p>
      ) : null}
    </aside>
  );
}

export function formatProvenanceDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(`${value}T00:00:00Z`),
    );
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Rome',
  }).format(date);
}
