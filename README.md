# 75 Days Challenge

Aplicación web full-stack para el seguimiento de retos de 75 días con metas dinámicas, nutrición asistida por IA, entrenamientos, hábitos diarios, progresión y comunidad.

Construida sobre **Next.js 15 (App Router)** desplegada en **Vercel**, con **PostgreSQL en Neon** y un **Cloudflare Worker** opcional (`services/exercise-api`) para servir el catálogo de ejercicios.

---

## Arquitectura

```text
┌───────────────────────────────────────────────────────────────────┐
│                    Vercel — apps/frontend                         │
│   Next.js 15 (App Router) · React 19 · Tailwind 4 · Zustand       │
│                                                                   │
│   UI / Páginas  ──(same-origin JWT Bearer)──▶  91 Route Handlers  │
│                                                (/api/*)           │
│                                                    │              │
│                        ┌───────────────────────────┴──────────┐   │
│                        ▼                                      ▼   │
│               Prisma Client (core)                 Prisma Client  │
│               core.schema.prisma                  (health)        │
│               @prisma/adapter-neon                health.schema   │
└────────────────────────┬──────────────────────────────────────┬───┘
                         │                                      │
                         ▼                                      ▼
            ┌────────────────────────┐             ┌────────────────────────┐
            │    Neon PostgreSQL     │             │    Neon PostgreSQL     │
            │       (75days)         │             │    (75days_health)     │
            └────────────────────────┘             └────────────────────────┘

┌──────────────────────────────────────────┐   ┌────────────────────────────┐
│  services/exercise-api (Opcional)        │   │  Integraciones externas    │
│  Cloudflare Worker + Hono + R2           │   │  · Gemini AI (@google/genai)│
│  Catálogo de 876 ejercicios              │   │  · Google OAuth 2.0        │
│  Fallback: /data/exercises.es.json       │   │  · Strava OAuth / API v3   │
└──────────────────────────────────────────┘   │  · Upstash Redis (RL / IA) │
                                               │  · Sentry (opcional)       │
                                               └────────────────────────────┘
```

> **Sobre `core` y `health`:** ya **no** existen microservicios separados ni despliegues independientes. `core` y `health` son únicamente los **dos dominios lógicos y bases de datos PostgreSQL en Neon** (`75days` y `75days_health`), accedidos *in-process* desde los Route Handlers de Next.js mediante dos clientes **Prisma 6** (`core.schema.prisma` y `health.schema.prisma`) con `@prisma/adapter-neon` y `@neondatabase/serverless`. No hay foreign keys entre ambas bases; la relación se mantiene por `userId` a nivel de aplicación.

**Autenticación y capa HTTP:**
- **JWT stateless (HS256)** enviado en `Authorization: Bearer <token>` (Email/Password con `bcryptjs` y **Google OAuth 2.0**).
- Wrapper centralizado `handleRoute` (`apps/frontend/lib/server/http.ts`) que gestiona verificación JWT, autenticación interna (`INTERNAL_API_KEY`), rate limiting y cuotas de IA en Upstash Redis, límites de payload, bloqueo de rutas dev en producción y permisos por plan (`basico` | `pro` | `elite`).

---

## Stack tecnológico

| Capa | Tecnologías y versiones |
|---|---|
| **Framework & UI** (`apps/frontend`) | Next.js `15.4.9` (App Router, `standalone`), React `19.2.1`, TypeScript `5.9.3`, Tailwind CSS `4.1.11`, Motion `12.23.24`, Lucide React `0.553.0` |
| **Estado, formularios y validación** | Zustand `5.0.11`, React Hook Form `7.71.2`, Zod `4.3.6`, `date-fns` `4.1.0` |
| **Base de datos y ORM** | PostgreSQL en Neon (`@neon/config`), Prisma `6.19.3`, `@prisma/adapter-neon` `6.19.3`, `@neondatabase/serverless` `1.2.1` |
| **Auth, seguridad y observabilidad** | `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3`, `@upstash/ratelimit` `2.2.1`, `@upstash/redis` `1.41.0`, Sentry (opcional) |
| **IA e integraciones** | `@google/genai` `3.6.0`, Google OAuth 2.0, Strava API v3 (`axios` `1.13.6`) |
| **Catálogo de ejercicios** (`services/exercise-api`) | Cloudflare Workers (`wrangler` `4.16.1`), Hono `4.7.10`, TypeScript `5.8.3`, Cloudflare R2 |
| **Testing y calidad** | Vitest `3.2.7`, Playwright `1.65.0`, `@axe-core/playwright` `4.14.0`, ESLint `9.39.1` |

---

## Funcionalidades principales

- **Challenges de 75 días y metas dinámicas:** inicio y abandono de retos, metas diarias y por período, metas personalizadas y control automático de reinicio por incumplimiento.
- **Daily Logs y métricas:** registro diario por meta, métricas corporales, visibilidad/privacidad granular y estadísticas diarias, semanales y mensuales.
- **Nutrición e IA (BitePal):** registro de comidas, objetivos calóricos y de macros, alimentos personalizados con catálogo de ingredientes base, escáner y recomendaciones con **Gemini AI**, **ayuno intermitente**, **hidratación** y **rutinas de comidas** aplicables en un clic.
- **Fitness y entrenamientos:** registro de sesiones, series y cargas, historial por ejercicio, rutinas y planes de entrenamiento, ejercicios personalizados, **catálogo de 876 ejercicios** (Cloudflare Worker con fallback estático), **contador de pasos** e integración con **Strava**.
- **Squad (comunidad):** grupos de reto con invitaciones regenerables, controles de privacidad y seguimiento compartido.
- **Side Quests, progresión y cosméticos:** misiones secundarias con subtareas, sistema de progresión con reclamo de recompensas y tienda de cosméticos equipables.
- **Perfil público y planes:** perfil compartible en `/u/[handle]`, exportación de cuenta y niveles de membresía (`basico`, `pro`, `elite`).

---

## Estructura del repositorio

```text
75-days-v2/
├── apps/
│   └── frontend/                     # Aplicación full-stack Next.js 15 (Vercel)
│       ├── app/
│       │   ├── api/                  # 91 Route Handlers same-origin (/api/*)
│       │   ├── dashboard/            # Páginas App Router (dashboard, calendar, fitness,
│       │   ├── nutrition/            #   nutrition, squad, profile, u/[handle], settings...)
│       │   └── ...
│       ├── components/               # Componentes UI y módulos de dominio
│       ├── lib/                      # Clientes API, utilidades y lógica server (lib/server/)
│       ├── prisma/
│       │   ├── core.schema.prisma    # Esquema del dominio core (DB 75days)
│       │   ├── health.schema.prisma  # Esquema del dominio health (DB 75days_health)
│       │   ├── migrations-core/      # Migraciones de core
│       │   ├── migrations-health/    # Migraciones de health
│       │   ├── seed-core.ts          # Seed inicial de core (SideQuestTemplate)
│       │   └── seed-health.ts        # Seed inicial de health (ingredientes base)
│       ├── public/data/
│       │   └── exercises.es.json     # Fallback estático del catálogo de 876 ejercicios
│       ├── scripts/                  # Scripts de mantenimiento y load testing
│       └── tests/                    # Tests unitarios (Vitest) y E2E (Playwright)
├── services/
│   └── exercise-api/                 # Cloudflare Worker (Hono + R2) para el catálogo de ejercicios
├── docs/                             # Documentación técnica, ADRs y reportes de auditoría
├── neon.ts                           # Configuración del proyecto y ramas de Neon
└── package.json                      # Dependencias raíz de configuración Neon
```

---

## Quick Start

### Prerrequisitos

- **Node.js 20+** y `npm`
- Una base de datos **PostgreSQL en Neon** (recomendado) o **PostgreSQL 16 local** con dos bases creadas: `75days` y `75days_health`

### 1. Instalar dependencias y configurar entorno

```bash
cd apps/frontend
npm install
cp .env.example .env.local
```

Completá al menos `DATABASE_URL` y `JWT_SECRET` en `apps/frontend/.env.local`:

```bash
# Generar un JWT_SECRET seguro
openssl rand -hex 32
```

### 2. Generar clientes Prisma y levantar la app

```bash
# Genera los clientes Prisma para core y health (también corre en postinstall)
npm run db:generate

# Inicia Next.js en modo desarrollo (http://localhost:3000)
npm run dev
```

Verificá el estado de la API y la conectividad a ambas bases de datos:

```bash
curl "http://localhost:3000/api/health?deep=1"
```

### 3. (Opcional) Levantar `services/exercise-api` en local

Si no se configura `NEXT_PUBLIC_EXERCISE_API_URL`, la app usa automáticamente el catálogo estático `public/data/exercises.es.json`. Para correr el Worker localmente:

```bash
cd services/exercise-api
npm install
npm run dev   # http://localhost:8787
```

Luego agregá `NEXT_PUBLIC_EXERCISE_API_URL="http://localhost:8787"` en `apps/frontend/.env.local`.

---

## Variables de entorno

Archivo: `apps/frontend/.env.local` (o variables del proyecto en Vercel).

### Requeridas

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Connection string principal de PostgreSQL (Neon o Postgres local) para la base `core` (`75days`). |
| `JWT_SECRET` | Secreto HS256 para firmar y verificar los tokens JWT de sesión. |

### Overrides de base de datos (opcionales)

| Variable | Descripción |
|---|---|
| `DATABASE_URL_UNPOOLED` | Connection string directa (sin pooler) para migraciones y operaciones administrativas. |
| `CORE_DATABASE_URL` | Override explícito para la base `core` (por defecto usa `DATABASE_URL`). |
| `HEALTH_DATABASE_URL` | Override explícito para la base `health` (si se omite, se deriva automáticamente de `DATABASE_URL` apuntando a `/75days_health`). |

### Integraciones opcionales

| Variable | Descripción |
|---|---|
| `GEMINI_API_KEY` | Clave de Google Gemini para BitePal AI, recomendaciones, planes y asistente. |
| `GOOGLE_CLIENT_ID` | Client ID de Google OAuth 2.0 (verificación server-side). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Client ID público de Google Identity Services para el botón de login. |
| `STRAVA_CLIENT_ID` | Client ID de la aplicación de Strava. |
| `STRAVA_CLIENT_SECRET` | Client Secret de Strava. |
| `STRAVA_REDIRECT_URI` | URL de callback OAuth de Strava (`/api/strava/callback`). |
| `TOKEN_ENCRYPTION_KEY` | Clave AES para cifrar tokens OAuth de Strava en reposo. |
| `NEXT_PUBLIC_EXERCISE_API_URL` | URL base del Worker `services/exercise-api` (sin definir, usa `/data/exercises.es.json`). |

### Rate limiting, cuotas de IA y observabilidad (opcionales)

| Variable | Descripción |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Endpoint REST de Upstash Redis para rate limiting distribuido y cuotas de IA. |
| `UPSTASH_REDIS_REST_TOKEN` | Token REST de Upstash Redis. |
| `RATE_LIMIT_FAIL_CLOSED` | Si es `true`, rechaza requests si Redis no responde. |
| `AI_DAILY_USER_QUOTA` | Cuota diaria de llamadas a IA por usuario. |
| `AI_USER_BURST_PER_MIN` | Límite de ráfaga por minuto para endpoints de IA. |
| `AI_MAX_CONCURRENT_PER_USER` | Máximo de requests de IA simultáneos por usuario. |
| `FRONTEND_URL` | URL canónica de la app (redirecciones OAuth y links). |
| `INTERNAL_API_KEY` | Clave para endpoints internos (`/api/internal/*`). |
| `SENTRY_DSN` | DSN de Sentry para captura de errores en producción. |

> **Flags de desarrollo (solo entornos locales/no productivos):** `ENABLE_DEV_ENDPOINTS`, `ENABLE_MOCK_GOOGLE`, `DISABLE_HMR`.

---

## Mapa de API (`/api/*`)

Los **91 Route Handlers** viven en `apps/frontend/app/api/` y se consumen *same-origin*:

| Dominio | Cantidad | Rutas principales |
|---|---:|---|
| **Auth** | 6 | `/api/auth/{register, login, google, me, onboarding-status, complete-onboarding}` |
| **Challenges** | 4 | `/api/challenges/{start, abandon, current, current/custom-goals}` |
| **Logs** | 6 | `/api/logs`, `/api/logs/check-reset`, `/api/logs/[date]/goal/[goalId]`, `/api/logs/[date]/metrics`, `/api/logs/goals/[goalId]/privacy`, `/api/logs/periods/[periodGoalId]` |
| **Nutrition** | 16 | `/api/nutrition/{meals, meals/[param], goals, custom-foods, custom-foods/[id], custom-foods/ingredients, fasting, fasting/{active, start, end}, hydration, hydration/[id], hydration/goal, routines, routines/[id], routines/[id]/apply}` |
| **Workouts & Exercises** | 12 | `/api/workouts`, `/api/workouts/[param]`, `/api/workouts/{recent, overview, last-sets}`, `/api/workouts/exercise-history/[exerciseId]`, `/api/workouts/plans`, `/api/workouts/plans/[id]`, `/api/workouts/routines`, `/api/workouts/routines/[id]`, `/api/exercises/custom`, `/api/exercises/custom/[id]` |
| **Steps** | 2 | `/api/steps`, `/api/steps/goal` |
| **Stats** | 3 | `/api/stats/{daily/[date], weekly, monthly}` |
| **Strava** | 4 | `/api/strava/{auth, callback, status, sync}` |
| **AI** | 8 | `/api/ai/{analyze-meal, assistant, custom-plan, meal-recommendations, side-quest, task-assistant, transcribe, workout-plan}` |
| **Quests** | 6 | `/api/quests`, `/api/quests/available`, `/api/quests/[id]/{progress, restart, privacy, tasks/[taskId]}` |
| **Squad** | 5 | `/api/squad`, `/api/squad/{join, leave, privacy, invite/regenerate}` |
| **Users & Cosmetics** | 10 | `/api/users/{profile, profile/public, password, account, export, plan, progression/claim, cosmetics, cosmetics/purchase, cosmetics/equip}` |
| **Public Profile** | 1 | `/api/public/profile/[handle]` |
| **Sync** | 2 | `/api/sync`, `/api/sync/[date]` |
| **Health & Internal** | 2 | `/api/health` (soporta `?deep=1`), `/api/internal/summary/[userId]/[date]` |
| **Dev** *(bloqueado en prod)* | 4 | `/api/dev/{complete-challenge, reset-account, simulate-day, time-travel}` |

---

## Testing, calidad y scripts

### `apps/frontend`

| Comando | Acción |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo Next.js en `:3000`. |
| `npm run build` | Ejecuta `npm run db:generate` y compila la app (`next build`). |
| `npm run start` | Arranca el build standalone (`node .next/standalone/server.js`). |
| `npm run lint` | Ejecuta ESLint (`eslint .`). |
| `npm run db:generate` | Genera ambos clientes Prisma (`core` y `health`). |
| `npm run test:unit` | Corre la suite de tests unitarios e integración con **Vitest**. |
| `npm run e2e` | Corre los tests E2E y de accesibilidad con **Playwright** (Chromium). |
| `npm run test:load` | Ejecuta las pruebas de carga (`node scripts/load-test.mjs`). |

### `services/exercise-api`

| Comando | Acción |
|---|---|
| `npm run dev` | Levanta el Worker localmente con Wrangler en `:8787`. |
| `npm run test` | Corre la suite de tests del Worker con **Vitest**. |
| `npm run typecheck` | Verifica tipos TypeScript (`tsc --noEmit`). |
| `npm run build:catalog` | Compila el catálogo de ejercicios. |
| `npm run upload:r2` | Sube los assets del catálogo a Cloudflare R2. |
| `npm run deploy` | Despliega el Worker en Cloudflare (`wrangler deploy`). |

---

## Documentación adicional

La documentación detallada de arquitectura, modelo de datos, referencias de API, ADRs y reportes técnicos se encuentra en [`docs/`](./docs/README.md).
