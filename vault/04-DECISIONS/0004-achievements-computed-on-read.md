---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0004: Achievements Computed on Profile Read

- **Status**: Accepted
- **Context**: Achievement definitions live in the profile controller (`userController.ts`). Each `GET /api/users/profile` call recomputes progress from user history and upserts `Achievement` records.
- **Considered Options**: Domain events on every goal/day completion; periodic background job; pure read-only computation without persistence.
- **Consequences**: New achievements apply retroactively without instrumenting every mutation path. However, a `GET` request performs DB writes, cost scales with history length, and a write failure can break profile reads.
