# Agent Instructions — 75-days-v2

Start every task by reading `vault/00-INDEX.md` (<=300 tokens).

## Progressive Disclosure
- Load only the specific `vault/` files mapped to your task in `vault/00-INDEX.md`.
- Do NOT read `vault/99-ARCHIVE/`, `vault/Inbox/`, or `vault/Drafts/` unless explicitly requested.
- Verify live code in `apps/frontend/` or `services/exercise-api/` before making changes; treat `vault/` as the index and architectural contract.

## Vault Maintenance
- Keep all `vault/` files in concise, declarative English with YAML frontmatter (`status`, `updated`, `scope`, `project: 75-days-v2`) in the first 6 lines.
- Update `vault/` only when your diff changes architecture, design rules, module contracts, decisions, or current state.
- Never duplicate legacy docs into active vault pages; put historical logs in `vault/99-ARCHIVE/`.
