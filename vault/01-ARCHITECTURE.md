---
status: active
updated: 2026-12-14
scope: architecture
project: 75-days-v2
---

# Architecture

## Stack Summary

- **Monolith (`apps/frontend`)**: Next.js `15.4.9` (App Router, `standalone` output), React `19.2.1`, TypeScript `5.9.3`, Tailwind CSS `4.1.11`, Motion `12.23.24`, Lucide React `0.553.0`.
- **State & Validation**: Zustand `5.0.11`, React Hook Form `7.71.2`, Zod `4.3.6`, `date-fns` `4.1.0`.
- **Persistence**: Two logical domains & independent Neon PostgreSQL databases (`75days` for `core`, `75days_health` for `health`), accessed in-process via Prisma `6.19.3` (`@prisma/adapter-neon` + `@neondatabase/serverless`).
- **Auth & Rate Limiting**: Stateless HS256 JWT (`jsonwebtoken`), `bcryptjs`, Google OAuth 2.0, Upstash Redis (`@upstash/ratelimit`, `@upstash/redis`), optional Sentry.
- **AI & Integrations**: Google Gemini (`@google/genai`), Strava API v3 (`axios`), optional Cloudflare Worker (`services/exercise-api` using Hono + R2) for the 876-exercise catalog (falls back to `apps/frontend/public/data/exercises.es.json`).
- **Testing**: Vitest `3.2.7` (unit/API), Playwright `1.65.0` + `@axe-core/playwright` (E2E/a11y), ESLint `9.39.1`.

## Repository Layout

```text
75-days-v2/
├── apps/frontend/
│   ├── app/                  # App Router pages & 97 same-origin Route Handlers (/api/*)
│   ├── components/           # Domain & UI components
│   ├── lib/                  # API clients, themes, plans, utils, and server/ (controllers, services, http.ts)
│   ├── prisma/               # core.schema.prisma, health.schema.prisma, migrations-*, seeds
│   ├── public/data/          # Static fallback: exercises.es.json (876 exercises)
│   ├── scripts/              # Maintenance (check-schema-drift.mjs) & load-test.mjs
│   └── tests/                # Vitest & Playwright suites
├── services/exercise-api/    # Optional Cloudflare Worker (Hono + R2)
├── design-system/            # MASTER.md & page overrides (e.g., pages/squad.md)
└── vault/                    # Knowledge base
```

## API & Database Patterns

- **Same-origin Route Handlers**: 97 handlers under `apps/frontend/app/api/*` wrapped by `handleRoute` (`apps/frontend/lib/server/http.ts`), which enforces JWT auth, `INTERNAL_API_KEY` (`/api/internal/*`), Upstash rate limits & AI daily quotas, payload limits, dev-route blocking in prod, and `requiredFeature` plan checks.
- **No cross-DB foreign keys**: `core` (`75days`) and `health` (`75days_health`) share only `userId` as a string maintained at the application layer.
- **Schema drift guard**: `apps/frontend/scripts/check-schema-drift.mjs` compares live Neon schemas against Prisma datamodels because `prisma migrate status` does not detect missing columns.

## Technical Constraints

- **Node 20+**, `npm run db:generate` required before build (`postinstall` runs it).
- **Client-side token storage**: JWT is stored in `localStorage` (`auth-storage`), not `httpOnly` cookies.
- **Dev-only flags**: `ENABLE_DEV_ENDPOINTS`, `ENABLE_MOCK_GOOGLE`, `DISABLE_HMR` must remain disabled in production.
- **Spanish (Rioplatense voseo)** is the product UI copy language ("empezá", "tenés", "adaptá", "revisá").
