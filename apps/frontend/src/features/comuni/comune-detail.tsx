import type { Comune, Provenance } from '@csi/shared';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { ProvenanceNote } from '@/features/comuni/provenance-note';

export function ComuneDetail({ comune, provenance }: { comune: Comune; provenance: Provenance }) {
  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link href="/" className="font-medium underline underline-offset-4">
          Torna all’elenco
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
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
      <dl className="divide-y divide-border rounded-xl bg-card px-4 ring-1 ring-foreground/10">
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
      <ProvenanceNote provenance={provenance} />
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
