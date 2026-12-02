import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-md items-center justify-center py-10">
      <div className="w-full rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-center shadow-sm sm:p-8">
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--accent-text)]"
          aria-hidden="true"
        >
          <Compass className="h-7 w-7" strokeWidth={1.75} />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
          Error 404
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Página no encontrada
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          La ruta que buscás no existe o fue movida. Podés volver a tu panel principal para seguir con tu desafío.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--accent-fill)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
