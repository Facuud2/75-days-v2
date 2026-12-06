export default function SquadLoading() {
  return (
    <div className="space-y-4 animate-pulse pb-10">
      <div className="h-24 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
        <div className="h-44 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
      </div>
      <div className="h-56 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
    </div>
  );
}
