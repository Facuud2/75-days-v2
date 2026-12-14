---
status: active
updated: 2026-12-14
scope: module-auth-and-data
project: 75-days-v2
---

# Auth, Core Challenge & Data Layer

## Authentication & HTTP Wrapper

- **Mechanisms**: Email/password (`bcryptjs`) and Google OAuth 2.0 (`GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`).
- **Session**: Stateless HS256 JWT (7-day expiry, payload `{ id }`), stored in browser `localStorage` (`auth-storage`) and sent as `Authorization: Bearer <token>`.
- **Server Wrapper**: `handleRoute` in `apps/frontend/lib/server/http.ts` centralizes JWT verification, `INTERNAL_API_KEY` validation, Upstash Redis rate limiting & AI quotas, payload limits, production dev-route blocking (`/api/dev/*`), and `requiredFeature` plan checks.
- **Auth Routes**: `/api/auth/{register, login, google, me, onboarding-status, complete-onboarding}`.

## Dual-Database Data Layer

- **Core DB (`75days`, `apps/frontend/prisma/core.schema.prisma`)**: `User`, `UserCosmetic`, `Challenge`, `GoalTemplate`, `DailyLog`, `DailyGoal`, `PeriodGoalProgress`, `SideQuest`, `SideQuestTemplate`, `SideQuestTaskTemplate`, `SideQuestRun`, `SideQuestTask`, `SideQuestTaskLog`, `Achievement`, `XpEvent`, `Squad`, `SquadMember`, `SquadDailySnapshot`.
- **Health DB (`75days_health`, `apps/frontend/prisma/health.schema.prisma`)**: `UserHealthProfile`, `MealEntry`, `MealEntryFoodItem`, `MealRoutine`, `MealRoutineItem`, `WorkoutEntry`, `WorkoutExercise`, `WorkoutSet`, `WorkoutRoutine`, `RoutineExercise`, `TrainingPlan`, `TrainingPlanSlot`, `CustomExercise`, `Ingredient`, `CustomFood`, `CustomFoodIngredient`, `FastingSession`, `DailySteps`, `HydrationLog`.
- **Migrations**: Versioned SQL in `prisma/migrations-core/` and `prisma/migrations-health/`. Verify live Neon parity with `apps/frontend/scripts/check-schema-drift.mjs`.

## Challenge Lifecycle & Client Stores

- **Challenge Difficulties**: `Soft`, `Medium`, `Hard`, `Custom`. Only one `Challenge` may be active per user.
- **Day Closing**: Client calls `POST /api/logs/check-reset` on load; closes prior pending days as `fail`, updates streak, and initializes today's `DailyLog` (`pending` | `success` | `fail`; 10 points per completed day).
- **Zustand Stores (`apps/frontend/store/`)**: `useAuthStore`, `useChallengeStore`, `useHealthStore`, `useActiveWorkoutStore`, `useQuestStore`, `useSquadStore`, `useThemeStore`, `useThemePreviewStore`, `useSettingsStore`, `useUIStore`.
- **Sync & Health**: `/api/sync`, `/api/sync/[date]`, `/api/health` (`?deep=1` checks both Neon DBs), `/api/internal/summary/[userId]/[date]`.
