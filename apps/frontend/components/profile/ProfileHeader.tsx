'use client';

import { useState, type ReactNode } from 'react';
import { Camera, Crown, Palette, Pencil, Share2, Shield, Sparkles } from 'lucide-react';
import { getInitial } from '@/lib/utils/display';
import type { UserProgression } from '@/lib/utils/progression';
import {
  getTitleDisplayLabel,
  type EquippedCosmeticsState,
} from '@/lib/utils/cosmeticsCatalog';
import { hasFeature } from '@/lib/plans/entitlements';
import AvatarFrame from './AvatarFrame';
import ProfileBannerArt from './ProfileBannerArt';
import { getAchievementIcon } from './AchievementIcon';
import { membershipLabel, type MembershipTier } from './MembershipSheet';

export interface ProfileHeaderStats {
  challengeValue: string;
  weightValue: string;
  caloriesValue: string;
}

interface ProfileHeaderProps {
  name: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  level: number;
  progression?: UserProgression | null;
  cosmetics?: EquippedCosmeticsState | null;
  avatarOverlay?: ReactNode;
  cosmeticPoints?: number;
  pinnedAchievements?: Array<{ code?: string; title: string; icon?: string; tier?: string }>;
  memberSince: string | null;
  quote?: string | null;
  tier?: MembershipTier;
  stats?: ProfileHeaderStats;
  onEdit: () => void;
  onShare?: () => void;
  onAvatar: () => void;
  onBanner?: () => void;
  onOpenMembership?: () => void;
  onOpenProgression?: () => void;
  onOpenCustomize?: () => void;
  onStatClick?: (section: 'retos' | 'salud') => void;
  loading?: boolean;
}

function TierIcon({ tier }: { tier: MembershipTier }) {
  if (tier === 'elite') return <Crown size={14} strokeWidth={2} aria-hidden="true" />;
  if (tier === 'pro') return <Sparkles size={14} strokeWidth={2} aria-hidden="true" />;
  return <Shield size={14} strokeWidth={2} aria-hidden="true" />;
}

/**
 * Cabecera editorial de perfil: portada inmersiva arriba y hoja redondeada ascendente
 * con avatar montado, identidad centrada, pill de membresía, frase y 3 métricas clave.
 */
export default function ProfileHeader({
  name,
  avatarUrl,
  bannerUrl,
  level,
  progression = null,
  cosmetics = null,
  avatarOverlay = null,
  pinnedAchievements = [],
  memberSince,
  quote,
  tier = 'basico',
  stats,
  onEdit,
  onShare,
  onAvatar,
  onBanner,
  onOpenMembership,
  onOpenProgression,
  onOpenCustomize,
  onStatClick,
  loading = false,
}: ProfileHeaderProps) {
  // Guardamos la URL que falló, no un booleano: si llega una foto nueva, el
  // render vuelve a intentar la carga sin necesitar un efecto de reseteo.
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [failedBannerUrl, setFailedBannerUrl] = useState<string | null>(null);

  if (loading) {
    return (
      <section className="pv2-card overflow-hidden" aria-busy="true" aria-label="Cargando identidad">
        <div className="pv2-skeleton h-[184px] w-full rounded-none" />
        <div
          className="relative z-10 -mt-7 rounded-t-[28px] border-t px-5 pb-5"
          style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto -mt-10 flex h-20 w-20 items-center justify-center rounded-full border-4" style={{ borderColor: 'var(--surface-card)', backgroundColor: 'var(--surface-inset)' }}>
            <div className="pv2-skeleton h-full w-full rounded-full" />
          </div>
          <div className="mt-3 flex flex-col items-center space-y-2.5">
            <div className="pv2-skeleton h-6 w-40 max-w-full" />
            <div className="pv2-skeleton h-7 w-28 rounded-full" />
            <div className="pv2-skeleton h-3.5 w-52 max-w-full" />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t pt-4" style={{ borderColor: 'var(--divider)' }}>
            <div className="pv2-skeleton mx-auto h-10 w-16" />
            <div className="pv2-skeleton mx-auto h-10 w-16" />
            <div className="pv2-skeleton mx-auto h-10 w-16" />
          </div>
        </div>
      </section>
    );
  }

  const showImage = Boolean(avatarUrl) && avatarUrl !== failedAvatarUrl;
  const equippedBanner = cosmetics?.banner ?? 'none';
  const showProceduralBanner = equippedBanner !== 'none';
  const showBanner = showProceduralBanner || (Boolean(bannerUrl) && bannerUrl !== failedBannerUrl);

  const coverVisual = showProceduralBanner ? (
    <ProfileBannerArt banner={equippedBanner} />
  ) : Boolean(bannerUrl) && bannerUrl !== failedBannerUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={bannerUrl || ''}
      alt=""
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      onError={() => setFailedBannerUrl(bannerUrl || null)}
    />
  ) : (
    <div
      className="h-full w-full"
      style={{
        backgroundColor: 'var(--surface-inset)',
        backgroundImage:
          'radial-gradient(circle at 28% 28%, color-mix(in srgb, var(--accent-fill) 28%, transparent), transparent 62%), radial-gradient(circle at 80% 72%, color-mix(in srgb, var(--accent-fill) 16%, transparent), transparent 55%)',
      }}
    />
  );

  const cardFinish = cosmetics?.cardFinish ?? 'matte';
  const finishClass = cardFinish !== 'matte' ? `pv2-finish-${cardFinish}` : '';
  const avatarFrame = cosmetics?.avatarFrame ?? 'none';
  const equippedTitleLabel = getTitleDisplayLabel(cosmetics?.title);

  const statItems: Array<{ label: string; value: string; target: 'retos' | 'salud' }> = [
    { label: 'Reto', value: stats?.challengeValue ?? '—', target: 'retos' },
    { label: 'Peso', value: stats?.weightValue ?? '—', target: 'salud' },
    { label: 'Kcal', value: stats?.caloriesValue ?? '—', target: 'salud' },
  ];

  return (
    <section className={`pv2-card overflow-hidden ${finishClass}`} aria-labelledby="profile-heading">
      {/* Portada inmersiva */}
      <div className="relative h-[184px] w-full overflow-hidden sm:h-[204px]">
        {onBanner ? (
          <button
            type="button"
            onClick={onBanner}
            className="group relative block h-full w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
            aria-label={`Cambiar portada de ${name || 'usuario'}`}
          >
            {coverVisual}
            {!showBanner ? (
              <span
                className="pointer-events-none absolute bottom-10 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--surface-card) 86%, transparent)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Camera size={13} strokeWidth={1.75} aria-hidden="true" />
                Agregar portada
              </span>
            ) : null}
          </button>
        ) : (
          <div className="relative h-full w-full overflow-hidden">{coverVisual}</div>
        )}

        {/* Scrim sutil superior para garantizar contraste de los botones flotantes */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-20"
          style={{ background: 'linear-gradient(to bottom, rgba(13, 14, 16, 0.56), transparent)' }}
          aria-hidden="true"
        />

        {/* Botones flotantes sobre la portada */}
        <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
          {onOpenCustomize ? (
            <button
              type="button"
              onClick={onOpenCustomize}
              className="flex h-10 w-10 items-center justify-center rounded-full border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2"
              style={{
                backgroundColor: 'rgba(13, 14, 16, 0.72)',
                borderColor: 'rgba(255, 255, 255, 0.2)',
                color: '#f4f4f5',
              }}
              aria-label="Personalizar perfil y tienda"
              title="Personalizar y Tienda"
            >
              <Palette size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ) : null}

          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              className="flex h-10 w-10 items-center justify-center rounded-full border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2"
              style={{
                backgroundColor: 'rgba(13, 14, 16, 0.72)',
                borderColor: 'rgba(255, 255, 255, 0.2)',
                color: '#f4f4f5',
              }}
              aria-label="Compartir perfil"
            >
              <Share2 size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onEdit}
            className="flex h-10 w-10 items-center justify-center rounded-full border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2"
            style={{
              backgroundColor: 'rgba(13, 14, 16, 0.72)',
              borderColor: 'rgba(255, 255, 255, 0.2)',
              color: '#f4f4f5',
            }}
            aria-label="Editar perfil"
          >
            <Pencil size={17} strokeWidth={1.85} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Hoja editorial ascendente */}
      <div
        className="relative z-10 -mt-7 rounded-t-[28px] border-t px-5 pb-5"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Avatar circular montado en el borde superior del sheet */}
        <div className="flex justify-center">
          <div className="relative -mt-10">
            {avatarOverlay ? (
              <div className="ptheme-avatar-wrap pointer-events-none absolute inset-0 z-30 rounded-full">
                {avatarOverlay}
              </div>
            ) : null}
            <AvatarFrame frame={avatarFrame} size="lg">
              <button
                type="button"
                onClick={onAvatar}
                className="flex h-full w-full items-center justify-center overflow-hidden rounded-full text-xl font-semibold uppercase transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2"
                style={{
                  backgroundColor: 'var(--surface-inset)',
                  color: 'var(--accent-text)',
                }}
                aria-label={`Cambiar foto de perfil de ${name || 'usuario'}`}
              >
                {showImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl || ''}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setFailedAvatarUrl(avatarUrl || null)}
                  />
                ) : (
                  getInitial(name)
                )}
              </button>
            </AvatarFrame>
          </div>
        </div>

        {/* Nombre centrado + título + pill de membresía */}
        <div className="mt-3 flex flex-col items-center text-center">
          <h1
            id="profile-heading"
            className="max-w-full text-2xl font-semibold leading-tight tracking-[-0.025em] [overflow-wrap:anywhere]"
            style={{ color: 'var(--text-primary)' }}
          >
            {name || 'Tu perfil'}
          </h1>

          {equippedTitleLabel ? (
            <span
              className="mt-1 text-xs font-semibold tracking-wide"
              style={{ color: 'var(--accent-text)' }}
            >
              {equippedTitleLabel}
            </span>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            {onOpenMembership ? (
              <button
                type="button"
                onClick={onOpenMembership}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 py-1 text-xs font-semibold tracking-wide transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-fill) 55%, var(--border-subtle))',
                  backgroundColor: 'color-mix(in srgb, var(--accent-fill) 12%, var(--surface-inset))',
                  color: 'var(--accent-text)',
                }}
                aria-label={`Plan actual ${membershipLabel(tier)}. Tocar para cambiar plan`}
              >
                <TierIcon tier={tier} />
                <span>{membershipLabel(tier)}</span>
              </button>
            ) : (
              <span
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-fill) 55%, var(--border-subtle))',
                  backgroundColor: 'color-mix(in srgb, var(--accent-fill) 12%, var(--surface-inset))',
                  color: 'var(--accent-text)',
                }}
              >
                <TierIcon tier={tier} />
                <span>{membershipLabel(tier)}</span>
              </span>
            )}

            {hasFeature(tier, 'eliteBadge') ? (
              <span
                data-testid="elite-badge"
                className="inline-flex min-h-8 items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-fill) 65%, var(--border-subtle))',
                  backgroundColor: 'color-mix(in srgb, var(--accent-fill) 18%, var(--surface-card))',
                  color: 'var(--accent-text)',
                }}
                aria-label="Insignia Elite activa"
              >
                <Crown size={12} strokeWidth={2.25} aria-hidden="true" />
                <span>Insignia Elite</span>
              </span>
            ) : null}

            {onOpenProgression ? (
              <button
                type="button"
                onClick={onOpenProgression}
                className="pv2-chip relative inline-flex min-h-9 items-center gap-1.5 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2"
                aria-label={`Nivel ${level}${progression?.rankTitle ? `, rango ${progression.rankTitle}` : ''}. Tocar para ver progreso y recompensas`}
              >
                <span>
                  Nivel {level}
                  {progression?.rankTitle ? ` · ${progression.rankTitle}` : ''}
                </span>
                {(progression?.dailyRoll.available || progression?.weeklyChest.available) ? (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-fill)' }}
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            ) : (
              <span className="pv2-chip">
                Nivel {level}
                {progression?.rankTitle ? ` · ${progression.rankTitle}` : ''}
              </span>
            )}
          </div>

          {progression ? (
            <button
              type="button"
              onClick={onOpenProgression}
              disabled={!onOpenProgression}
              className="mx-auto mt-3 block w-full max-w-[260px] text-left focus-visible:outline-none focus-visible:ring-2"
            >
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                <span className="pv2-num">{progression.currentLevelXp} / {progression.nextLevelXp} XP</span>
                <span>{progression.progressPercent}%</span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--surface-inset)' }}
                role="progressbar"
                aria-valuenow={progression.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progreso de experiencia del nivel actual"
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progression.progressPercent}%`,
                    backgroundColor: 'var(--accent-fill)',
                  }}
                />
              </div>
            </button>
          ) : null}

          {memberSince ? (
            <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Miembro desde {memberSince}
            </p>
          ) : null}

          {pinnedAchievements.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
              {pinnedAchievements.slice(0, 3).map((pin) => {
                const PinIcon = getAchievementIcon(pin.code || '', pin.title);
                const tierColor =
                  pin.tier === 'platinum'
                    ? '#f43f5e'
                    : pin.tier === 'gold'
                      ? '#c084fc'
                      : pin.tier === 'silver'
                        ? '#38bdf8'
                        : pin.tier === 'bronze'
                          ? '#f59e0b'
                          : 'var(--accent-text)';
                return (
                  <span
                    key={pin.code || pin.title}
                    className="pv2-chip inline-flex items-center gap-1.5 text-[11px]"
                    style={{
                      borderColor: `color-mix(in srgb, ${tierColor} 40%, var(--border-subtle))`,
                    }}
                  >
                    <PinIcon size={12} strokeWidth={1.8} style={{ color: tierColor }} aria-hidden="true" />
                    <span>{pin.title}</span>
                  </span>
                );
              })}
            </div>
          ) : null}

          {quote ? (
            <p
              className="mx-auto mt-3 max-w-[34ch] text-sm leading-relaxed [overflow-wrap:anywhere]"
              style={{ color: 'var(--text-secondary)' }}
            >
              “{quote}”
            </p>
          ) : (
            <button
              type="button"
              onClick={onEdit}
              className="pv2-link mt-2 min-h-9 text-xs"
            >
              Agregar frase motivacional
            </button>
          )}
        </div>

        {/* Tira de 3 estadísticas clave */}
        <div
          className="mt-5 grid grid-cols-3 divide-x border-t pt-4"
          style={{ borderColor: 'var(--divider)' }}
        >
          {statItems.map((item) =>
            onStatClick ? (
              <button
                key={item.label}
                type="button"
                onClick={() => onStatClick(item.target)}
                className="flex flex-col items-center px-2 py-1 text-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2"
                style={{ borderColor: 'var(--divider)' }}
              >
                <span
                  className="pv2-num text-lg font-semibold leading-none sm:text-xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.value}
                </span>
                <span
                  className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.08em]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.label}
                </span>
              </button>
            ) : (
              <div
                key={item.label}
                className="flex flex-col items-center px-2 py-1 text-center"
                style={{ borderColor: 'var(--divider)' }}
              >
                <span
                  className="pv2-num text-lg font-semibold leading-none sm:text-xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.value}
                </span>
                <span
                  className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.08em]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.label}
                </span>
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
