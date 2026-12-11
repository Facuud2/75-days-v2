-- Add timezone locking columns to User.
-- These fields back the server-authoritative day boundary used by challenge,
-- squad and daily-reset logic. They were added to the Prisma schema with the
-- Squad/timezone feature but no migration was generated, so production never
-- received the columns and every full-row User query failed with 500.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "timezoneOffset" INTEGER,
  ADD COLUMN IF NOT EXISTS "timezoneUpdatedAt" TIMESTAMP(3);
