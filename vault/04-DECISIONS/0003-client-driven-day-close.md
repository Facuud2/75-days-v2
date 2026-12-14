---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0003: Client-Triggered Day Closing (`check-reset`)

- **Status**: Accepted
- **Context**: No server cron closes days or resets streaks. The frontend calls `POST /api/logs/check-reset` on session start/dashboard load; the endpoint computes the challenge day, closes previous uncompleted days as `fail`, updates streak, and initializes today's `DailyLog`.
- **Considered Options**: Nightly cron per timezone; lazy close on challenge read; client-triggered reset endpoint.
- **Consequences**: Requires no scheduler infrastructure and respects the user's browser timezone, but streak accuracy depends on the client opening the app and sending a valid timezone offset.
