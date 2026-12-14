---
status: active
updated: 2026-12-14
scope: decisions
project: 75-days-v2
---

# ADR 0002: Stateless HS256 JWT Authentication

- **Status**: Accepted
- **Context**: API routes authenticate via a stateless HS256 JWT signed with `JWT_SECRET`, sent as `Authorization: Bearer <token>` (7-day expiration, payload `{ id }`).
- **Considered Options**: Token introspection per request; opaque session tokens in a shared table; external identity provider.
- **Consequences**: Zero DB lookup overhead for session validation and no shared session table, at the cost of no per-token revocation before expiry and global session invalidation if `JWT_SECRET` rotates. Tokens are stored in browser `localStorage` (`auth-storage`).
