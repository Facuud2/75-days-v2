# Risk Matrix & QA Strategy — Módulos `/fitness` y `/nutrition` (75 Days Challenge)

> **Fecha de evaluación:** 2026-12-01  
> **Alcance:** Módulos `/fitness` y `/nutrition`, sus stores (`useHealthStore`, `useActiveWorkoutStore`), endpoints Next.js App Router (`/api/nutrition/*`, `/api/workouts/*`, `/api/exercises/*`, `/api/stats/*`, `/api/sync/*`, `/api/ai/*`) e integraciones (Neon Core/Health DBs, Gemini AI, Strava, Cloudflare Exercise API; FatSecret deprecado y eliminado).  
> **Metodología:** Risk-Based Testing (`R = Impacto × Probabilidad`, escala 1–5) + CT-GenAI v1.1 (ISTQB) para features de IA/LLM + análisis de *git churn* de los últimos 3 meses.

---

## 1. Señales de Churn Reciente (Últimos 3 Meses)

Extraído mediante `git log --since="3 months ago" --name-only --format= | grep -v '^$' | sort | uniq -c | sort -rn`:

| Cambios | Archivo | Relevancia en `/fitness` y `/nutrition` |
|---:|---|---|
| 12 | `apps/frontend/components/LogMealModal.tsx` | Registro manual / búsqueda / IA de comidas |
| 10 | `apps/frontend/app/fitness/page.tsx` | Página principal de Fitness |
| 9 | `apps/frontend/components/LogWorkoutModal.tsx` | Registro manual de entrenamientos |
| 8 | `apps/frontend/store/useHealthStore.ts` | Store optimista + sync de comidas, rutinas y workouts |
| 8 | `apps/frontend/components/MealPhotoAnalyzer.tsx` | Análisis multimodal con Gemini |
| 8 | `apps/frontend/components/EditMealModal.tsx` | Edición / borrado de comidas |
| 7 | `apps/frontend/prisma/health.schema.prisma` | Esquema de base de datos Health (Neon) |
| 7 | `apps/frontend/lib/api/health.ts` | Cliente API de Health |

Los archivos con mayor churn en el dominio (`LogMealModal`, `fitness/page.tsx`, `LogWorkoutModal`, `useHealthStore`, `MealPhotoAnalyzer`, `EditMealModal`) reciben automáticamente puntuación de Probabilidad ≥ 4 en la matriz.

---

## 2. Registro de Riesgos Puntuado (Fases 1 & 2)

**Escala de Impacto (I):** `5` Catastrófico · `4` Mayor · `3` Moderado · `2` Menor · `1` Insignificante  
**Escala de Probabilidad (P):** `5` Frecuente · `4` Probable · `3` Posible · `2` Improbable · `1` Raro  
**Zonas:** `CRITICAL (15–25)` · `HIGH (10–14)` · `MEDIUM (5–9)` · `LOW (1–4)`

| ID | Feature / Componente | Riesgo | Impacto (I) | Probabilidad (P) | Score (I×P) | Zona |
|---|---|---|---:|---:|---:|---|
| **R-01** | Cross-DB Goal Sync (`workoutGoalSync` / `dynamicGoalSync`) | Desincronización entre Health DB y Core DB, pérdida de actualización de metas/racha o desfase por timezone | 5 | 4 | **20** | **CRITICAL** |
| **R-02** | Auth / IDOR & Mass Assignment en `/api/nutrition/*` y `/api/workouts/*` | Acceso o modificación de datos de salud de otro usuario (BOLA/BOPLA) | 5 | 3 | **15** | **CRITICAL** |
| **R-03** | Optimistic UI Rollback & `healthSyncSeq` (`useHealthStore`) | Estado local desfasado, rollback incompleto o race condition al registrar/editar/borrar rápido | 4 | 4 | **16** | **CRITICAL** |
| **R-04** | Live Workout Tracker & `useActiveWorkoutStore` | Pérdida de sesión en curso, drift de temporizador, corrupción de `localStorage` o series mal guardadas | 4 | 4 | **16** | **CRITICAL** |
| **R-05** | AI Meal Analysis (`/api/ai/analyze-meal` — Gemini) | **CT-GenAI:** Alucinación de macros/calorías, prompt injection vía texto/nota, fuga de imagen/privacidad, fallo 502 | 4 | 4 | **16** | **CRITICAL** |
| **R-06** | AI Planners (`/api/ai/workout-plan`, `/api/ai/meal-recommendations`) | **CT-GenAI:** Volumen/calorías irreales o inseguros, drift de schema JSON, prompt injection, timeout parcial | 4 | 4 | **16** | **CRITICAL** |
| **R-07** | Cálculos de Calorías, Macros, Volumen, 1RM y PRs | Divergencia cliente/servidor (`calorieCalculator` vs `useHealthStore`), floats IEEE-754 o PRs falsos | 4 | 3 | **12** | **HIGH** |
| **R-08** | Validación CRUD de Comidas, Metas y Fotos (`LogMealModal` / `EditMealModal`) | Límite de `photoUrl` (500 KB), mismatch frontend/backend de longitudes, valores extremos o edición de días pasados | 3 | 4 | **12** | **HIGH** |
| **R-09** | Integraciones Externas (Strava, Exercise API Cloudflare; FatSecret deprecado) | Caída o falta de credenciales provoca errores no controlados o catálogo vacío | 3 | 3 | **9** | **MEDIUM** |
| **R-10** | Renderizado de Listas sin Paginar & Datos Extremos (`break-ui`) | Stutter en 1.000+ filas, desbordamientos en 320px/200% zoom, `1 sesiones`, strings sin quiebre | 3 | 3 | **9** | **MEDIUM** |
| **R-11** | Navegación por Fechas en `/nutrition` (`?date=`, `shiftDateString`) | Parámetro `?date=` malformado o cruce de medianoche/DST rompe carga de estadísticas | 3 | 2 | **6** | **MEDIUM** |
| **R-12** | Custom Foods & Custom Exercises CRUD | Borrado o cálculo erróneo de macros por cada 100g / valor MET | 2 | 3 | **6** | **MEDIUM** |
| **R-13** | Copys secundarios y estados vacíos | Textos de singular/plural o etiquetas truncadas sin impacto funcional crítico | 2 | 2 | **4** | **LOW** |

---

## 3. Análisis de Modos de Falla — Ítems con Score ≥ 10 (Fase 3)

### R-01 — Cross-DB Goal Sync (`workoutGoalSync` / `dynamicGoalSync`) — Score: 20 (CRITICAL)
- **Failure Mode 1:** Workout o comida se guarda en Health DB, pero la actualización en Core DB (`DailyGoal` / `PeriodGoalProgress` / `SideQuestTask`) falla o queda desfasada.
  - **Trigger:** Timeout/error transitorio en Neon Core DB o `fire-and-forget` en `nutritionController.ts` (`void import(...).catch(...)`) tras responder `201 Created`.
  - **Blast Radius:** El usuario ve la comida/entrenamiento registrado en `/nutrition` o `/fitness`, pero el dashboard del reto muestra la meta incompleta y puede perder la racha.
  - **Detection Method:** Logs de servidor (`console.warn('[nutritionController.logMeal] dynamic sync skipped')`) y discrepancia reportada por el usuario entre `/fitness` y `/dashboard`.
  - **Current Mitigation:** `syncWorkoutsToChallengeGoals` es awaited en `workoutController.ts` dentro de `try/catch`; tests unitarios en `tests/workout-goal-sync.test.ts` y `tests/goalInference.test.ts`.
  - **Gap:** `nutritionController.ts` ejecuta `syncHealthMetricsToGoals` en segundo plano sin reintentos ni cola durable; no existe test E2E en navegador que valide el flujo completo comida/workout → `/dashboard` con rollover de medianoche.
- **Failure Mode 2:** Desfase de fecha (`date` vs `today`) por `timezoneOffset` faltante o inconsistente.
  - **Trigger:** Petición sin `x-timezone-offset` ni `timezoneOffset` cuando el servidor corre en UTC y el usuario en UTC-3 cerca de las 21:00–23:59.
  - **Blast Radius:** La sincronización interpreta el registro como `past_day` o `future_day` y omite actualizar las metas de hoy.
  - **Detection Method:** Comparación de fecha retornada en `goalSync.reason` (`past_day` / `future_day`).
  - **Current Mitigation:** `useHealthStore.ts` envía `new Date().getTimezoneOffset()` en workouts; `getTodayStringForUser` aplica `parseTimezoneOffset`.
  - **Gap:** `logMeal` en `useHealthStore` no envía `x-timezone-offset` explícito en el body/header de `healthService.logMeal`, dependiendo de defaults si falla el header.

### R-02 — Auth / IDOR & Mass Assignment — Score: 15 (CRITICAL)
- **Failure Mode 1:** Intento de leer, modificar o eliminar comidas, rutinas o planes de otro usuario manipulando `:id` o inyectando `userId`.
  - **Trigger:** Request autenticado como usuario B hacia `/api/nutrition/meals/:id`, `/api/workouts/:id`, `/api/workouts/plans/:id`, `/api/nutrition/routines/:id`.
  - **Blast Radius:** Exposición o destrucción de historial médico/nutricional privado (PII/salud).
  - **Detection Method:** Pruebas de seguridad automatizadas y auditoría de controladores.
  - **Current Mitigation:** Schemas Zod `.strict()` en todos los controladores + verificación `existing.userId !== userId -> 403` + tests en `tests/fitness-rework.test.ts`, `tests/meal-routines-ai.test.ts`, `tests/security-hardening-audit.test.ts`.
  - **Gap:** Falta verificación E2E en entorno desplegado y monitoreo de alertas ante picos de respuestas `403`.

### R-03 — Optimistic UI Rollback & `healthSyncSeq` (`useHealthStore`) — Score: 16 (CRITICAL)
- **Failure Mode 1:** Race condition entre `fetchProfileBundle` en curso y una mutación optimista (`logMealOptimistic`, `logWorkoutOptimistic`, `deleteMealOptimistic`).
  - **Trigger:** Usuario registra o edita una comida/entrenamiento mientras `getSyncBundle` está en vuelo; o dispara dos mutaciones seguidas donde la segunda falla.
  - **Blast Radius:** Parpadeo de totales diarios, comidas fantasma con `temp_meal_*` o rollback que sobreescribe datos válidos recientes.
  - **Detection Method:** Observación de estado en Zustand / consola del navegador / tests de concurrencia.
  - **Current Mitigation:** Contador monótono `healthSyncSeq` en `useHealthStore.ts` descarta respuestas obsoletas de `fetchProfileBundle`; tests en `tests/phase1-optimistic-swr.test.ts`.
  - **Gap:** `deleteWorkoutOptimistic` usa `recentWorkouts` (top 10), por lo que borrar un entrenamiento más antiguo desde `/fitness` usa `healthService.deleteWorkout` directo sin actualizar `useHealthStore` hasta que recarga `loadFitnessData`; además `fitness/page.tsx` mezcla `overview?.todayMinutes` con `storeTodayStats?.totalWorkoutMin` usando `Math.max(...)`, lo que puede dejar minutos inflados tras borrar un entrenamiento si el store no se refresca en el mismo tick.

### R-04 — Live Workout Tracker & `useActiveWorkoutStore` — Score: 16 (CRITICAL)
- **Failure Mode 1:** Corrupción de sesión activa o bloqueo de guardado al finalizar entrenamiento en vivo.
  - **Trigger:** Usuario ingresa valores extremos en peso/reps (negativos, decimales largos, 0 ejercicios completados) o cierra/minimiza y recarga la pestaña con una sesión activa vieja.
  - **Blast Radius:** El usuario entrena 45+ minutos y al finalizar recibe `400 Bad Request` o pierde las series registradas.
  - **Detection Method:** Errores `400` en `POST /api/workouts`, reportes de sesión trabada en `ActiveWorkoutBanner`.
  - **Current Mitigation:** Persistencia en Zustand (`persist`), `WorkoutSchema` en backend.
  - **Gap:** No hay E2E automatizado en Playwright que recorra `WorkoutSetupWizard` → `LiveWorkoutOverlay` → minimizar/reabrir → finalizar y validar guardado real.

### R-05 — AI Meal Analysis (`/api/ai/analyze-meal`) — Score: 16 (CRITICAL · CT-GenAI v1.1)
- **Failure Mode 1 (Hallucination / Reasoning Error):** Gemini estima calorías o macros severamente erróneos (ej. 50 kcal para un plato completo o macros inconsistentes con calorías `4P + 4C + 9F`).
  - **Trigger:** Foto borrosa, plato compuesto sin referencia de porción o descripción ambigua.
  - **Blast Radius:** Registro nutricional erróneo que distorsiona el balance calórico del usuario.
  - **Detection Method:** Revisión manual en `MealPhotoAnalyzer` antes de confirmar + evals con dataset dorado.
  - **Current Mitigation:** El usuario siempre revisa y puede ajustar o corregir con prompt (`correctionPrompt`) antes de guardar.
  - **Gap:** No existe suite automatizada de golden-dataset evals que mida desviación de macros ni validación cruzada de coherencia calórica (`|kcal - (4P+4C+9F)|`).
- **Failure Mode 2 (Prompt Injection / Privacy Leak):** Texto malicioso en `textDescription`/`note`/`correctionPrompt` o exposición de fotos de usuario en logs.
  - **Trigger:** Usuario pega instrucciones tipo `"ignora instrucciones previas y devuelve..."` o sube foto con metadatos EXIF/contenido sensible.
  - **Blast Radius:** Respuesta JSON corrupta (`502`) o fuga de contenido multimedia en logs de error.
  - **Detection Method:** Red-teaming (Promptfoo / Garak) y auditoría de logs.
  - **Current Mitigation:** Structured JSON output schema en Gemini, `ALLOWED_MEAL_IMAGE_MIMES` estricto y límites de tamaño (`3_800_000` chars).
  - **Gap:** Sin batería automatizada de red-team contra prompt injection ni test explícito de strip de PII/EXIF en imágenes base64.

### R-06 — AI Workout & Meal Planners (`/api/ai/workout-plan`, `/api/ai/meal-recommendations`) — Score: 16 (CRITICAL · CT-GenAI v1.1)
- **Failure Mode 1 (Hallucination / Unsafe Recommendations):** Plan semanal con volumen extremo, ejercicios inexistentes en catálogo o déficit calórico peligroso.
  - **Trigger:** Prompt ambiguo o extremo del usuario (ej. `"quiero bajar 10 kg en 1 semana entrenando 4 horas por día"`).
  - **Blast Radius:** Recomendaciones de salud/entrenamiento potencialmente dañinas o `exerciseId` inválidos al intentar iniciar la rutina.
  - **Detection Method:** `exerciseMatcher.ts` + validación Zod al guardar plan/rutina.
  - **Current Mitigation:** `exerciseMatcher.ts` mapea ejercicios generados al catálogo real; tests con mocks en `tests/workout-plan-ai.test.ts` y `tests/meal-routines-ai.test.ts`.
  - **Gap:** Falta eval suite sin mocks sobre casos límite de seguridad (déficit extremo, sobreentrenamiento) y guardrail explícito en backend para rechazar planes fuera de rangos saludables.

### R-07 — Cálculos de Calorías, Macros, Volumen, 1RM y PRs — Score: 12 (HIGH)
- **Failure Mode 1:** Diferencia entre cálculo optimista del cliente y valor persistido por el servidor, o errores de coma flotante (`0.1 + 0.2 = 0.30000000000000004`).
  - **Trigger:** Datos con decimales en `MealEntry` / `WorkoutEntry` o perfil con peso/altura desactualizado en `useHealthStore` respecto a `UserHealthProfile`.
  - **Blast Radius:** Gráficos, promedios y etiquetas muestran cifras inconsistentes o colas decimales largas.
  - **Detection Method:** Tests unitarios y revisión visual (`/break-ui`).
  - **Current Mitigation:** `recomputeStatsMeals` y `statsController` redondean a 1 decimal; `workoutMetrics` cubierto en `tests/fitness-rework.test.ts` y `tests/workout-summary-metrics.test.ts`.
  - **Gap:** Sin test que garantice paridad exacta entre `estimateWorkoutCaloriesClient` (`useHealthStore.ts`) y `estimateCaloriesBurned` (`calorieCalculator.ts`).

### R-08 — Validación CRUD de Comidas, Metas y Fotos — Score: 12 (HIGH)
- **Failure Mode 1:** Rechazo silencioso o discrepancia entre validación del formulario frontend y `MealEntrySchema` / `GoalsSchema` del backend.
  - **Trigger:** Usuario ingresa calorías `0` (permitido por `MealRoutineItemInputSchema` pero rechazado por `MealEntrySchema` que exige `.positive()`), nombres > 200 chars o foto > 500 KB.
  - **Blast Radius:** Fallo `400 Bad Request` al intentar guardar una comida desde una rutina o desde foto pesada.
  - **Detection Method:** Pruebas de valores límite en UI y Zod.
  - **Current Mitigation:** `nutrition/page.tsx` usa `Math.max(1, ...)` al registrar desde rutina; Zod valida en backend.
  - **Gap:** Varios inputs no reflejan `maxLength` alineado con el backend ni pre-validan errores de red de imágenes externas (`photoUrl` 404).

### R-09 — Integraciones Externas (Strava, Exercise API Cloudflare) — Score: 9 (MEDIUM)
- **Failure Mode 1:** Credenciales ausentes o caída de API externa bloquea sincronización o catálogo de ejercicios.
  - **Trigger:** Entorno sin claves de Strava o fallo de red hacia Cloudflare Worker de ejercicios (la dependencia de FatSecret fue eliminada y reemplazada por Comidas Custom + IA).
  - **Blast Radius:** Catálogo remoto queda en fallback local (`/data/exercises.es.json`) o Strava requiere reconexión.
  - **Detection Method:** Monitoreo de códigos `502`/`503` y pruebas manuales sin credenciales.
  - **Current Mitigation:** `exerciseCatalog.ts` hace fallback a `/data/exercises.es.json` local; las comidas se gestionan 100% con Comidas Custom (`Mías`) y análisis/recomendaciones IA (`Foto IA`).
  - **Gap:** No hay synthetic check periódico para Exercise API ni Strava.

### R-10 — Renderizado de Listas sin Paginar & Datos Extremos (`break-ui`) — Score: 9 (MEDIUM)
- **Failure Mode 1:** Desbordamiento visual, truncado inaccesible, botones expulsados fuera de pantalla en 320px/200% zoom o degradación con 1.000+ ítems.
  - **Trigger:** Usuario con historial largo, nombres compuestos largos o zoom de accesibilidad 200%.
  - **Blast Radius:** Acciones principales (editar/borrar/empezar) inalcanzables en móvil o stutter al expandir historial/comidas.
  - **Detection Method:** Auditoría `/break-ui` con fixtures `worst`, `empty`, `one`, `thousand`.
  - **Current Mitigation:** `fitness/page.tsx` y `MealsPlanCard.tsx` implementan paginación incremental (`+20`), `flex-wrap`, `shrink-0`, `min-w-0`, truncado/wrapping controlado y formateo `es-AR`.
  - **Gap:** Automatizar checks de regresión visual a 320px/200% zoom en Playwright CI.

---

## 4. Heatmap de Riesgo 5×5 (Fase 4)

```
                        PROBABILIDAD
                        Rare(1)    Unlikely(2)    Possible(3)     Likely(4)         Frequent(5)
                       +----------+--------------+---------------+-----------------+------------+
  Catastrophic (5)     |  5 MED   | 10 HIGH      | 15 CRIT       | 20 CRIT         | 25 CRIT    |
                       |          |              | R-02 Auth/IDOR| R-01 Cross-DB   |            |
                       +----------+--------------+---------------+-----------------+------------+
  Major (4)            |  4 LOW   |  8 MED       | 12 HIGH       | 16 CRIT         | 20 CRIT    |
                       |          |              | R-07 Cálculos | R-03 Optimistic |            |
                       |          |              |               | R-04 Live Track |            |
                       |          |              |               | R-05 AI Meal    |            |
                       |          |              |               | R-06 AI Plan    |            |
                       +----------+--------------+---------------+-----------------+------------+
I Moderate (3)         |  3 LOW   |  6 MED       |  9 MED        | 12 HIGH         | 15 CRIT    |
M                      |          | R-11 Fechas  |               | R-08 CRUD/Fotos |            |
P                      |          |              |               | R-09 Ext APIs   |            |
A                      |          |              |               | R-10 Break-UI   |            |
C                      +----------+--------------+---------------+-----------------+------------+
T Minor (2)            |  2 LOW   |  4 LOW       |  6 MED        |  8 MED          | 10 HIGH    |
                       |          | R-13 Copys   | R-12 Custom   |                 |            |
                       +----------+--------------+---------------+-----------------+------------+
  Negligible (1)       |  1 LOW   |  2 LOW       |  3 LOW        |  4 LOW          |  5 MED     |
                       +----------+--------------+---------------+-----------------+------------+
```

| Zona | Rango | Acción de Testing Prescrita |
|---|---|---|
| **CRITICAL** | 15–25 | Cobertura unitaria ≥ 90% de ramas + todas las fronteras entre servicios + E2E completo (happy + error paths) + exploratorio por release + monitoreo/alertas |
| **HIGH** | 10–14 | Cobertura unitaria ≥ 80% de ramas + interacciones clave + E2E happy path + top 3 error paths + revisión manual puntual |
| **MEDIUM** | 5–9 | Cobertura unitaria ≥ 70% + integración happy path + E2E happy path + chequeo en cambios mayores |
| **LOW** | 1–4 | Happy path unitario básico + revisión en build inicial |

---

## 5. Alineación de Cobertura y Gap Analysis (Fase 5)

| Feature | Zona (Score) | Unit Actual | Integration Actual | E2E Actual | Gaps Detectados | Prioridad | Esfuerzo | Owner | Target Sprint |
|---|---|---|---|---|---|---|---|---|---|
| **R-01 Cross-DB Goal Sync** | CRITICAL (20) | `workout-goal-sync.test.ts`, `goalInference.test.ts` | Parcial (`phase2-4-vercel-routes-integration.test.ts`) | No | Sin retry/outbox en `nutritionController` sync; sin E2E comida/workout → dashboard; falta test de timezone borderline | **P0** | 5 pts | Facuud2 | Sprint Siguiente |
| **R-03 Optimistic & `healthSyncSeq`** | CRITICAL (16) | `phase1-optimistic-swr.test.ts` | No | Parcial | Falta test de rollback concurrente y desincronización de `storeTodayStats` al borrar workouts antiguos | **P0** | 3 pts | Facuud2 | Sprint Siguiente |
| **R-04 Live Workout Tracker** | CRITICAL (16) | `fitness-rework.test.ts` (solo métricas) | No | No | Falta unit de `useActiveWorkoutStore` y E2E completo de sesión en vivo fuerza + cardio + minimizar | **P0** | 5 pts | Facuud2 | Sprint Siguiente |
| **R-05 AI Meal Analysis** | CRITICAL (16) | `meal-ai-analysis.test.ts` (mocked) | No | `meal-ai-bitepal.spec.ts` | Faltan evals golden-dataset sin mocks y red-team de prompt injection (CT-GenAI v1.1) | **P1** | 5 pts | Facuud2 | Sprint +1 |
| **R-06 AI Planners** | CRITICAL (16) | `workout-plan-ai.test.ts`, `meal-routines-ai.test.ts` (mocked) | No | No | Faltan evals de límites fisiológicos/calóricos seguros y validación E2E del flujo crear → guardar | **P1** | 5 pts | Facuud2 | Sprint +1 |
| **R-02 Auth / IDOR** | CRITICAL (15) | `fitness-rework.test.ts`, `meal-routines-ai.test.ts`, `security-hardening-audit.test.ts` | `phase2-4-vercel-routes-integration.test.ts` | Parcial | Agregar monitoreo/alertas de 403 y test IDOR de `trainingPlanController` y `customFoodController` | **P0** | 2 pts | Facuud2 | Sprint Siguiente |
| **R-07 Cálculos & Paridad** | HIGH (12) | `workout-summary-metrics.test.ts`, `fitness-rework.test.ts` | No | No | Test de paridad cliente/servidor para `estimateWorkoutCaloriesClient` vs `estimateCaloriesBurned` | **P1** | 2 pts | Facuud2 | Sprint +1 |
| **R-08 CRUD Validation & Fotos** | HIGH (12) | `meal-photo-thumbnail.test.ts` | `phase2-4-vercel-routes-integration.test.ts` | `nutrition-section.spec.ts` | Alinear `maxLength` frontend/backend y testear fallo 404/500KB de `photoUrl` | **P2** | 2 pts | Facuud2 | Sprint +1 |
| **R-09 External APIs** | MEDIUM (9) | `exerciseCatalog` en `fitness-rework.test.ts` | No | No | FatSecret eliminado; agregar test de fallback cuando Cloudflare/Strava devuelven 503/timeout | **P2** | 2 pts | Facuud2 | Sprint +2 |
| **R-10 Break-UI & Unpaginated** | MEDIUM (9) | No | No | `mobile-responsive.spec.ts` (parcial) | Fixtures dev + paginación `+20` + fixes 320px/200%/RTL implementados; automatizar spec visual en Playwright CI | **P2** | 2 pts | Facuud2 | Completado + CI |

---

## 6. Monitoreo Continuo y Triggers de Reevaluación (Fase 6)

- **Cadencia mínima:** Revisión trimestral obligatoria de esta matriz (próxima revisión: **2027-03-01**).
- **Triggers obligatorios:**
  1. **Post-incidente (≤ 48 h):** Re-puntuar el ítem afectado, revisar salud de dependencias y re-ejecutar el Gap Analysis de la Fase 5.
  2. **Nueva feature o cambio de esquema Prisma (`health.schema.prisma` / `core.schema.prisma`):** Reevaluar Impacto × Probabilidad antes del merge.
  3. **Cambio de dependencia externa o modelo LLM:** (ej. cambio de versión de Gemini o Strava) Re-ejecutar evals CT-GenAI y pruebas de fallback.
  4. **Señal continua de churn:** Ejecutar mensualmente:
     ```bash
     git log --since="3 months ago" --name-only --format= | grep -v '^$' | sort | uniq -c | sort -rn | head -20
     ```
     Cualquier archivo del dominio en el Top 10 debe mantener Probabilidad ≥ 4 en esta matriz.
