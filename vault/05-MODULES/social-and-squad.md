---
status: active
updated: 2026-12-14
scope: module-social-and-squad
project: 75-days-v2
---

# Social, Squad, Quests & Cosmetics

## Squad

- **Page & Store**: `apps/frontend/app/squad/page.tsx`, `apps/frontend/store/useSquadStore.ts`, `apps/frontend/lib/server/controllers/core/squadController.ts`
- **API**: `/api/squad`, `/api/squad/{join, leave, privacy, invite/regenerate}`
- **Models (`core.schema.prisma`)**: `Squad`, `SquadMember`, `SquadDailySnapshot`
- **Redesign Spec (Pending)**: *Broadcast Scorebug + Editorial List* (`design-system/75-days-challenge/pages/squad.md`, `vault/04-DECISIONS/0007-squad-max-depth-2.md`). Supports 1v1 duel focus and 3+ member ranking inside a single hero card (`SquadScorebug`), flat hairline lists below, invite/scoring in bottom sheets, and collapsed 14-day history.

## Side Quests

- **Controller & Store**: `questController.ts`, `useQuestStore.ts`
- **API**: `/api/quests`, `/api/quests/available`, `/api/quests/[id]/{progress, restart, privacy, tasks/[taskId]}`, `/api/ai/side-quest`
- **Models**: `SideQuest`, `SideQuestTemplate`, `SideQuestTaskTemplate`, `SideQuestRun`, `SideQuestTask`, `SideQuestTaskLog`
- **Rules**: Adopted quests are independent copies of global templates. Active count is plan-gated (2 `basico`, 5 `pro`, unlimited `elite`).

## Progression, Cosmetics & Public Profile

- **Controllers**: `userController.ts`, `cosmeticsController.ts`, `publicProfileController.ts`
- **API**:
  - `/api/users/{profile, profile/public, password, account, export, progression/claim}`
  - `/api/users/cosmetics`, `/api/users/cosmetics/{purchase, equip}`
  - `/api/public/profile/[handle]` (public page `/u/[handle]`)
- **Models**: `Achievement` (recomputed on `GET /api/users/profile`), `XpEvent`, `UserCosmetic`
- **Share Progress**: `ShareProgressModal.tsx`, `lib/utils/{shareCardData,shareCardRenderer,shareCardTheme}.ts` (active WIP).
