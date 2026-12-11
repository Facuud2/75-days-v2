'use client';

import ProfileHeader from './ProfileHeader';

const BENTO_SKELETON_KEYS = ['retos', 'peso', 'nutricion', 'logros'] as const;
const FOOTER_ROW_WIDTHS = ['w-28', 'w-24', 'w-28'] as const;

export default function ProfileSkeleton() {
  return (
    <div className="pv2-page mx-auto w-full max-w-5xl pb-6" aria-busy="true" aria-label="Cargando perfil">
      <span className="pv2-sr-only">Cargando perfil…</span>
      <div className="lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <ProfileHeader
            name=""
            level={1}
            memberSince={null}
            onEdit={() => {}}
            onAvatar={() => {}}
            loading
          />
        </aside>

        <div className="mt-5 space-y-5 lg:mt-0">
          <div className="pv2-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 lg:p-5 lg:space-y-5 lg:mt-5 lg:space-y-0">
            <div className="mb-3 flex items-center justify-between px-0.5">
              <div className="pv2-skeleton h-5 w-36" />
              <div className="pv2-skeleton h-3.5 w-32" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BENTO_SKELETON_KEYS.map((key) => (
                <div key={key} className="pv2-card flex min-h-[152px] flex-col justify-between p-4">
                  <div className="flex items-center justify-between">
                    <div className="pv2-skeleton h-4 w-20" />
                    <div className="pv2-skeleton h-4 w-10" />
                  </div>
                  <div className="space-y-2.5">
                    <div className="pv2-skeleton h-7 w-24" />
                    <div className="pv2-skeleton h-2.5 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <footer className="pt-1">
            <div className="pv2-card overflow-hidden">
              {FOOTER_ROW_WIDTHS.map((widthClass, idx) => (
                <div
                  key={widthClass + idx}
                  className={`pv2-row ${idx < FOOTER_ROW_WIDTHS.length - 1 ? 'border-b' : ''}`}
                  style={idx < FOOTER_ROW_WIDTHS.length - 1 ? { borderColor: 'var(--divider)' } : undefined}
                >
                  <div className="pv2-skeleton h-4 w-4 shrink-0 rounded" />
                  <div className={`pv2-skeleton h-4 ${widthClass}`} />
                  <div className="pv2-skeleton ml-auto h-4 w-4 shrink-0 rounded" />
                </div>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
