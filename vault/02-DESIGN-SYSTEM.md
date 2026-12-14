---
status: active
updated: 2026-12-14
scope: design-system
project: 75-days-v2
---

# Design System

Sources: `design-system/75-days-challenge/MASTER.md`, `design-system/75-days-challenge/pages/squad.md`, `PRODUCT.md`, `apps/frontend/app/globals.css`, `apps/frontend/lib/themes/`.

## Core Identity & Themes

- **Default Identity**: **Rose / Neon** (Pink Neon default; Fitness orange/green, Bamboo Green, and custom palettes are user-selectable via `useThemeStore`).
- **Dual Mode Support**: Mandatory **dark** (default) and **light** modes via `@custom-variant dark` and `html[data-appearance="light"]` / `.dark`.
- **Profile & Global Themes**: Profile theme packs (`profileThemePackA.tsx`, `profileThemePackB.tsx`, `styles/profile-themes-pack-a.css`, `styles/profile-themes-pack-b.css`) and global theme preview (`GlobalThemePreviewBar`, `ProfileThemePreviewBar`). Standard theme defaults are used (intensity controls removed).
- **Semantic Tokens**: Always use semantic CSS variables (`--accent-fill`, `--accent-text`, `--on-accent`, `--surface-page`, `--surface-card`, `--surface-raised`, `--text-muted`, `--divider`, `--status-success`, `--status-danger`, `--status-warning`, `--focus-ring`, `--radius-card` 16px, `--radius-sheet` 24px, `--radius-control` 12px).

## Mobile-First & Accessibility Rules

- **Viewport**: Built for `375px` up to desktop (`1024px+`) with zero horizontal overflow (`viewportFit: 'cover'`, `interactiveWidget: 'resizes-content'`, `100dvh`, `overscroll-behavior: none`).
- **Touch Targets**: Minimum `44×44px` (`min-h-11` / `hit-44`) with `:active` feedback (`active:scale-[0.97]` or `active:bg-[var(--surface-raised)]`) and `focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]`.
- **Inputs**: Minimum `16px` (`text-base sm:text-sm`) on touch devices to prevent iOS Safari auto-zoom.
- **Typography**: `tabular-nums` for all numeric metrics/scores. Minimum readable floor `12px` (`text-xs`). Never use `text-[9px]`–`text-[11px]`.
- **Motion**: Respect `prefers-reduced-motion` (`MotionConfig reducedMotion="user"`, `motion-reduce:animate-none`). No `back.out` springs or load staggers in operational UI.
- **Contrast**: Minimum WCAG AA `4.5:1` in **both** dark and light modes.

## Prohibitions

- **Never use low-contrast white text on `rose-500` surfaces** or invertible `text-white` / `text-zinc-950` / `bg-white` on fixed-color surfaces in light mode (since `data-appearance="light"` inverts `--color-white` and `--color-zinc-950`). Use `--on-accent`, `#ffffff`, or `#111111`.
- **Never hardcode status hexes** (e.g., `#10b981`); use `var(--status-success)`.
- **No hover layout shifts** (e.g., `hover:scale-*` or `translateY` that moves layout).
- **No invented/mocked metrics**: display only real data from API/stores.

## Page Override: `/squad`

- **Form**: Broadcast Scorebug + Editorial List (`design-system/75-days-challenge/pages/squad.md`).
- **Max Box Depth <= 2**: Only one card (`SquadScorebug`, `rounded-2xl`, `p-4`); all other sections use flat lists with `divide-y divide-[var(--divider)]`.
- **Prohibited in `/squad`**: nested `border` + `bg-*` inside another `border` + `bg-*`, `rounded-3xl` outside bottom sheets, negative margin hacks (`-m-2`, `-mx-2`), text `< 12px`, and pill soup.
- **Required token**: `--accent-soft` (`color-mix(in srgb, var(--accent-fill) 16%, transparent)`).
