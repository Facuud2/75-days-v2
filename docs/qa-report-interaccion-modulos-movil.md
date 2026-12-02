# QA & Diagnóstico Técnico — Interacción entre Fitness, Nutrición, Misiones y Reto Principal (Vista Móvil 390×844)

**Fecha:** 2026-12-02  
**Viewport probado:** `390×844` (emulación móvil CDP, `mobile: true`, `deviceScaleFactor: 3`)  
**Entorno:** `http://localhost:3000` (Next.js App Router + Neon Core DB + Neon Health DB)

---

## 1. Respuesta directa a las dudas planteadas

### A. Registro de entrenamientos Indoor / Outdoor
- **Sí, se pueden registrar entrenamientos diferenciando entorno (`gym` / `home` = indoor, `outdoor` = aire libre)** tanto desde el modal rápido (`LogWorkoutModal`) como desde el rastreador en vivo (`WorkoutSetupWizard` → `CardioLiveView` / `ImmersiveStrengthStage`).
- **Correcciones aplicadas:**
  - [useActiveWorkoutStore.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/store/useActiveWorkoutStore.ts): Las sesiones en vivo ahora envían `environment` en `buildSubmissionPayload`, lo persisten en `localStorage` (`partialize`) y conservan el entorno de la rutina (`startFromRoutine`).
  - [LogWorkoutModal.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/LogWorkoutModal.tsx): Se incorporó un selector inline compacto de 3 columnas (`En gimnasio`, `En casa`, `Al aire libre`) disponible en modo rápido (`quickLog`), flujo normal y edición.
  - [LiveWorkoutOverlay.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/fitness/LiveWorkoutOverlay.tsx): Se reemplazó el estado numérico `overrideDurationMin` por estado de texto `overrideDurationInput` + `parsedOverrideDurationMin`, corrigiendo el bug donde escribir `45` sobre `1` dejaba `451`.

### B. ¿Los entrenamientos del módulo Fitness tienen interacción real con las Misiones y el Reto Principal?
- **Con el Reto Principal (Plan Soft / Medium / Hard / Custom):** **Sí, real y bidireccional.**
  - [workoutGoalSync.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/utils/workoutGoalSync.ts) y [workoutGoalMatcher.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/utils/workoutGoalMatcher.ts):
    - En **Hard**: entrenamientos `home`/`gym` acumulan minutos hacia **Primer Entrenamiento** (`>= 45 min`); entrenamientos `outdoor` acumulan hacia **Segundo Entrenamiento** (`>= 45 min`), o mediante la regla alternativa **O cumplir al menos 8000 pasos** (`altRequiredSteps: 8000`).
    - Al registrar un entrenamiento `indoor` (`gym`/`home`), `syncWorkoutsToChallengeGoals` consulta los pasos registrados en `SideQuest` activos del día mediante `evaluateSideQuestRun` (`externalSteps`) para **preservar** **Segundo Entrenamiento** completado por 8.000 pasos sin sobrescribirlo.
    - En **Soft** y **Custom**: metas semanales/mensuales y numéricas (minutos, km, pasos, calorías, sesiones) se recalculan automáticamente (excluyendo en `classifyExerciseGoal` metas numéricas cuya unidad no sea minutos).
- **Con las Misiones Secundarias (`SideQuest`):** **Sí, real y bidireccional.**
  - [goalInference.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/utils/goalInference.ts): `workout_steps` acepta tanto caminata como carrera (`walking` y `running`).
  - [dynamicGoalSync.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/utils/dynamicGoalSync.ts):
    - Calcula rangos reales semanales/mensuales (`getQuestTaskRangeStart`), soporta tareas booleanas de ejercicio (`indoor`/`outdoor`) y tareas de registro de pasos (`Registrar el total de pasos`).
    - **Protección de progreso manual:** Al sincronizar entrenamientos no basados en pasos (por ejemplo fuerza en gimnasio = `0` pasos estimados), `dynamicGoalSync` nunca pisa hacia abajo una tarea de pasos ya registrada/completada manualmente (`computed <= prevValue` o `totalStepsInRange <= 0`).
  - [stravaController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/stravaController.ts): Sincroniza metas y misiones tras importar actividades de Strava.

### C. ¿Las Misiones y la Nutrición tienen relación con el Reto Principal?
- **Nutrición ↔ Reto Principal:** **Sí, real y síncrona en servidor + cliente.**
  - [nutritionController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/nutritionController.ts) y [mealRoutineController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/mealRoutineController.ts): Esperan `syncHealthMetricsToGoals` y devuelven `goalSync` en alta, edición, borrado y aplicación de rutinas.
  - Metas booleanas de dieta (`Comer Saludable`, `Dieta Saludable`, `Dieta Estricta`): se completan cuando `0 < calorías consumidas <= meta diaria` (`dailyCalorieGoal`), y se revierten si se excede el tope o se eliminan las comidas.
  - [MealPhotoAnalyzer.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/MealPhotoAnalyzer.tsx) y [LogMealModal.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/LogMealModal.tsx): Se agregó entrada **Manual** directa sin requerir IA (`#manual-meal-form`, pill `"Manual"` en cámara y botón `"Ingresar calorías manualmente"` en teclado).
  - [dashboard/page.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/dashboard/page.tsx), [EditMealModal.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/EditMealModal.tsx) y `LogMealModal.tsx`: Se corrigió la revalidación SWR de `fetchProfileBundle(todayStr, { skipCoreProfile: true })` al montar el Dashboard y se movió `onSaved()` al `.then()` posterior a la mutación para evitar hidratar datos obsoletos tras editar o borrar comidas.
- **Misiones Secundarias ↔ Reto Principal:** **Conectadas con progreso y puntos bonus.**
  - [questChallengeSync.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/utils/questChallengeSync.ts), [questController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/questController.ts) y [useQuestStore.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/store/useQuestStore.ts):
    - Completar el día de una misión secundaria suma `+5 pts` al Reto Principal (`+25 pts` por ejecución completa) y los revierte si se desmarca.
    - Tareas compatibles de salud en misiones (como alcanzar `8.000 pasos` en **Caminante Constante**) propagan el avance al Reto Principal y completan la regla alternativa de **Segundo Entrenamiento**.
- **Visibilidad en Dashboard y modales móviles:**
  - [dashboard/page.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/dashboard/page.tsx): Badges en vivo en metas del reto (`Nutrición · X / Y kcal`, `Fitness · X / Y min indoor/outdoor`) y etiqueta `+5 pts reto` en tarjetas de Misiones Secundarias.
  - [SideQuestDetailModal.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/SideQuestDetailModal.tsx), [SideQuestsModal.tsx](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/SideQuestsModal.tsx), `LogMealModal.tsx` y `EditMealModal.tsx`: Montados con `createPortal(..., document.body)` para evitar recorte o desplazamiento fuera de viewport por el contenedor `<motion.div>` transformado de `Layout.tsx`.

---

## 2. Verificación automatizada final

- **Vitest (7 suites, 61 tests):** `61 passed (61)` — ejecutado tras la última edición:
  - [workout-goal-sync.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/workout-goal-sync.test.ts) (12 tests)
  - [module-interaction-sync.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/module-interaction-sync.test.ts) (9 tests)
  - [side-quest-dynamic.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/side-quest-dynamic.test.ts)
  - [goalInference.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/goalInference.test.ts) (11 tests)
  - [meal-routines-ai.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/meal-routines-ai.test.ts) (7 tests)
  - [phase1-optimistic-swr.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/phase1-optimistic-swr.test.ts)
  - [meal-photo-thumbnail.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/meal-photo-thumbnail.test.ts)
- **TypeScript (`npx tsc --noEmit`):** Exit code `0` (sin errores).

---

## 3. Resultados E2E en Vista Móvil (`390×844` con `browser-use`)

Pruebas ejecutadas sobre cuenta QA efímera en contexto CDP aislado (incógnito) con Plan **Hard** + **Caminante Constante (8K Steps)**, eliminada al finalizar vía `DELETE /api/users/account` (`200 OK`):

| Check | Flujo probado en 390×844 | Resultado | Overflow (`scrollWidth`) |
|---|---|---|---|
| **Check 1 — Portal de modales en viewport móvil** | Abrir `SideQuestDetailModal` y `LogMealModal` / `EditMealModal` desde `/dashboard` y `/nutrition` | **PASS** — Contenedor `role="dialog"` montado directamente bajo `BODY` (`top: 253.4px`, `bottom: 844px`, `left: 0`, `width: 390px`), sin desplazarse fuera del viewport | `390 / 390` (OK) |
| **Check 2 — Comida manual sin IA, límite calórico, borrado y SWR** | Acciones rápidas → `Registrar comida` → `Manual` → `"Ensalada proteica"` (`600 kcal`) → verificar pill + check → `"Hamburguesa doble"` (`1600 kcal`, total `2200 > 2000`) → verificar reversión → borrar `"Hamburguesa doble"` en `/nutrition` → recargar `/dashboard` | **PASS** — A `600 kcal` muestra `Nutrición · 600 / 2.000 kcal` y **Dieta Estricta** `completed: true`; a `2200 kcal` muestra `Nutrición · 2.200 / 2.000 kcal (excedido)` y **Dieta Estricta** revierte a `false`; tras borrar y revalidar SWR en `/dashboard` vuelve a `600 / 2.000 kcal` y **Dieta Estricta** `completed: true` | `390 / 390` (OK) |
| **Check 3 — Sync bidireccional SideQuest ↔ Reto (+5 pts + 8K pasos)** | Completar ambas tareas de **Caminante Constante (8K Steps)** (`8.000 / 8.000 pasos` + `Registrar el total de pasos`) en `SideQuestDetailModal` | **PASS** — Misión pasa a `Hoy listo` (`2/2 tareas · +5 pts reto`), el Reto suma `+5` puntos (`points: 5`) y **Segundo Entrenamiento** queda completado vía 8.000 pasos | `390 / 390` (OK) |
| **Check 4 — LiveWorkoutOverlay duración exacta (`45 min`) y convivencia de módulos** | `/fitness` → sesión libre → `Terminar` → ingresar `45` en `input[aria-label="Minutos totales"]` → `Guardar entrenamiento` → modal resumen + verificación en `/dashboard` + sesión adicional de gimnasio con 8K ya completados | **PASS** — El resumen muestra `45 / 45 MIN` (sin dígito `1` residual), **Primer Entrenamiento** `completed: true` con badge `Fitness · 45 / 45 min indoor` (y acumulando `85 / 45 min indoor`), y tras añadir gimnasio **Caminante Constante** (`2/2`, `+5 pts`) y **Segundo Entrenamiento** (`completed: true`) se preservan intactos junto a **Dieta Estricta** (`600 / 2.000 kcal`), con `window.__qaErrors = []` | `390 / 390` (OK) |

### Observación menor en entorno local de desarrollo
- En `next dev` móvil (`390×844`), el botón flotante de desarrollo `Next.js Dev Tools` (`NEXTJS-PORTAL` abajo a la izquierda en `(38, 806)`) se superpone parcialmente al ítem `Hoy` de la barra de navegación inferior; no existe en builds de producción.
