ALTER TABLE "UserHealthProfile" ADD COLUMN IF NOT EXISTS "dailyWaterGoalMl" INTEGER NOT NULL DEFAULT 2500;

CREATE TABLE IF NOT EXISTS "HydrationLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "amountMl" INTEGER NOT NULL,
  "drinkType" TEXT NOT NULL DEFAULT 'water',
  "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HydrationLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "HydrationLog_userId_date_idx" ON "HydrationLog"("userId", "date");
CREATE INDEX IF NOT EXISTS "HydrationLog_userId_loggedAt_idx" ON "HydrationLog"("userId", "loggedAt");
