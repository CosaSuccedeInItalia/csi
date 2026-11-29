import type { Comune, Provenance } from '@csi/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { ProvenanceNote } from '@/features/comuni/provenance-note';

export function ComuneDetail({
  comune,
  provenance,
  children,
  backHref = '/comuni',
}: {
  comune: Comune;
  provenance: Provenance;
  children?: ReactNode;
  backHref?: string;
}) {
  return (
    <article className="flowly-comune-detail fleet-comune-detail flex flex-col gap-8">
      <div className="fleet-comune-heading flex flex-col items-start gap-2 rounded-2xl border bg-accent px-5 py-6 text-accent-foreground sm:px-8">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
        >
          Torna all’elenco
        </Link>
        <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          {comune.nome}
        </h1>
        {comune.nomeAltraLingua ? (
          <p className="text-lg text-muted-foreground">{comune.nomeAltraLingua}</p>
        ) : null}
        {comune.capoluogoProvincia ? (
          <Badge variant="secondary" className="h-auto w-fit px-2 py-0.5 text-sm">
            Capoluogo
          </Badge>
        ) : null}
      </div>
      {children}
      <h2 className="flowly-section-heading">Anagrafica del comune</h2>
      <dl className="flowly-data-card divide-y divide-border">
        <Field label="Codice ISTAT" value={comune.codiceIstat} />
        <Field label="Nome" value={comune.nome} />
        <Field label="Nome in altra lingua" value={comune.nomeAltraLingua ?? 'Non indicato'} />
        <Field label="Codice catastale" value={comune.codiceCatastale} />
        <Field label="Capoluogo di provincia" value={comune.capoluogoProvincia ? 'Sì' : 'No'} />
        <Field label="Regione" value={`${comune.regione.nome} (${comune.regione.codice})`} />
        <Field
          label="Provincia"
          value={`${comune.provincia.nome} · ${comune.provincia.sigla} (${comune.provincia.codice})`}
        />
      </dl>
      <div className="flowly-source-card">
        <ProvenanceNote provenance={provenance} />
      </div>
    </article>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium sm:text-right">{value}</dd>
    </div>
  );
}
