import Link from 'next/link';

export default function ComuneNotFound() {
  return (
    <div className="flex max-w-prose flex-col gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">Comune non trovato</h1>
      <p className="text-lg leading-relaxed text-muted-foreground">
        Questo codice non corrisponde a un comune. Controlla l’indirizzo oppure torna all’elenco.
      </p>
      <Link href="/" className="font-semibold underline underline-offset-4">
        Torna all’elenco
      </Link>
    </div>
  );
}
