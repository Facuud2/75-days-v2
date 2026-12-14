---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0001: Dual-Domain Separation with Independent Databases

- **Status**: Accepted (evolved: Express services consolidated into Next.js Route Handlers, two Neon DBs retained)
- **Context**: `core` (identity, challenges, goals, quests, achievements, squad, cosmetics) and `health` (nutrition, hydration, fasting, workouts, steps, stats) were separated into two PostgreSQL databases (`75days` and `75days_health`) with no cross-database foreign keys.
- **Considered Options**: Single monolith DB; two services sharing one DB; two domains with independent DBs.
- **Consequences**: Domain isolation allows independent schema evolution and migrations, but `userId` referential integrity must be maintained at the application layer. Cross-domain transactions do not exist; deleting a user requires cleaning both databases explicitly.
