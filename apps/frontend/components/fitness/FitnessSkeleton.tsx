'use client';

/**
 * Skeleton fiel al layout Bento Balance & Anillos de /fitness para carga inicial
 * sin saltos de layout (compatible con tema claro y oscuro).
 */
export default function FitnessSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando fitness"
      className="mx-auto w-full max-w-3xl space-y-4 pb-6"
    >
      {/* Clean Minimalist Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="pv2-skeleton h-8 w-28 rounded-lg" />
        <div className="pv2-skeleton h-9 w-28 rounded-full" />
      </div>

      {/* Bento Balance & Concentric Rings Hero */}
      <div className="space-y-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="pv2-skeleton h-4 w-32 rounded" />
            <div className="pv2-skeleton h-3 w-44 rounded" />
          </div>
          <div className="pv2-skeleton h-6 w-24 rounded-full" />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-3">
              <div className="pv2-skeleton h-8 w-8 rounded-xl" />
              <div className="space-y-1">
                <div className="pv2-skeleton h-2.5 w-12 rounded" />
                <div className="pv2-skeleton h-4 w-24 rounded" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="pv2-skeleton h-8 w-8 rounded-xl" />
              <div className="space-y-1">
                <div className="pv2-skeleton h-2.5 w-14 rounded" />
                <div className="pv2-skeleton h-4 w-20 rounded" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="pv2-skeleton h-8 w-8 rounded-xl" />
              <div className="space-y-1">
                <div className="pv2-skeleton h-2.5 w-16 rounded" />
                <div className="pv2-skeleton h-4 w-24 rounded" />
              </div>
            </div>
          </div>

          <div className="pv2-skeleton h-24 w-24 sm:h-[136px] sm:w-[136px] shrink-0 rounded-full" />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="pv2-skeleton h-12 flex-1 rounded-full" />
          <div className="pv2-skeleton h-12 w-28 rounded-full" />
        </div>
      </div>

      {/* 2-Column Bento Strip */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-3 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <div className="pv2-skeleton h-3 w-20 rounded" />
          <div className="pv2-skeleton h-7 w-24 rounded" />
          <div className="pv2-skeleton h-2 w-full rounded-full" />
        </div>
        <div className="space-y-3 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <div className="pv2-skeleton h-3 w-24 rounded" />
          <div className="pv2-skeleton h-7 w-20 rounded" />
          <div className="flex h-9 items-end gap-1.5">
            <div className="pv2-skeleton h-4 flex-1 rounded-full" />
            <div className="pv2-skeleton h-7 flex-1 rounded-full" />
            <div className="pv2-skeleton h-5 flex-1 rounded-full" />
            <div className="pv2-skeleton h-8 flex-1 rounded-full" />
            <div className="pv2-skeleton h-6 flex-1 rounded-full" />
            <div className="pv2-skeleton h-5 flex-1 rounded-full" />
            <div className="pv2-skeleton h-9 flex-1 rounded-full" />
          </div>
        </div>
      </div>

      {/* Plan Card */}
      <div className="space-y-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="pv2-skeleton h-5 w-40 rounded" />
            <div className="pv2-skeleton h-3 w-52 rounded" />
          </div>
          <div className="pv2-skeleton h-9 w-24 rounded-full" />
        </div>
        <div className="pv2-skeleton h-11 w-full rounded-full" />
      </div>
    </div>
  );
}
