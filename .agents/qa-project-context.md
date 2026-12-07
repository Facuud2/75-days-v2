# QA Project Context — 75 Days Challenge

> Actualizado el 2026-12-06 (migración consolidada a monolito Next.js en Vercel + Neon Postgres).
> Matriz de riesgos detallada de `/fitness` y `/nutrition`: [docs/risk-matrix-fitness-nutrition.md](../docs/risk-matrix-fitness-nutrition.md).
> Valores detectados citados con su archivo; lo no verificable figura como **Desconocido**.

## Product

Aplicación de retos personales de 75 días: el usuario elige una dificultad, cumple metas diarias, y registra nutrición, hidratación, ayuno y entrenamiento.

**Tipo**: aplicación web de consumo (SaaS de un solo usuario por cuenta, con funciones sociales de Squad y perfil público).

**Journeys críticos** (si falla, la app no sirve):

1. Registro → creación automática de reto y primer día.
2. Login (email/password o Google OAuth) → restauración de sesión con JWT.
3. Onboarding → completar edad, peso, altura y peso objetivo.
4. Dashboard → ver día actual, metas y racha.
5. Marcar metas del día → actualización de puntos y racha.
6. `check-reset` → cierre del día anterior y creación del día actual.
7. Registrar comida → totales de calorías y macros (manual, rutinas o escáner IA).
8. Registrar entrenamiento → estimación de calorías, tracker en vivo y sincronización de metas.
9. Ver perfil → estadísticas, historial de peso, logros, cosméticos y plan de membresía.
10. Abandonar o iniciar un reto nuevo.

**URLs**:
- Desarrollo: `http://localhost:3000` (Next.js App Router: frontend + `/api/*` same-origin) y opcionalmente `http://127.0.0.1:8787` (`services/exercise-api`).
- Producción: Vercel (`75-days-v2.vercel.app`) + Neon Postgres (2 bases lógicas: `75days` y `75days_health`) + Cloudflare Workers (`services/exercise-api`, con fallback estático).

## Tech Stack

Monorepo sin workspace manager (`turbo.json`/`pnpm-workspace.yaml`/`nx.json` ausentes); cada paquete tiene su propio `package.json` y `node_modules`.

### `apps/frontend` (Monolito Next.js Full-Stack)
- Next.js 15 (App Router, 91 route handlers en `app/api/*`) · React 19 · TypeScript 5.9.3
- Tailwind CSS 4 · Zustand 5 · react-hook-form 7 · Zod 4 · Motion 12 · Lucide icons
- Prisma 6.19 (`core.schema.prisma` y `health.schema.prisma`) con `@neondatabase/serverless` + `@prisma/adapter-neon`
- `@google/genai` (Gemini AI) · `jsonwebtoken` · `bcryptjs` · `@upstash/ratelimit` + `@upstash/redis`
- Fuente: `apps/frontend/package.json`, `apps/frontend/next.config.ts`

### `services/exercise-api` (Microservicio Cloudflare Workers)
- Hono 4 · Cloudflare Workers + R2 · TypeScript 5.8 · Vitest 3 · Wrangler 4
- Sirve el catálogo de 876 ejercicios (ES/EN); fallback estático en `apps/frontend/public/data/exercises.es.json`
- Fuente: `services/exercise-api/package.json`

### Infraestructura
- Vercel (Next.js App Router + Serverless Functions)
- Neon Postgres: dos bases independientes (`75days` para dominio `core`, `75days_health` para dominio `health`) gestionadas vía `neon.ts` y Prisma (`apps/frontend/prisma/`)
- Upstash Redis (rate limiting distribuido y cuotas diarias de IA)
- Observabilidad: `SENTRY_DSN` opcional (sin dependencias extra) + `/api/health?deep=1`

## Test Stack

### E2E / Integration
- **Framework**: Playwright (`apps/frontend/playwright.config.ts`), 16 specs en `apps/frontend/tests/*.spec.ts`.

### Unit / Component
- **Framework**: Vitest (`apps/frontend/vitest.config.ts`), 58 archivos en `apps/frontend/tests/**/*.test.ts` (`npm run test:unit`).
- **Exercise API**: Vitest en `services/exercise-api` (`npm test`).

### Cobertura
- Ninguna medida automática en CI. No hay Istanbul/V8 configurado como gate.

## CI/CD

- **Plataforma**: GitHub Actions (`.github/workflows/ci.yml`).
- **Jobs activos**:
  - `frontend`: `npm run lint`, `npx tsc --noEmit`, `npm run test:unit`, `npm run build`
  - `exercise-api`: `npm run typecheck`, `npm test`
- **Qué bloquea un deploy**: errores de lint, typecheck, unit tests o build en PR/push a `main`.

## Environments

| Entorno | Existe | Notas |
|---|---|---|
| Desarrollo | Sí | `next dev` en `:3000` conectado a Neon (rama dev/preview); integraciones externas opcionales |
| Preview | Sí | Vercel previews + ramas efímeras de Neon (`neon.ts`) |
| Producción | Sí | Vercel (`75-days-v2.vercel.app`) + Neon (`production`) + Cloudflare Workers |

**Paridad**: en desarrollo, Strava y Gemini pueden estar deshabilitados si faltan credenciales; el catálogo de ejercicios hace fallback al JSON estático si no se configura `NEXT_PUBLIC_EXERCISE_API_URL`.

## Quality Goals

**Propuestos**:

| Métrica | Objetivo propuesto |
|---|---|
| Cobertura de líneas en controladores | 70 % |
| Cobertura de `calorieCalculator` | 100 % |
| E2E de journeys críticos | top 5 (registro, login, marcar metas, comida, entrenamiento) |
| Flakiness | < 2 % en ventana de 30 días |
| Duración de suite unitaria | < 3 min |
| Duración de E2E | < 15 min |

Estos números son propuestas, no compromisos.

## Risk Areas

| Área | Nivel | Impacto de negocio | Notas |
|---|---|---|---|
| Cierre de día y racha (`check-reset`) | **Crítico** | Alto impacto + alta probabilidad | Depende del cliente; lógica de fechas y zona horaria. Evidencia: `docs/findings.md` F-04 |
| Deriva de esquema (`core` / `health`) | **Crítico** | Alto impacto + probabilidad demostrada | Dos esquemas Prisma y migraciones separadas (`migrations-core/`, `migrations-health/`) |
| Autenticación JWT y entitlements | Importante | Alto impacto, baja frecuencia de cambio | JWT bearer en `localStorage`, planes `basico`/`pro`/`elite` validados en `handleRoute` |
| Nutrición y macros | **Crítico / Alto** | Alto impacto, cálculo y GenAI | Ver `docs/risk-matrix-fitness-nutrition.md` (R-05, R-06, R-08, R-10) |
| Fitness, live tracker y goal sync | **Crítico** | Alto impacto cross-DB y concurrencia | Ver `docs/risk-matrix-fitness-nutrition.md` (R-01, R-03, R-04, R-07) |
| Integraciones externas (Strava, Google OAuth, Gemini) | Importante | Alto impacto, alta volatilidad | Dependientes de credenciales externas y cuotas; tokens Strava cifrados con `TOKEN_ENCRYPTION_KEY` |
| Perfil y logros | Monitor | Impacto medio, alta probabilidad de fallo | Recálculo de logros y telemetría |
| Frontend / UI | Monitor | Impacto medio | Cubierto parcialmente por Playwright specs |

## Team

- **Desarrolladores**: 1 (`Facuud2`).
- **QA**: 0.
- **Modelo de ownership**: el desarrollador es dueño de todos los tests. Automatización de bajo costo (Playwright + Vitest) y gates de CI.

## Conventions

- **Naming de archivos**: `camelCase.ts` en `lib/server/` y `lib/api/`; `PascalCase.tsx` en `components/`; páginas en `app/<ruta>/page.tsx`; handlers en `app/api/**/route.ts`.
- **Estructura**: monolito Next.js organizado en `app/` (páginas y API routes), `components/`, `store/`, `lib/api/`, `lib/server/` (controladores, `http.ts`, `db.ts`, `rateLimit.ts`), `prisma/`.
- **Branching**: `main` protegida por PRs; ramas `feat/*`, `fix/*`, `devops/*`.
- **Selectores E2E**: `data-testid` en kebab-case y roles accesibles.
- **Estilo de errores**: centralizado vía `handleRoute` (`apps/frontend/lib/server/http.ts`).
- **Documentación**: `docs/` (arquitectura, API, modelo, plan) + `GLOSSARY.md` + `docs/adr/`.

## Provenance

| Sección | Fuente |
|---|---|
| Product | `PRODUCT.md`, `apps/frontend/app/` |
| Tech Stack | `apps/frontend/package.json`, `services/exercise-api/package.json`, `neon.ts` |
| Test Stack | `apps/frontend/vitest.config.ts`, `apps/frontend/playwright.config.ts` |
| CI/CD | `.github/workflows/ci.yml` |
| Environments | `apps/frontend/.env.example`, `neon.ts` |
| Risk Areas | `docs/findings.md`, `docs/risk-matrix-fitness-nutrition.md` |
| Conventions | lectura de `apps/frontend/` |
