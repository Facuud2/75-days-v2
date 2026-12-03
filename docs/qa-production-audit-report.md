# Reporte de Auditoría Integral en Producción (`https://75-days-v2.vercel.app`)

**Fecha de ejecución:** 2026-12-02  
**URL auditada:** `https://75-days-v2.vercel.app` (deploy de producción en Vercel desde rama `main`)  
**Herramientas y skills aplicadas:** `browser-use` (contextos incógnito CDP aislados con limpieza de cuentas QA vía `DELETE /api/users/account`), pruebas HTTP directas contra APIs en producción, criterios de seguridad OWASP/anti-abuso de IA y auditoría UX/UI multiperfil (`dogfood`, `break-ui`, `exploratory-testing`, `ux-audit`).

---

## 1. Seguridad e Infraestructura en Producción

### Cabeceras HTTP y políticas de seguridad verificadas
| Cabecera / Control | Valor observado en `https://75-days-v2.vercel.app` | Resultado |
| :--- | :--- | :--- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Correcto |
| `X-Frame-Options` | `DENY` | Correcto |
| `X-Content-Type-Options` | `nosniff` | Correcto |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Correcto |
| `Content-Security-Policy` | Sin `'unsafe-eval'`; `object-src 'none'`; `frame-ancestors 'none'`; `base-uri 'self'`; `form-action 'self'` | Correcto |
| `X-Powered-By` | Ausente (`poweredByHeader: false`) | Correcto |
| `Access-Control-Allow-Origin` en `/api/*` | Ausente (`null`) en endpoints privados `/api/sync`, `/api/ai/*`, `/api/users/*`, `/api/auth/me` | Correcto |
| `Permissions-Policy` | `camera=(self), microphone=(self), geolocation=()` | **Hallazgo corregido localmente** (`geolocation=(self)` en [`next.config.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/next.config.ts#L63)) |

### Pruebas activas de seguridad y anti-abuso (Pentest Live en Producción)
| Prueba | Endpoint / Vector | Código HTTP observado | Estado |
| :--- | :--- | :---: | :--- |
| Acceso anónimo a datos privados | `GET /api/auth/me`, `GET /api/sync`, `GET /api/users/export`, `DELETE /api/users/account` | `401` | Bloqueado |
| Acceso anónimo a IA | `POST /api/ai/transcribe`, `/analyze-meal`, `/custom-plan`, `/side-quest`, `/workout-plan`, `/meal-recommendations` | `401` | Bloqueado |
| Endpoints de desarrollo en prod | `POST /api/dev/time-travel`, `/api/dev/reset-account`, `/api/dev/complete-challenge` | `403` | Bloqueado |
| Payload excesivo (`>64 KB`) | `POST /api/auth/login` (~70 KB) | `413` | Rechazado |
| **IDOR cruzado** (Usuario 2 → recursos Usuario 1) | `DELETE /api/workouts/{p1_id}`, `DELETE /api/quests/{p1_quest_id}` | `403` / `404` | Bloqueado |
| **Mass Assignment / Zod `.strict()`** | `PUT /api/users/profile` con `{ isPremium: true, role: 'admin' }` | `400` | Rechazado |
| **SSRF en `photoUrl`** | `POST /api/nutrition/meals` con `http://169.254.169.254/latest/meta-data` | `400` | Rechazado |
| **XSS en `avatarUrl`** | `PUT /api/users/profile` con `javascript:alert(1)` | `400` | Rechazado |
| **Abuso de validación / prompt largo en IA** | `POST /api/ai/side-quest` con campos extra / prompt 5000 chars | `400` | Rechazado antes de consumir cuota Gemini |
| **XSS en renderizado React** | Meta con `<img src=x onerror=alert(1)>` en `/dashboard` | Texto literal (`hasInjectedImg: 0`) | Seguro |

---

## 2. Funcionalidad Real, Interacción entre Módulos y Casos Extremos

### Perfil 1 — Usuario cotidiano desde registro (`390×844` móvil)
- **Registro y Onboarding real por UI:** registro completo en `/register`, recorrido de los 7 pasos de `/onboarding` (plan `Medium`), aterrizaje correcto en `/dashboard`.
- **Cero fugas de UI dev:** confirmado `hasDevLeak: false` en todas las pantallas (sin `Demo data` ni `Debug de tiempo`).
- **Sincronización Fitness ↔ Nutrición ↔ Reto Principal:**
  - Registro de entrenamiento en `/fitness` mediante `LogWorkoutModal` → reflejado en `/dashboard` con insignia `"Fitness ·"`.
  - Inicio de sesión en vivo (`Entrenamiento Libre`), recarga de página en `/fitness` y verificación de recuperación (`live_open: true`, `live_persist: true`), seguido de descarte limpio.
  - Registro manual de comida en `/nutrition` mediante `QuickActionsSheet` → `LogMealModal` (con proteína decimal `42.5g`) → reflejado en `/dashboard` con insignia `"Nutrición ·"`.
- **Rutas públicas y redirección anónima:** `/`, `/login`, `/register`, `/legal` con `hOverflow: false`; acceso anónimo a `/dashboard` redirigió limpiamente a `/login`.

### Perfil 2 — Usuario extremo y matriz responsive (`320×568`, `390×844`, `1280×800` × Oscuro y Claro)
- **Datos cargados:** 5 metas custom extremas (incluyendo cadena sin espacios de >80 caracteres, `<img src=x onerror=alert(1)>` y metas con valor objetivo `1`), 15 comidas en un mismo día (tira de fotos `FoodPhotoGrid` con insignia `+10`), entrenamiento outdoor con distancia (`7.5 km`) y misión secundaria activa.
- **Matriz completa (30 combinaciones vistas × viewports × temas):**
  - **0 desbordamientos horizontales** (`hOverflow: false`, `overflowEls: []`) en `/dashboard`, `/nutrition`, `/fitness`, `/calendar` y `/settings` en `320×568`, `390×844` y `1280×800` tanto en tema oscuro como claro.
  - **0 errores en consola** (`consoleErrors: []`, `pageErrors: []`, `rejections: []`) y **0 errores HTTP `5xx`/`4xx` inesperados** durante la navegación real.
  - **Pluralización en métricas unitarias (`1`):** verificados `"1 día"`, `"1 sesión"`, `"1 pág"`, `"1 control"` en producción.
  - **404 autenticado en producción:** `/ruta-inexistente-qa` mostró la página en español `"Página no encontrada"` sin desbordamiento (`hOverflow: false`).

---

## 3. Hallazgos Nuevos Detectados en Producción y Corregidos Localmente

| ID | Severidad | Archivo | Problema encontrado en producción | Corrección aplicada |
| :--- | :---: | :--- | :--- | :--- |
| **PROD-01** | **Alta** | [`next.config.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/next.config.ts#L63) | La cabecera `Permissions-Policy` enviada por Vercel incluía `geolocation=()`, lo que bloquea el rastreo GPS (`navigator.geolocation.watchPosition`) de [`useOutdoorTracker.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/hooks/useOutdoorTracker.ts) en entrenamientos al aire libre. | Actualizado a `camera=(self), microphone=(self), geolocation=(self)`. Pendiente de push a `main` para reflejarse en producción. |
| **PROD-02** | **Baja** | [`dashboard/page.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/dashboard/page.tsx#L1078) | El texto oculto para lectores de pantalla (`sr-only`) en la pestaña de Misiones mostraba `"1 misiones pendientes hoy"` cuando había exactamente 1 misión pendiente. | Singularizado dinámicamente (`1 misión pendiente hoy` vs `N misiones pendientes hoy`). |

---

## 4. Verificación Local Posterior a las Correcciones y Limpieza

- **Vitest (`apps/frontend`):** `npx vitest run --exclude tests/phase2-4-vercel-routes-integration.test.ts` → **36/36 archivos, 248/248 tests aprobados**.
- **TypeScript (`apps/frontend`):** `npx tsc --noEmit` → **exit `0`**.
- **Limpieza en producción:** ambas cuentas temporales (`qa-prod-lucia-1796250006@example.com` y `aleksandra.prod-1796250006@northwind-holdings.example.com`) fueron eliminadas vía `DELETE /api/users/account` (`200 OK`) y todos los contextos incógnito CDP de `browser-use` fueron cerrados.
- **Nota de despliegue:** los dos ajustes finales ([`next.config.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/next.config.ts#L63) y [`dashboard/page.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/dashboard/page.tsx#L1078)) quedaron verificados localmente y listos para ser incluidos en tu próximo push a `main`.
