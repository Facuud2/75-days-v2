# Sistema de Membresías Reales (Básico / Pro / Elite) e Hidratación Detallada

## 1. Visión general
El sistema de planes transforma el selector visual previo en un motor de **entitlements** (capacidades y cuotas) validado tanto en servidor como en UI. Durante la etapa actual de testing, **no hay cobros ni pasarela de pago**: cualquier usuario puede cambiar libremente entre **Básico**, **Pro** y **Elite** para probar cada plan, sus cuotas de IA y el comportamiento ante un downgrade.

---

## 2. Arquitectura de Planes

### Persistencia y API
- **Base de datos (`Core`)**: `User.planTier` (`"basico" | "pro" | "elite"`, default `"basico"`) y `User.planUpdatedAt` (`DateTime?`).
  - Migración: `apps/frontend/prisma/migrations-core/20261206010000_add_user_plan_tier/migration.sql`.
- **Fuente única de verdad**: `apps/frontend/lib/plans/entitlements.ts` define `PLAN_ENTITLEMENTS`, `PLAN_CATALOG`, `normalizePlanTier`, `hasFeature`, `getPlanLimit` y `requiredTierForFeature`.
- **Endpoints**:
  - `GET /api/users/plan` → devuelve `{ planTier, entitlements, aiUsage: { used, limit, remaining, resetAt } }`.
  - `PATCH /api/users/plan` → actualiza `User.planTier` en Neon e invalida la caché TTL en servidor.
  - `GET /api/auth/me` y `GET /api/users/profile` → incluyen `planTier` normalizado.

### Enforcement en Servidor
- **Helper**: `apps/frontend/lib/server/utils/planTier.ts` (`getUserPlanTier` con caché TTL de 15s + `buildFeatureDeniedResponse`).
- **Router (`apps/frontend/lib/server/http.ts`)**:
  - `RouteOptions.requiredFeature` valida acceso y devuelve `403` con `{ code: 'PLAN_FEATURE_REQUIRED', feature, currentTier, requiredTier }`.
  - `rateLimit: 'ai'` consulta `getEntitlements(tier).aiDailyQuota` y llama a `enforceUserAiQuota`.
- **Cuota diaria de IA (`apps/frontend/lib/server/rateLimit.ts`)**:
  - Contador diario por usuario y día UTC (`ai-daily:${userId}:${YYYY-MM-DD}`).
  - **Lectura previa al incremento**: si `used >= dailyLimit`, rechaza inmediatamente con `403` (`code: 'PLAN_AI_QUOTA_EXCEEDED'`) sin incrementar.
- **Límites de creación y acceso**:
  - `routineController.ts` (`createRoutine`): máximo según `maxWorkoutRoutines`.
  - `customFoodController.ts` (`createCustomFood`): máximo según `maxCustomFoods`.
  - `questController.ts` (`addQuest`, `toggleQuestTask`): máximo según `maxActiveSideQuests` (ordenadas por `startedAt asc`).
  - `statsController.ts` (`getDailyStats`, `getWeeklyStats`, `getMonthlyStats`): valida `historyWindowDays` (14 días Básico, 90 días Pro, ilimitado Elite) sin restringir `GET /api/logs` para preservar rachas del reto activo; `/calendar` bloquea de forma no destructiva el detalle de días fuera de ventana.
- **Capacidades Elite en Perfil**:
  - `eliteBadge`: insignia `Insignia Elite` en `ProfileHeader.tsx` y `PublicProfileView.tsx`.
  - `advancedTelemetry`: `ProfileVisualBoard` en `/profile` envuelto en `<FeatureGate feature="advancedTelemetry" mode="lock">`.

---

## 3. Matriz de Beneficios

| Capacidad / Límite | Básico | Pro | Elite |
| :--- | :--- | :--- | :--- |
| Reto 75 Days y hábitos esenciales | Completo | Completo | Completo |
| Cuota diaria de IA | **3 usos/día** | **25 usos/día** | **100 usos/día** |
| Rutinas de entrenamiento | Hasta 3 | Ilimitadas | Ilimitadas |
| Comidas personalizadas | Hasta 3 | Ilimitadas | Ilimitadas |
| Misiones secundarias activas | Hasta 2 | Hasta 5 | Ilimitadas |
| Ventana de historial | 14 días | 90 días | Ilimitada |
| Hidratación detallada con horarios | Bloqueada | Incluida | Incluida |
| Ayuno intermitente | Bloqueado | Incluido | Incluido |
| Rutinas de comidas | Bloqueadas | Incluidas | Incluidas |
| Macros detallados (fibra/azúcar) | Bloqueados | Incluidos | Incluidos |
| Sincronización con Strava | Bloqueada | Incluida | Incluida |
| Paletas de color adicionales/custom | Bloqueadas | Incluidas | Incluidas |
| Telemetría avanzada e Insignia Elite | Bloqueadas | Bloqueadas | Incluidas |

---

## 4. Comportamiento ante Downgrade (Pro/Elite → Básico)
1. **No destructivo**: nunca se eliminan rutinas, comidas custom, misiones, ayunos ni registros de hidratación creados en planes superiores.
2. **UI en gris y bloqueada**:
   - Módulos completos (`FeatureGate`) e ítems excedentes (rutinas ≥ 4, misiones activas ≥ 3) se renderizan en **escala de grises (`grayscale opacity-60`)** con badge del plan requerido; al tocarlos se abre `MembershipSheet`.
   - Si el usuario tenía un ayuno activo antes del downgrade, puede **finalizarlo** (`POST /api/nutrition/fasting/end` permanece abierto) para no quedar atrapado.
3. **Pool de IA inmediato**: si el usuario consumió 4 consultas en Pro y baja a Básico (límite 3), la siguiente consulta IA queda bloqueada al instante (`403 PLAN_AI_QUOTA_EXCEEDED`).

---

## 5. Hidratación Detallada con Horarios (Pro / Elite)
- **Esquema (`Health` DB)**:
  - `UserHealthProfile.dailyWaterGoalMl` (`Int @default(2500)`).
  - `HydrationLog` (`userId`, `date`, `amountMl`, `drinkType`, `loggedAt`, `notes`).
  - Migración: `apps/frontend/prisma/migrations-health/20261206010000_add_hydration_logs/migration.sql`.
- **Endpoints**:
  - `GET /api/nutrition/hydration?date=YYYY-MM-DD` (lectura abierta para mostrar historial en gris en downgrade).
  - `POST /api/nutrition/hydration` (`requiredFeature: 'detailedHydration'`).
  - `DELETE /api/nutrition/hydration/[id]` (`requiredFeature: 'detailedHydration'`).
  - `PUT /api/nutrition/hydration/goal` (`requiredFeature: 'detailedHydration'`).
- **Sincronización automática**: `hydrationGoalSync.ts` suma el volumen diario en `ml` y actualiza automáticamente las metas numéricas de agua del `DailyLog` (convirtiendo a `L`, `ml` o `vasos`).
- **UI**: `HydrationCard.tsx` (presets rápidos + últimos 3 horarios en `/nutrition`) y `HydrationSheet.tsx` (selector de `ml`, tipo de bebida, hora exacta `HH:mm`, nota, meta diaria y timeline cronológico completo).

---

## 6. Roadmap Pendiente (Documentado para próximas fases)
- **Fase 3b — Reportes y Contexto Clínico/Deportivo (Elite / Pro)**:
  - Exportación **CSV** (Excel/Sheets) y **Reporte PDF** estructurado (7/30/75 días con peso, macros, hidratación horaria y entrenamientos).
  - **Bitácora de contexto y síntomas** (sueño, energía, estrés, tolerancia digestiva por comida).
- **Fase 4 — Monetización**:
  - Conectar Stripe o MercadoPago únicamente sobre el flujo de actualización de `User.planTier` + campos de suscripción (`subscriptionStatus`, `currentPeriodEnd`, webhooks), manteniendo intacta toda la capa de `entitlements.ts`.

---

## 7. Suite de Pruebas
- **Unit & API/Controllers (Vitest)**:
  ```bash
  cd apps/frontend && npx vitest run tests/plan-entitlements.test.ts tests/plan-enforcement.test.ts
  ```
- **E2E Móvil (`375x812`, Playwright)**:
  ```bash
  cd apps/frontend && npx playwright test tests/membership-plans.spec.ts
  ```
