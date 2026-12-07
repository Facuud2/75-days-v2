-- Add task privacy flag to GoalTemplate, DailyGoal, PeriodGoalProgress, SideQuest
ALTER TABLE "GoalTemplate" ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DailyGoal" ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PeriodGoalProgress" ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SideQuest" ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;

-- Create Squad table
CREATE TABLE IF NOT EXISTS "Squad" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "maxMembers" INTEGER NOT NULL DEFAULT 2,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Squad_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Squad_inviteCode_key" ON "Squad"("inviteCode");
CREATE INDEX IF NOT EXISTS "Squad_status_idx" ON "Squad"("status");

-- Create SquadMember table
CREATE TABLE IF NOT EXISTS "SquadMember" (
    "id" TEXT NOT NULL,
    "squadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shareWeight" BOOLEAN NOT NULL DEFAULT false,
    "shareNutritionDetails" BOOLEAN NOT NULL DEFAULT false,
    "sharePhotos" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SquadMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SquadMember_squadId_userId_key" ON "SquadMember"("squadId", "userId");
CREATE INDEX IF NOT EXISTS "SquadMember_userId_idx" ON "SquadMember"("userId");

-- Create SquadDailySnapshot table
CREATE TABLE IF NOT EXISTS "SquadDailySnapshot" (
    "id" TEXT NOT NULL,
    "squadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "challengeDay" INTEGER NOT NULL DEFAULT 1,
    "difficulty" TEXT NOT NULL DEFAULT 'Medium',
    "status" TEXT NOT NULL,
    "goalsCompleted" INTEGER NOT NULL DEFAULT 0,
    "goalsTotal" INTEGER NOT NULL DEFAULT 0,
    "completionPct" INTEGER NOT NULL DEFAULT 0,
    "sideQuestsCompleted" INTEGER NOT NULL DEFAULT 0,
    "steps" INTEGER NOT NULL DEFAULT 0,
    "workoutMin" INTEGER NOT NULL DEFAULT 0,
    "dietCompliant" BOOLEAN NOT NULL DEFAULT false,
    "workoutCompliant" BOOLEAN NOT NULL DEFAULT false,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "rank" INTEGER NOT NULL DEFAULT 1,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SquadDailySnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SquadDailySnapshot_squadId_date_userId_key" ON "SquadDailySnapshot"("squadId", "date", "userId");
CREATE INDEX IF NOT EXISTS "SquadDailySnapshot_squadId_date_idx" ON "SquadDailySnapshot"("squadId", "date");
CREATE INDEX IF NOT EXISTS "SquadDailySnapshot_userId_date_idx" ON "SquadDailySnapshot"("userId", "date");

-- Foreign keys (idempotent guards)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Squad_createdById_fkey') THEN
        ALTER TABLE "Squad" ADD CONSTRAINT "Squad_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SquadMember_squadId_fkey') THEN
        ALTER TABLE "SquadMember" ADD CONSTRAINT "SquadMember_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SquadMember_userId_fkey') THEN
        ALTER TABLE "SquadMember" ADD CONSTRAINT "SquadMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SquadDailySnapshot_squadId_fkey') THEN
        ALTER TABLE "SquadDailySnapshot" ADD CONSTRAINT "SquadDailySnapshot_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SquadDailySnapshot_userId_fkey') THEN
        ALTER TABLE "SquadDailySnapshot" ADD CONSTRAINT "SquadDailySnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
