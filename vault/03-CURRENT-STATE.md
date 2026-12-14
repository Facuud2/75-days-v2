---
status: active
updated: 2026-12-14
scope: current-state
project: 75-days-v2
---

# Current State

## Recent Commits (up to `7614da9`)

- `7614da9`: `feat(themes,plans): align Pro entitlements/telemetry, opaque dashboard cards, UX audit fixes, and auto global theme mode`
- `75a1483`: `refactor(themes): remove theme intensity controls and use standard theme defaults`
- `a128562`: `fix(themes): keep app-shell above theme backdrop in all modes`
- `44f1267` / `8bad107` / `6b4cd7f` / `cf6c195`: Theme policy enforcement (palette vs. profile theme), strict mode fallback, persistent profile theme preview.
- `85fdf8a`: Compact swipeable toasts, modal avoidance, skeleton & dev panel fixes.

## Active Uncommitted Work (WIP on `main`)

Do not overwrite these in-progress files without checking `git diff`:
- **Themes & Layout**: `app/profile/page.tsx`, `components/AppThemeSync.tsx`, `components/Layout.tsx`, `components/profile/{BottomSheet,ColorPaletteSection,CustomizeProfileSheet,GlobalThemePreviewBar,ProfileHeader,ProfileThemePreviewBar}.tsx`, `lib/themes/{profileThemePackA,profileThemePackB}.tsx`, `store/{useThemePreviewStore,useThemeStore}.ts`, `styles/profile-themes-pack-{a,b}.css`, `tests/theme-policy.test.ts`.
- **Share Card & Scroll Lock**: `components/ShareProgressModal.tsx`, `lib/utils/{shareCardData,shareCardRenderer,shareCardTheme,scrollLock}.ts`, `tests/{share-card,scroll-lock}.test.ts`.
- **Challenge History**: `app/api/challenges/history/`, `lib/api/challenges.ts`, `lib/server/controllers/core/challengeController.ts`.

## Pending / Known Open Items

- **`/squad` Mobile Redesign**: Spec approved in `design-system/75-days-challenge/pages/squad.md` and `vault/04-DECISIONS/0007-squad-max-depth-2.md`; implementation pending.
- **Membership Roadmap**: Phase 3b (CSV/PDF clinical/sports reports, symptom/context log) and Phase 4 (Stripe/MercadoPago billing) not yet implemented.
- **Day Closing & Achievements**: Day reset (`check-reset`) is still client-triggered; achievements still recompute on profile read (`GET /api/users/profile`); internal `core`->`health` summary channel remains uncoupled from streak/points.
