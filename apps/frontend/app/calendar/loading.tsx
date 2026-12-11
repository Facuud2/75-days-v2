'use client';

export default function CalendarLoading() {
  return (
    <div className="calendar-page" aria-busy="true" aria-label="Cargando calendario">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 mb-4">
        <div className="calendar-skeleton min-h-[80px]" />
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 mb-4">
        <div className="calendar-skeleton min-h-[400px]" />
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
        <div className="calendar-skeleton min-h-[300px]" />
      </div>
    </div>
  );
}
