-- Align Achievement columns and indexes with core schema
DROP INDEX IF EXISTS "Achievement_userId_title_key";

ALTER TABLE "Achievement"
  ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'challenge',
  ADD COLUMN IF NOT EXISTS "code" TEXT,
  ADD COLUMN IF NOT EXISTS "tier" TEXT NOT NULL DEFAULT 'bronze',
  ADD COLUMN IF NOT EXISTS "xpReward" INTEGER NOT NULL DEFAULT 50;

CREATE INDEX IF NOT EXISTS "Achievement_userId_unlocked_idx" ON "Achievement"("userId", "unlocked");
CREATE UNIQUE INDEX IF NOT EXISTS "Achievement_userId_code_key" ON "Achievement"("userId", "code");
CREATE INDEX IF NOT EXISTS "Challenge_userId_isActive_idx" ON "Challenge"("userId", "isActive");
CREATE INDEX IF NOT EXISTS "DailyGoal_dailyLogId_idx" ON "DailyGoal"("dailyLogId");
CREATE INDEX IF NOT EXISTS "GoalTemplate_challengeId_isActive_idx" ON "GoalTemplate"("challengeId", "isActive");
CREATE INDEX IF NOT EXISTS "SideQuest_userId_completed_idx" ON "SideQuest"("userId", "completed");
CREATE INDEX IF NOT EXISTS "SideQuest_userId_startedAt_idx" ON "SideQuest"("userId", "startedAt");
CREATE INDEX IF NOT EXISTS "SideQuestTaskTemplate_templateId_idx" ON "SideQuestTaskTemplate"("templateId");
