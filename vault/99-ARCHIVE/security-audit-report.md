# Auditoría de Seguridad y Hardening (IA + OWASP Top 10:2025 / API Top 10:2023)

**Fecha:** 2026-12-02  
**Alcance:** `apps/frontend` (Next.js App Router Fullstack SSR + Prisma multi-DB Core/Health + Google Gemini API + Strava OAuth)  
**Skills aplicadas:** `vibe-coding-hardening`, `audit-context-building`, `client-side-security`, `find-security-vulnerabilities-in-code`, `api-security-testing`

---

## 1. Clasificación de Arquitectura y Nivel de Exposición

- **Arquetipos:** **A (Fullstack SSR Next.js)** + **E (AI / LLM-Powered App con Gemini `interactions.create`)**.
- **Nivel de exposición (Exposure Tier):** **Tier 1 (Public Free / Beta)** — registro abierto, autenticación JWT/Google OAuth, integraciones externas (Gemini, Strava) y exportación/borrado multi-DB de datos.

---

## 2. Hallazgos resueltos (ordenados por impacto probado)

### Severidad 1 — Explotable sin autenticación / borde HTTP (API4 / A02 / CSP)
1. **Límite de payload excesivo (5 MB) en endpoints no multimedia (`/api/auth/*`, CRUD):**
   - **Antes:** `handleRoute` aceptaba hasta 5 MB en cualquier `POST`/`PUT`/`PATCH`, permitiendo envíos masivos sobre rutas de autenticación y creación JSON (`authController`, `challengeController`, `questController`).
   - **Fix:** [http.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/http.ts) implementa límites proporcionales (`64 KB` para `auth`, `256 KB` por defecto, `5 MB` únicamente para rutas `ai` o marcadas con `maxBodyBytes`), aplicando `maxBodyBytes: 5 * 1024 * 1024` solo en [meals/route.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/api/nutrition/meals/route.ts), [meals/[param]/route.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/api/nutrition/meals/[param]/route.ts), [metrics/route.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/api/logs/[date]/metrics/route.ts) y [users/profile/route.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/api/users/profile/route.ts).
   - **Prueba:** `POST /api/auth/login` > 64 KB devuelve `413 Payload too large` (en test unitario y live HTTP en `localhost:3000`).
2. **CSP permisiva en producción (`unsafe-eval`) y falta de `object-src 'none'` + `Cache-Control`:**
   - **Antes:** [next.config.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/next.config.ts) incluía `'unsafe-eval'` también en `production` y omitía `object-src 'none'`; las respuestas autenticadas de `handleRoute` no fijaban `Cache-Control: no-store` por defecto.
   - **Fix:** `'unsafe-eval'` queda restringido a `NODE_ENV !== 'production'`, se añade `object-src 'none'`, y `handleRoute` agrega `Cache-Control: no-store` por defecto cuando `options.auth || options.internalAuth`.

### Severidad 2 — Autorización horizontal / Referencias cruzadas entre usuarios (OWASP API1 BOLA / IDOR)
3. **Referencias cruzadas (`challengeId`, `routineId`, `customFoodId`) sin verificación de propiedad:**
   - **Antes:** Un usuario autenticado B podía vincular el `challengeId` o `routineId` de usuario A al crear un `TrainingPlan` ([trainingPlanController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/trainingPlanController.ts)), el `customFoodId` de A al crear/editar una `MealRoutine` ([mealRoutineController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/mealRoutineController.ts)), o el `routineId` de A al registrar/editar un `WorkoutEntry` ([workoutController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/workoutController.ts)).
   - **Fix:** Verificación explícita de propiedad (`where: { id, userId }`) devolviendo `403` ante referencias ajenas antes de escribir en DB.

### Severidad 3 — Prevención de abuso de IA, agotamiento de costos y explotación autenticada (OWASP LLM01 / LLM04 / API4 / SSRF)
4. **Falta de límite de ráfaga por usuario (`AI burst`) y control de concurrencia paralelo:**
   - **Antes:** El rate-limit por IP en `rateLimit.ts` podía eludirse rotando `x-vercel-forwarded-for`/IP con la misma cuenta autenticada, y un usuario podía disparar decenas de llamadas paralelas costosas a Gemini antes de que contara la cuota diaria.
   - **Fix:** [rateLimit.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/rateLimit.ts) y [http.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/http.ts) agregan:
     - `enforceUserAiBurst(userId)` (`AI_USER_BURST_PER_MIN`, default `8 req/min` en producción) con ventana deslizante ligada al `userId` (inmune a rotación de IP).
     - `acquireUserAiConcurrencySlot(userId)` (`AI_MAX_CONCURRENT_PER_USER`, default `2` en vuelo por usuario) con liberación garantizada en bloque `finally`.
     - Cabecera `Retry-After` en todas las respuestas `429`.
5. **Ausencia de tope `max_output_tokens`, validación débil de media Base64/MIME y delimitación contra Prompt Injection:**
   - **Antes:** Ninguna de las 6 llamadas a Gemini fijaba `max_output_tokens`; `/api/ai/transcribe` aceptaba cualquier MIME arbitrario (`application/pdf`, `text/html`); los payloads Base64 de audio/imagen no validaban caracteres/longitud decodificada ni firmas peligrosas (`%PDF-`, `PK\x03\x04`, ELF/PE, `<svg`, `<html>`); los textos/historiales del usuario se interpolaban sin delimitadores ni reglas anti-injection; `workoutPlanDraftInputSchema` aceptaba `z.record(z.unknown())` en `slots`.
   - **Fix:** Nuevo módulo [aiSecurity.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/utils/aiSecurity.ts) + endurecimiento de [aiController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/aiController.ts), [geminiService.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/services/geminiService.ts), [mealRecommendationService.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/services/mealRecommendationService.ts) y [workoutPlanAiService.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/services/workoutPlanAiService.ts):
     - `generation_config: { max_output_tokens }` acotado por flujo (`1024` a `4096`).
     - `isSafeBase64Media` en audio e imagen + `safeAudioMimeSchema` en `/api/ai/transcribe`.
     - `AI_SECURITY_GUARDRAIL_PROMPT` + `wrapUntrustedUserBlock(...)` neutralizando cierres de etiquetas.
     - `slots` en `workoutPlanDraftInputSchema` reemplazado por esquema `.strict()` acotado (`.max(42)`), historial limitado a `.max(20)` y `.strict()` en los schemas IA compartidos.
6. **Validación laxa de `photoUrl` (riesgo SSRF), fechas imposibles y límites en schemas Core/Health:**
   - **Fix:** [nutritionController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/nutritionController.ts) ahora usa `isSafeImageUrl` + `isValidCalendarDate`; [healthSummary.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/utils/healthSummary.ts), [mealRoutineController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/mealRoutineController.ts) y [workoutController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/workoutController.ts) validan fechas reales de calendario; [customFoodController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/health/customFoodController.ts), [authController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/authController.ts), [challengeController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/challengeController.ts) y [questController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/questController.ts) añaden cotas máximas de strings/arreglos (`password.max(128)`, `customGoalsTemplate.max(15)`, `ingredients.max(50)`, `getCustomFoods` `take: 200`).

---

## 3. Verificación ejecutada

- **Suites de regresión de seguridad + IA + integración (`Vitest`):** `13` archivos, **`116 passed (116)`** tras la última edición:
  - [security-ai-abuse-and-hardening.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/security-ai-abuse-and-hardening.test.ts) (9 tests nuevos cubriendo burst por usuario ante rotación de IP, concurrencia paralela en vuelo, MIME/polyglot base64, JSON bomb en `workout-plan`, `max_output_tokens` + prompt injection en los 6 servicios IA, SSRF en `logMeal`, BOLA cruzado en `TrainingPlan`/`MealRoutine`/`Workout`, tope 64 KB + `Cache-Control: no-store` + cotas `register`, y CSP en producción).
  - [security-hardening-audit.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/security-hardening-audit.test.ts) (8 tests)
  - [security-owasp-regression.test.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/security-owasp-regression.test.ts) (5 tests)
  - Suites funcionales e IA existentes (`ai-custom-plan.test.ts`, `meal-ai-analysis.test.ts`, `meal-routines-ai.test.ts`, `workout-plan-ai.test.ts`, `workout-goal-sync.test.ts`, `module-interaction-sync.test.ts`, `side-quest-dynamic.test.ts`, `goalInference.test.ts`, `phase1-optimistic-swr.test.ts`, `meal-photo-thumbnail.test.ts`).
- **TypeScript (`npx tsc --noEmit` en `apps/frontend`):** Exit code `0`.
- **Checks HTTP en vivo contra `http://localhost:3000`:**
  - `POST /api/ai/transcribe` sin token → `401 Unauthorized`
  - `POST /api/auth/login` > 64 KB → `413 Payload too large`
  - `GET /dashboard` → `200 OK` con `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, `Content-Security-Policy` (`object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`).
- **Auditoría de dependencias (`npm audit --audit-level=moderate` en `apps/frontend`):**
  - Reporta `cross-spawn` (critical, Command injection en Windows al lanzar `.bat`), `deepmerge-ts` / `effect` (high, vía `prisma`/`@prisma/config` CLI dev/tooling), y moderadas (`@opentelemetry/core` vía `firebase-tools`, `@vitest/mocker` vía `vitest`, `glob`, `minimatch`).
  - `npm audit fix --dry-run` falló con `EALLOWREMOTE` (entorno offline / fetch remoto bloqueado en npm); no se modificaron `package-lock.json` ni versiones mayores.

---

## 4. Brechas de cobertura declaradas (Coverage Gaps)

- **Pentest dinámico (`Strix`):** `strix` CLI no está instalado en este entorno, por lo que no se ejecutó fuzzing/explotación negra dinámica automatizada contra staging.
- **Upstash Redis en producción:** Las pruebas de rate-limit y concurrencia usaron el fallback acotado en memoria (`Map`); la cuota distribuida contra Upstash Redis real depende de contar con `UPSTASH_REDIS_REST_URL` y token de escritura (no Read-Only), y la concurrencia en memoria aplica por instancia serverless.
- **Autenticación con token en `localStorage`:** La app frontend sigue usando Bearer tokens en `localStorage` (`auth-storage`) por arquitectura SPA/API compartida; mientras esté en `localStorage`, cualquier XSS futuro podría leer el token (mitigado por CSP y rechazo de `javascript:`/SVG/HTML, pero menos fuerte que cookies `HttpOnly`).
- **Backends legacy y archivos sucios previos:** No se modificaron [userController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/userController.ts), [logController.ts](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/server/controllers/core/logController.ts), `apps/backend-core/*` ni `apps/backend-health/*` por restricción explícita de no tocar cambios locales previos del usuario.
- **Profiling de carga / Fase 6:** No se ejecutaron pruebas de carga p95/p99 ni heap snapshots en build de producción (`next start`).
