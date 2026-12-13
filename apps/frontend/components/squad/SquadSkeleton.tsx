'use client';

/**
 * Shared /squad skeleton, aligned with the flat layout (header, hero card,
 * tabs, metric strip, goal rows). Used by loading.tsx and RouteBootSkeleton.
 */
export default function SquadSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando squad"
      className="animate-pulse space-y-5 pb-10 motion-reduce:animate-none"
    >
      {/* Header */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div className="h-7 w-32 rounded-lg bg-[var(--surface-raised)]" />
          <div className="flex gap-1">
            <div className="h-10 w-10 rounded-xl bg-[var(--surface-raised)]" />
            <div className="h-10 w-10 rounded-xl bg-[var(--surface-raised)]" />
          </div>
        </div>
      </div>

      <div className="h-44 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]" />

      <div className="h-11 w-3/4 rounded-lg bg-[var(--surface-card)]" />
      <div className="h-16 w-full rounded-lg bg-[var(--surface-card)]" />

      <div className="space-y-3 pt-1">
        <div className="h-5 w-36 rounded bg-[var(--surface-card)]" />
        <div className="h-11 w-full rounded bg-[var(--surface-card)]" />
        <div className="h-11 w-full rounded bg-[var(--surface-card)]" />
        <div className="h-11 w-full rounded bg-[var(--surface-card)]" />
        <div className="h-11 w-full rounded bg-[var(--surface-card)]" />
      </div>

      <div className="h-11 w-full rounded bg-[var(--surface-card)]" />
    </div>
  );
}
