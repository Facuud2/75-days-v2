-- Idempotent migration for Cosmetics Store, Spendable Points, Banners & Exclusive Global Themes

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "cosmeticPoints" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "planTier" TEXT NOT NULL DEFAULT 'basico',
  ADD COLUMN IF NOT EXISTS "planUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "equippedAvatarFrame" TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS "equippedCardFinish" TEXT NOT NULL DEFAULT 'matte',
  ADD COLUMN IF NOT EXISTS "equippedBanner" TEXT,
  ADD COLUMN IF NOT EXISTS "equippedTheme" TEXT,
  ADD COLUMN IF NOT EXISTS "equippedTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "pinnedAchievementCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "publicHandle" TEXT,
  ADD COLUMN IF NOT EXISTS "isPublicProfile" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "publicShowChallenge" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS "User_publicHandle_key" ON "User"("publicHandle");

CREATE TABLE IF NOT EXISTS "UserCosmetic" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "cosmeticId" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'purchase',
  "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserCosmetic_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserCosmetic_userId_cosmeticId_key"
  ON "UserCosmetic"("userId", "cosmeticId");

CREATE INDEX IF NOT EXISTS "UserCosmetic_userId_idx"
  ON "UserCosmetic"("userId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'UserCosmetic_userId_fkey'
  ) THEN
    ALTER TABLE "UserCosmetic"
      ADD CONSTRAINT "UserCosmetic_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill spendable cosmeticPoints from existing totalXp for users who haven't spent anything yet
UPDATE "User"
SET "cosmeticPoints" = "totalXp"
WHERE "cosmeticPoints" = 0 AND "totalXp" > 0;
