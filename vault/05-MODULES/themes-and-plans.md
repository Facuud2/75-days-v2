---
status: active
updated: 2026-12-14
scope: module-themes-and-plans
project: 75-days-v2
---

# Membership Plans & Theme System

## Membership Plans (`basico` / `pro` / `elite`)

Currently in testing mode without payment gateway; users can switch tiers freely to test entitlements, AI quotas, and non-destructive downgrades.

### Key Paths

- **Source of Truth**: `apps/frontend/lib/plans/entitlements.ts` (`PLAN_ENTITLEMENTS`, `PLAN_CATALOG`, `normalizePlanTier`, `hasFeature`, `getPlanLimit`, `requiredTierForFeature`)
- **Server Enforcement**: `apps/frontend/lib/server/utils/planTier.ts` (`getUserPlanTier` with 15s TTL cache, `buildFeatureDeniedResponse`), `apps/frontend/lib/server/http.ts` (`RouteOptions.requiredFeature` -> `403 PLAN_FEATURE_REQUIRED`), `apps/frontend/lib/server/rateLimit.ts` (`enforceUserAiQuota` -> `403 PLAN_AI_QUOTA_EXCEEDED` using Redis key `ai-daily:${userId}:${YYYY-MM-DD}`)
- **API**: `GET /api/users/plan`, `PATCH /api/users/plan`
- **DB (`core.schema.prisma`)**: `User.planTier` (`"basico" | "pro" | "elite"`, default `"basico"`), `User.planUpdatedAt`

### Tier Matrix

| Capability | `basico` | `pro` | `elite` |
|---|---|---|---|
| 75-Day Challenge & core habits | Full | Full | Full |
| Daily AI quota | 3/day | 25/day | 100/day |
| Workout routines | Up to 3 | Unlimited | Unlimited |
| Custom foods | Up to 3 | Unlimited | Unlimited |
| Active side quests | Up to 2 | Up to 5 | Unlimited |
| Stats history window | 14 days | 90 days | Unlimited |
| Hydration, fasting, meal routines, detailed macros, Strava, extra palettes | Locked | Included | Included |
| Advanced telemetry (`ProfileVisualBoard`) & `eliteBadge` | Locked | Locked | Included |

### Non-Destructive Downgrade

Existing routines, custom foods, quests, fasts, and hydration logs are never deleted on downgrade. Excess items and locked `<FeatureGate>` modules render in `grayscale opacity-60` with a tier badge and open `MembershipSheet` on tap.

## Theme & Palette System

- **Stores**: `apps/frontend/store/useThemeStore.ts`, `useThemePreviewStore.ts`
- **Theme Packs & Resolution**: `apps/frontend/lib/themes/` (`profileThemePackA.tsx`, `profileThemePackB.tsx`, `profileThemePalette.ts`, `profileThemes.ts`, `profileThemeTypes.ts`, `resolveProfileThemeState.tsx`), `apps/frontend/styles/profile-themes-pack-{a,b}.css`
- **UI**: `components/AppThemeSync.tsx`, `components/profile/{ColorPaletteSection,CustomizeProfileSheet,GlobalThemePreviewBar,ProfileThemePreviewBar}.tsx`
- **Rules**: Extra/custom color palettes require `pro`+. Intensity controls were removed in favor of standard theme defaults (`75a1483`). App shell remains above theme backdrop in all modes (`a128562`).
