---
status: active
updated: 2026-12-14
scope: index
project: 75-days-v2
---

# 75 Days Challenge — Vault Index

Personal 75-day challenge tracker (habits, AI nutrition, workouts, plans, squad).
Monolith Next.js 15 (App Router, React 19, Tailwind v4, Zustand) on Vercel + two Neon Postgres DBs (`core`/`75days`, `health`/`75days_health`) via Prisma 6 + optional Cloudflare Worker (`services/exercise-api`).

> **Scope rule:** Load only the file matching your task. Do NOT read `99-ARCHIVE/`, `Inbox/`, or `Drafts/` unless explicitly asked.

## Task Routing

| Task / Area | Read |
|---|---|
| System topology, DBs, API wrapper, constraints | `vault/01-ARCHITECTURE.md` |
| Tokens, themes, light/dark contrast, mobile UX, `/squad` rules | `vault/02-DESIGN-SYSTEM.md` |
| Active WIP, recent commits, blockers | `vault/03-CURRENT-STATE.md` |
| Architecture Decision Records (ADRs 0001–0007) | `vault/04-DECISIONS/` |
| Workouts, routines, AI planner, Strava, steps | `vault/05-MODULES/fitness.md` |
| BitePal AI meals, fasting, hydration, custom foods | `vault/05-MODULES/nutrition.md` |
| Membership tiers (`basico`/`pro`/`elite`), palettes, themes | `vault/05-MODULES/themes-and-plans.md` |
| JWT/Google auth, `handleRoute`, Prisma schemas, stores | `vault/05-MODULES/auth-and-data.md` |
| Squad, side quests, XP, cosmetics, `/u/[handle]` | `vault/05-MODULES/social-and-squad.md` |

## Key Repo Paths

- Frontend & API: `apps/frontend/` (`app/api/`, `components/`, `lib/server/`, `prisma/`, `store/`)
- Exercise catalog Worker: `services/exercise-api/` (fallback: `apps/frontend/public/data/exercises.es.json`)
- Design system rules: `design-system/75-days-challenge/MASTER.md` & `pages/squad.md`
