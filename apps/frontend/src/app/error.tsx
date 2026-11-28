'use client';

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex max-w-prose flex-col gap-3" role="alert">
      <h1 className="text-3xl font-semibold tracking-tight">Qualcosa non ha funzionato</h1>
      <p className="text-lg leading-relaxed">Non siamo riusciti a mostrare questa pagina.</p>
      <button
        type="button"
        onClick={reset}
        className="min-h-12 w-fit rounded-lg bg-primary px-5 font-semibold text-primary-foreground"
      >
        Riprova
      </button>
    </div>
  );
}
