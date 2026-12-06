ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "totalXp" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "level" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS "XpEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "isCrit" BOOLEAN NOT NULL DEFAULT false,
  "rarity" TEXT,
  "meta" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "XpEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "XpEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "XpEvent_userId_sourceKey_key"
ON "XpEvent"("userId", "sourceKey");

CREATE INDEX IF NOT EXISTS "XpEvent_userId_createdAt_idx"
ON "XpEvent"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "XpEvent_userId_source_idx"
ON "XpEvent"("userId", "source");
