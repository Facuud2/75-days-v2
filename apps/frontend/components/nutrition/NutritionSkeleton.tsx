'use client';

/**
 * Skeleton fiel al layout Arco BitePal Unificado & Donas de /nutrition
 * para transiciones instantáneas sin saltos de layout.
 */
export default function NutritionSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando nutrición"
      className="mx-auto w-full max-w-3xl space-y-4 pb-6"
    >
      {/* Top Header + Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="pv2-skeleton h-8 w-36 rounded-lg" />
        <div className="pv2-skeleton h-10 w-40 rounded-full" />
      </div>

      {/* Card 1: Arco Radial Unificado + 3 Donas de Macros */}
      <div className="rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-[1fr_148px_1fr] sm:grid-cols-[1fr_168px_1fr] items-center gap-2 sm:gap-4">
          <div className="flex flex-col items-center gap-1.5">
            <div className="pv2-skeleton h-6 w-14 rounded" />
            <div className="pv2-skeleton h-3 w-12 rounded" />
          </div>
          <div className="pv2-skeleton mx-auto h-[148px] w-[148px] sm:h-[168px] sm:w-[168px] rounded-full" />
          <div className="flex flex-col items-center gap-1.5">
            <div className="pv2-skeleton h-6 w-14 rounded" />
            <div className="pv2-skeleton h-3 w-14 rounded" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <div className="pv2-skeleton h-[60px] w-[60px] sm:h-[66px] sm:w-[66px] rounded-full" />
              <div className="pv2-skeleton h-3.5 w-14 rounded" />
              <div className="pv2-skeleton h-3 w-12 rounded" />
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--divider)] pt-3.5">
          <div className="pv2-skeleton h-8 w-20 rounded-full" />
          <div className="flex gap-1.5">
            <div className="pv2-skeleton h-9 w-24 rounded-full" />
            <div className="pv2-skeleton h-9 w-20 rounded-full" />
            <div className="pv2-skeleton h-9 w-24 rounded-full" />
          </div>
        </div>
      </div>

      {/* Card 2: Actividad compacta */}
      <div className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="pv2-skeleton h-11 w-11 rounded-full" />
            <div className="space-y-1.5">
              <div className="pv2-skeleton h-5 w-32 rounded" />
              <div className="pv2-skeleton h-3 w-24 rounded" />
            </div>
          </div>
          <div className="pv2-skeleton h-10 w-10 rounded-full" />
        </div>
      </div>

      {/* Card 3: Plan de comidas */}
      <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="pv2-skeleton h-5 w-32 rounded" />
          <div className="flex gap-2">
            <div className="pv2-skeleton h-8 w-16 rounded-full" />
            <div className="pv2-skeleton h-8 w-20 rounded-full" />
          </div>
        </div>
        <div className="flex gap-1.5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="pv2-skeleton h-8 w-16 rounded-full" />
          ))}
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="pv2-skeleton h-16 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
