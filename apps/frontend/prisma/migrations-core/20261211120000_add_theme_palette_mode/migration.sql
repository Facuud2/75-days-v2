-- Palette policy: how the equipped profile theme and the user's colour palette
-- interact. `palette` (default) keeps the chosen palette across the whole app
-- and lets the theme contribute effects only; `theme` is the strict mode where
-- the theme palette paints the app and base palettes are locked.
-- Idempotent so it can be re-applied safely in production.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "paletteMode" TEXT NOT NULL DEFAULT 'palette';
