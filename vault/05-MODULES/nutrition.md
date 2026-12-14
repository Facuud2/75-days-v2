---
status: active
updated: 2026-12-14
scope: module-nutrition
project: 75-days-v2
---

# Nutrition Module

## Purpose & Core Rule

Log daily meals (breakfast, lunch, dinner, snack), calories, macros (including progressive fiber/sugar), custom recipes, intermittent fasting, meal routines, and timestamped hydration with zero-friction mobile capture (BitePal-style AI camera/voice/text scanner).

## Key Paths

- **Page**: `apps/frontend/app/nutrition/page.tsx`
- **Components**: `MealPhotoAnalyzer.tsx` (`CAMERA`, `TEXT_INPUT`, `ANALYZING`, `REVIEW`), `LogMealModal.tsx`, `EditMealModal.tsx`, `HydrationCard.tsx`, `HydrationSheet.tsx`
- **Utils**: `apps/frontend/lib/utils/mealMath.ts` (`computeMealTotals`, `scaleMealItemByGrams`, `attachBaseDensity`, `roundMacro`), `apps/frontend/lib/utils/image.ts` (`compressImageForAI`, `captureVideoFrameForAI`)
- **Server Controllers & Services**:
  - `apps/frontend/lib/server/controllers/health/`: `nutritionController.ts`, `customFoodController.ts`, `fastingController.ts`, `hydrationController.ts`, `mealRoutineController.ts`
  - `apps/frontend/lib/server/services/geminiService.ts` (`analyzeMealInput` with Zod schema `aiMealRawResponseSchema`)
  - `apps/frontend/lib/server/controllers/core/aiController.ts` (`analyzeMeal`)
  - `hydrationGoalSync.ts` (syncs daily `HydrationLog` ml total into numeric water `DailyGoal` in `DailyLog`)
- **API Routes**:
  - `/api/nutrition/meals`, `/api/nutrition/meals/[param]`, `/api/nutrition/goals`
  - `/api/nutrition/custom-foods`, `/api/nutrition/custom-foods/[id]`, `/api/nutrition/custom-foods/ingredients`
  - `/api/nutrition/fasting`, `/api/nutrition/fasting/{active, start, end}`
  - `/api/nutrition/hydration`, `/api/nutrition/hydration/[id]`, `/api/nutrition/hydration/goal`
  - `/api/nutrition/routines`, `/api/nutrition/routines/[id]`, `/api/nutrition/routines/[id]/apply`
  - `/api/ai/{analyze-meal, meal-recommendations, transcribe}`

## Contracts & Rules

- **Prisma Models (`health.schema.prisma`)**: `UserHealthProfile`, `MealEntry`, `MealEntryFoodItem`, `MealRoutine`, `MealRoutineItem`, `Ingredient`, `CustomFood`, `CustomFoodIngredient`, `FastingSession`, `HydrationLog`.
- **Bromatological Precision**: `mealMath.ts` retains unrounded floating-point `baseDensity` per gram internally and rounds only at display/save boundaries to prevent drift. Gemini prioritizes canonical DB `Ingredient` rows first and USDA FoodData Central (edible net weight, cooked vs. raw) second.
- **Fiber & Sugar**: Stored in `MealEntry.fiberG` and `MealEntry.sugarG`; shown on a secondary line only when `> 0`, without altering total `carbG`.
- **Plan Gating**: `basico` capped at 3 custom foods; detailed hydration, fasting, meal routines, and detailed macros require `pro` or `elite`. `POST /api/nutrition/fasting/end` remains open on downgrade so users are never stuck in an active fast.
