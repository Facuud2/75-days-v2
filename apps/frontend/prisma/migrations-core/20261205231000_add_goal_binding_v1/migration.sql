ALTER TABLE IF EXISTS "GoalTemplate"
ADD COLUMN IF NOT EXISTS "binding" JSONB;

ALTER TABLE IF EXISTS "DailyGoal"
ADD COLUMN IF NOT EXISTS "binding" JSONB;

ALTER TABLE IF EXISTS "PeriodGoalProgress"
ADD COLUMN IF NOT EXISTS "binding" JSONB;

ALTER TABLE IF EXISTS "SideQuestTaskTemplate"
ADD COLUMN IF NOT EXISTS "binding" JSONB;

ALTER TABLE IF EXISTS "SideQuestTask"
ADD COLUMN IF NOT EXISTS "binding" JSONB;

UPDATE "GoalTemplate"
SET "binding" = jsonb_build_object(
  'version', 1,
  'kind', CASE WHEN "metricSource" = 'manual' THEN 'manual' ELSE 'metric' END,
  'source', "metricSource",
  'aggregation', CASE
    WHEN "metricSource" IN ('nutrition_meals', 'workout_sessions') THEN 'count'
    WHEN "metricSource" = 'weight_target_kg' THEN 'latest'
    WHEN "metricSource" = 'weight_loss_kg' THEN 'delta'
    ELSE 'sum'
  END,
  'comparison', COALESCE("completionOperator", 'gte'),
  'filters', CASE
    WHEN "sportFilter" IS NOT NULL THEN jsonb_build_object('sport', "sportFilter")
    ELSE '{}'::jsonb
  END
)
WHERE "binding" IS NULL AND "metricSource" IS NOT NULL AND "metricSource" <> 'manual';

UPDATE "GoalTemplate"
SET "binding" = '{"version":1,"kind":"manual"}'::jsonb
WHERE "binding" IS NULL AND "metricSource" = 'manual';

UPDATE "DailyGoal" AS daily
SET "binding" = template."binding"
FROM "GoalTemplate" AS template
WHERE daily."binding" IS NULL AND daily."templateId" = template."id" AND template."binding" IS NOT NULL;

UPDATE "PeriodGoalProgress" AS period
SET "binding" = template."binding"
FROM "GoalTemplate" AS template
WHERE period."binding" IS NULL AND period."templateId" = template."id" AND template."binding" IS NOT NULL;

