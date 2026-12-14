---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0007: `/squad` Flattens Box Hierarchy to Max Depth 2

- **Status**: Accepted (2026-12-08; implementation pending)
- **Context**: `/squad` had up to 5 nested bordered containers, consuming ~92px (24.5%) on 375px viewports and leaving ~72px for player names/streaks.
- **Considered Options**: Keep cards with tighter padding; *Arena Sin Cajas* (no hero card); *Pizarra de Brecha* (gap band + 3 tabs); *Broadcast Scorebug + Editorial List* (one hero card + flat hairline lists, invite/scoring in sheets, collapsed 14-day history).
- **Consequences**: Selected *Broadcast Scorebug + Editorial List* because it preserves the live 1v1 score focus and scales cleanly to 3+ members as a ranking inside the same single card. Requires splitting `apps/frontend/app/squad/page.tsx` into `components/squad/*`, adding `--accent-soft`, and banning nested boxes, `rounded-3xl` outside sheets, and text `< 12px` in `/squad`.
