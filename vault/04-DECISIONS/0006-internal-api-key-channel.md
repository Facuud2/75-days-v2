---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0006: Internal Summary Channel Protected by Shared API Key

- **Status**: Proposed (implemented, not coupled to challenge streak/points)
- **Context**: `/api/internal/summary/[userId]/[date]` exposes daily health compliance protected by `x-internal-api-key` (`INTERNAL_API_KEY`).
- **Considered Options**: Forwarding user JWT; direct cross-DB access; shared internal API key.
- **Consequences**: Endpoint exists and responds when authenticated with `INTERNAL_API_KEY`, but challenge day-closing (`check-reset`) does not yet enforce diet/workout compliance from `health` when updating streaks or points.
