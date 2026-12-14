---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0005: Versioned Migrations and Schema Drift Checks

- **Status**: Accepted (updated: both `core` and `health` now use versioned migrations)
- **Context**: Historically `core` used versioned SQL migrations while `health` used `prisma db push`, causing untracked schema drift. `prisma migrate status` also failed to detect missing columns against live Neon DBs.
- **Considered Options**: `db push` in both; versioned migrations in both; single shared schema.
- **Consequences**: Both `apps/frontend/prisma/migrations-core/` and `migrations-health/` now maintain versioned SQL migrations. `apps/frontend/scripts/check-schema-drift.mjs` (`prisma migrate diff --from-url ... --to-schema-datamodel ...`) must be used to verify live Neon schemas before/after deploy.
