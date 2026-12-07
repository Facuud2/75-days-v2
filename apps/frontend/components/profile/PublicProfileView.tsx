'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Crown,
  Flame,
  Shield,
  Trophy,
} from 'lucide-react';
import type { PublicProfilePayload } from '@/lib/server/controllers/core/publicProfileController';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { userService } from '@/lib/api/users';
import { clampPercent, formatInteger, formatMemberSince, formatShortDate, getInitial, pluralize } from '@/lib/utils/display';
import { computeLevelProgress } from '@/lib/utils/progression';
import { hasFeature } from '@/lib/plans/entitlements';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import AvatarFrame from './AvatarFrame';
import ProfileBannerArt from './ProfileBannerArt';
import ProfileThemeShell, { resolveProfileThemeState } from './ProfileThemeShell';
import AchievementIcon, { getAchievementIcon } from './AchievementIcon';

interface PublicProfileViewProps {
  profile: PublicProfilePayload;
}

const TIER_LABEL: Record<string, { label: string; color: string }> = {
  bronze: { label: 'Bronce', color: '#f59e0b' },
  silver: { label: 'Plata', color: '#38bdf8' },
  gold: { label: 'Oro', color: '#c084fc' },
  platinum: { label: 'Platino', color: '#f43f5e' },
};

export default function PublicProfileView({ profile }: PublicProfileViewProps) {
  const appearance = useResolvedAppearance();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authUser = useAuthStore((s) => s.user);
  const profileData = useHealthStore((s) => s.profileData);

  const [showCompare, setShowCompare] = useState(false);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [profile.avatarUrl]);

  const isOwnProfile =
    Boolean(isAuthenticated) &&
    profileData?.publicProfile?.handle === profile.handle;

  const finishClass =
    profile.cosmetics.cardFinish !== 'matte'
      ? `pv2-finish-${profile.cosmetics.cardFinish}`
      : '';

  const { avatarOverlay } = resolveProfileThemeState(
    profile.cosmetics.profileTheme ?? 'none',
    profile.cosmetics.profileThemeConfig ?? null,
    appearance,
  );

  const memberSinceLabel = formatMemberSince(profile.memberSince);

  const handleToggleCompare = async () => {
    if (showCompare) {
      setShowCompare(false);
      return;
    }
    if (!profileData && isAuthenticated) {
      setLoadingCompare(true);
      try {
        const loaded = await userService.getProfile();
        useHealthStore.getState().hydrateProfileFromSync(loaded);
      } catch {
        // Fallback silencioso a datos mínimos del authUser
      } finally {
        setLoadingCompare(false);
      }
    }
    setShowCompare(true);
  };

  const myLevel =
    profileData?.progression?.level ??
    computeLevelProgress(profileData?.progression?.totalXp ?? 0).level;
  const myTotalXp = profileData?.progression?.totalXp ?? 0;
  const myChallengesCompleted = profileData?.stats?.totalChallengesCompleted ?? 0;
  const myDaysCompleted = profileData?.stats?.totalDaysCompleted ?? 0;
  const myUnlockedAchievements = (profileData?.achievements ?? []).filter(
    (a) => a.unlocked
  ).length;

  return (
    <div className="min-h-dvh overflow-x-clip" style={{ backgroundColor: 'var(--surface-page)' }}>
      {/* Barra superior minimalista */}
      <header
        className="border-b px-4 py-3"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Link
            href={isAuthenticated ? '/profile' : '/'}
            className="inline-flex items-center gap-2 text-sm font-semibold transition-opacity hover:opacity-80"
            style={{ color: 'var(--text-primary)' }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>75 Days Challenge</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link
                href="/profile"
                className="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  borderColor: 'var(--border-control)',
                  color: 'var(--text-primary)',
                }}
              >
                {isOwnProfile ? 'Editar mi perfil' : 'Ir a mi perfil'}
              </Link>
            ) : (
              <Link
                href="/register"
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--accent-fill)',
                  color: 'var(--on-accent)',
                }}
              >
                Empezar mi reto
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
        <ProfileThemeShell
          themeId={profile.cosmetics.profileTheme ?? 'none'}
          themeConfig={profile.cosmetics.profileThemeConfig ?? null}
          className="p-3 sm:p-6"
        >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
          {/* Tarjeta principal estilo Steam */}
          <section className={`pv2-card overflow-hidden ${finishClass}`}>
            <div className="relative h-[176px] w-full overflow-hidden">
              {profile.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.bannerUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : profile.cosmetics.banner !== 'none' ? (
                <ProfileBannerArt banner={profile.cosmetics.banner} />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    backgroundColor: 'var(--surface-inset)',
                    backgroundImage:
                      'radial-gradient(circle at 28% 28%, color-mix(in srgb, var(--accent-fill) 28%, transparent), transparent 62%), radial-gradient(circle at 80% 72%, color-mix(in srgb, var(--accent-fill) 16%, transparent), transparent 55%)',
                  }}
                />
              )}
            </div>

            <div
              className="relative z-10 -mt-7 min-w-0 rounded-t-[28px] border-t px-5 pb-5"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex justify-center">
                <div className="relative -mt-10">
                  {avatarOverlay ? (
                    <div className="ptheme-avatar-wrap pointer-events-none absolute inset-0 z-30 rounded-full">
                      {avatarOverlay}
                    </div>
                  ) : null}
                  <AvatarFrame frame={profile.cosmetics.avatarFrame} size="lg">
                    <div
                      className="flex h-full w-full items-center justify-center overflow-hidden rounded-full text-xl font-semibold uppercase"
                      style={{
                        backgroundColor: 'var(--surface-inset)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      {profile.avatarUrl && !avatarError ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={profile.avatarUrl}
                          alt={profile.name || profile.handle}
                          className="h-full w-full object-cover"
                          onError={() => setAvatarError(true)}
                        />
                      ) : (
                        getInitial(profile.name || profile.handle)
                      )}
                    </div>
                  </AvatarFrame>
                </div>
              </div>

              <div className="mt-3 flex min-w-0 flex-col items-center text-center">
                <h1
                  className="max-w-full text-2xl font-semibold leading-tight tracking-[-0.025em] [overflow-wrap:anywhere]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {profile.name.trim() || `@${profile.handle}`}
                </h1>

                <p className="mt-0.5 max-w-full truncate text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  @{profile.handle}
                </p>

                {profile.cosmetics.titleLabel ? (
                  <span
                    className="mt-1 max-w-full text-xs font-semibold tracking-wide [overflow-wrap:anywhere]"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    {profile.cosmetics.titleLabel}
                  </span>
                ) : null}

                <div className="mt-2.5 flex max-w-full flex-wrap items-center justify-center gap-2">
                  <span className="pv2-chip inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 text-center [overflow-wrap:anywhere]">
                    <Shield size={13} className="shrink-0" aria-hidden="true" />
                    <span>Nivel {profile.level} · {profile.rankTitle}</span>
                  </span>
                  {hasFeature(profile.planTier, 'eliteBadge') ? (
                    <span
                      data-testid="elite-badge"
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
                      style={{
                        borderColor: 'color-mix(in srgb, var(--accent-fill) 65%, var(--border-subtle))',
                        backgroundColor: 'color-mix(in srgb, var(--accent-fill) 18%, var(--surface-card))',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Crown size={12} strokeWidth={2.25} aria-hidden="true" />
                      <span>Elite</span>
                    </span>
                  ) : null}
                </div>

                {/* Barra de progreso de XP */}
                <div className="mx-auto mt-3 w-full max-w-[260px]">
                  <div
                    className="mb-1 flex items-center justify-between text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="pv2-num">{formatInteger(profile.totalXp)} XP totales</span>
                    <span>{profile.progressPercent}%</span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--surface-inset)' }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${clampPercent(profile.progressPercent, 100)}%`,
                        backgroundColor: 'var(--accent-fill)',
                      }}
                    />
                  </div>
                </div>

                {memberSinceLabel ? (
                  <p className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Miembro desde {memberSinceLabel}
                  </p>
                ) : null}

                {/* Chips fijados */}
                {profile.pinnedAchievements.length > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                    {profile.pinnedAchievements.map((pin) => {
                      const PinIcon = getAchievementIcon(pin.code || '', pin.title);
                      const tierColor =
                        pin.tier === 'platinum'
                          ? '#f43f5e'
                          : pin.tier === 'gold'
                            ? '#c084fc'
                            : pin.tier === 'silver'
                              ? '#38bdf8'
                              : '#f59e0b';
                      return (
                        <span
                          key={pin.code || pin.title}
                          className="pv2-chip inline-flex items-center gap-1.5 text-[11px]"
                          style={{
                            borderColor: `color-mix(in srgb, ${tierColor} 40%, var(--border-subtle))`,
                          }}
                        >
                          <PinIcon
                            size={12}
                            strokeWidth={1.8}
                            style={{ color: tierColor }}
                            aria-hidden="true"
                          />
                          <span>{pin.title}</span>
                        </span>
                      );
                    })}
                  </div>
                ) : null}

                {profile.quote ? (
                  <p
                    className="mx-auto mt-3 max-w-[34ch] text-sm leading-relaxed [overflow-wrap:anywhere]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    “{profile.quote}”
                  </p>
                ) : null}
              </div>

              {/* 3 estadísticas clave */}
              <div
                className="mt-5 grid grid-cols-3 divide-x border-t pt-4 text-center"
                style={{ borderColor: 'var(--divider)' }}
              >
                <div className="px-2">
                  <p className="pv2-num text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {formatInteger(profile.stats.maxStreak)}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Racha máx
                  </p>
                </div>
                <div className="px-2" style={{ borderColor: 'var(--divider)' }}>
                  <p className="pv2-num text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {formatInteger(profile.stats.challengesCompleted)}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Retos 75
                  </p>
                </div>
                <div className="px-2" style={{ borderColor: 'var(--divider)' }}>
                  <p className="pv2-num text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {formatInteger(profile.achievements.unlockedCount)}/{formatInteger(profile.achievements.totalCount)}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Logros
                  </p>
                </div>
              </div>

              {isAuthenticated && !isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => void handleToggleCompare()}
                  disabled={loadingCompare}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: showCompare ? 'var(--accent-fill)' : 'var(--surface-inset)',
                    borderColor: showCompare ? 'var(--accent-fill)' : 'var(--border-subtle)',
                    color: showCompare ? 'var(--on-accent)' : 'var(--text-primary)',
                  }}
                >
                  <ArrowLeftRight size={14} aria-hidden="true" />
                  {loadingCompare
                    ? 'Cargando comparación...'
                    : showCompare
                      ? 'Ocultar comparación'
                      : 'Comparar con mi perfil'}
                </button>
              ) : null}
            </div>
          </section>

          {/* Columna derecha: Comparativa + Reto activo + Vitrina de logros */}
          <div className="space-y-5">
            {showCompare && authUser ? (
              <section className="pv2-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Comparativa directa
                  </h2>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Vos vs @{profile.handle}
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {[
                    {
                      label: 'Nivel',
                      mine: myLevel,
                      theirs: profile.level,
                    },
                    {
                      label: 'XP Total',
                      mine: myTotalXp,
                      theirs: profile.totalXp,
                    },
                    {
                      label: 'Días completados',
                      mine: myDaysCompleted,
                      theirs: profile.stats.totalDaysCompleted,
                    },
                    {
                      label: 'Retos 75',
                      mine: myChallengesCompleted,
                      theirs: profile.stats.challengesCompleted,
                    },
                    {
                      label: 'Logros desbloqueados',
                      mine: myUnlockedAchievements,
                      theirs: profile.achievements.unlockedCount,
                    },
                  ].map((row) => {
                    const iLead = row.mine > row.theirs;
                    const theyLead = row.theirs > row.mine;
                    return (
                      <div
                        key={row.label}
                        className="pv2-inset grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3.5 py-2.5 text-sm"
                      >
                        <div className="text-left">
                          <span
                            className="pv2-num font-semibold"
                            style={{
                              color: iLead ? 'var(--status-success)' : 'var(--text-primary)',
                            }}
                          >
                            {formatInteger(row.mine)}
                          </span>
                          <span className="ml-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Vos
                          </span>
                        </div>
                        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {row.label}
                        </span>
                        <div className="text-right">
                          <span className="mr-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            @{profile.handle}
                          </span>
                          <span
                            className="pv2-num font-semibold"
                            style={{
                              color: theyLead ? 'var(--accent-text)' : 'var(--text-primary)',
                            }}
                          >
                            {formatInteger(row.theirs)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {profile.stats.activeChallenge ? (
              <section className="pv2-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: 'var(--surface-inset)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Flame size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Reto activo · Dificultad {profile.stats.activeChallenge.difficulty}
                      </h2>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Día {profile.stats.activeChallenge.currentDay} de 75 · Racha actual de{' '}
                        {pluralize(profile.stats.activeChallenge.streak, 'día', 'días')}
                      </p>
                    </div>
                  </div>
                  <span className="pv2-num text-sm font-semibold" style={{ color: 'var(--accent-text)' }}>
                    {Math.round((profile.stats.activeChallenge.currentDay / 75) * 100)}%
                  </span>
                </div>
              </section>
            ) : null}

            {/* Vitrina de logros desbloqueados */}
            <section className="pv2-card p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy size={17} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Logros desbloqueados ({formatInteger(profile.achievements.unlockedCount)})
                  </h2>
                </div>
                <span className="shrink-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {pluralize(profile.stats.totalDaysCompleted, 'día', 'días')}{' '}
                  {profile.stats.totalDaysCompleted === 1 ? 'total' : 'totales'}
                </span>
              </div>

              {profile.achievements.items.length === 0 ? (
                <p className="mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                  Todavía no hay logros desbloqueados en este perfil.
                </p>
              ) : (
                <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {profile.achievements.items.map((ach) => {
                    const tierInfo = TIER_LABEL[ach.tier] ?? TIER_LABEL.bronze;
                    return (
                      <li key={ach.id} className="pv2-inset p-3">
                        <div className="flex items-start gap-3">
                          <AchievementIcon
                            id={ach.code || ach.id}
                            title={ach.title}
                            unlocked
                            size={18}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                className="text-sm font-semibold [overflow-wrap:anywhere]"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {ach.title}
                              </h3>
                              <CheckCircle2
                                size={15}
                                style={{ color: 'var(--status-success)' }}
                                className="mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                              <span style={{ color: tierInfo.color }}>{tierInfo.label}</span>
                              <span style={{ color: 'var(--accent-text)' }}>
                                +{formatInteger(ach.xpReward)} XP
                              </span>
                            </div>
                            {ach.description ? (
                              <p
                                className="mt-1 line-clamp-2 text-xs"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {ach.description}
                              </p>
                            ) : null}
                            {ach.unlockedAt ? (
                              <p className="pv2-mono mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {formatShortDate(ach.unlockedAt)}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
        </ProfileThemeShell>
      </main>
    </div>
  );
}
