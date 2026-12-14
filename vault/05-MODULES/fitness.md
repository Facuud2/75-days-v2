---
status: active
updated: 2026-12-14
scope: module-fitness
project: 75-days-v2
---

# Fitness Module

## Purpose & Core Rule

Track daily physical activity toward the 75-day challenge minimum (`requiredWorkoutMin`, default 45 min/day), manage workout routines and weekly/sequential training plans, and log live or external (Strava) sessions.

## Key Paths

- **Page**: `apps/frontend/app/fitness/page.tsx`
- **Components**: `apps/frontend/components/fitness/` (`TodayPlanHeroCard.tsx`, `FitnessSkeleton.tsx`, `WorkoutActivityRings.tsx`, `AiRoutinePlannerSheet.tsx`, `RoutinePreviewSheet`, `TrainingPlanBuilderSheet`, `RoutineBuilderSheet`, `WorkoutSessionDetailSheet`), `LogWorkoutModal`, `LiveWorkoutOverlay`
- **State**: `apps/frontend/store/useHealthStore.ts`, `useActiveWorkoutStore.ts`, `healthStepsBridge.ts`
- **Server Controllers & Services**:
  - `apps/frontend/lib/server/controllers/health/`: `workoutController.ts`, `routineController.ts`, `trainingPlanController.ts`, `customExerciseController.ts`, `stepsController.ts`, `stravaController.ts`
  - `apps/frontend/lib/server/services/exerciseMatcher.ts` (deterministic matching against catalog respecting `home` vs `gym`)
- **API Routes**:
  - `/api/workouts`, `/api/workouts/[param]`, `/api/workouts/{recent, overview, last-sets}`, `/api/workouts/exercise-history/[exerciseId]`
  - `/api/workouts/plans`, `/api/workouts/plans/[id]`
  - `/api/workouts/routines`, `/api/workouts/routines/[id]`
  - `/api/exercises/custom`, `/api/exercises/custom/[id]`
  - `/api/steps`, `/api/steps/goal`
  - `/api/strava/{auth, callback, status, sync}` (Pro/Elite)
  - `/api/ai/workout-plan`
- **Exercise Catalog**: `services/exercise-api/` (Cloudflare Worker + Hono + R2, 876 exercises) with static fallback `apps/frontend/public/data/exercises.es.json` when `NEXT_PUBLIC_EXERCISE_API_URL` is unset.

## Contracts & Rules

- **Prisma Models (`health.schema.prisma`)**: `WorkoutEntry`, `WorkoutExercise`, `WorkoutSet`, `WorkoutRoutine`, `RoutineExercise`, `TrainingPlan`, `TrainingPlanSlot`, `CustomExercise`, `DailySteps`.
- **Environments**: `En casa` / `Gimnasio` (indoor) or `Aire libre` (outdoor).
- **AI Planner (`AiRoutinePlannerSheet`)**: Supports weekly (`dayOfWeek` + `timeOfDay`) or sequential (`order: 0, 1, 2...`) plans, aligns cardio/step targets with active `Challenge` + `GoalTemplate`, and returns `status: 'needs_clarification'` rather than inventing missing equipment/structure.
- **Plan Limits**: `basico` capped at `maxWorkoutRoutines` = 3; Strava sync requires `pro` or `elite`.
