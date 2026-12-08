---
version: 1
slug: "apps-frontend-app-squad-page-tsx"
primary_target: "apps/frontend/app/squad/page.tsx"
related_targets: ["apps/frontend/app/squad/loading.tsx"]
---

# Surface Brief: /squad

- **Scope:** `apps/frontend/app/squad/page.tsx`, `apps/frontend/app/squad/loading.tsx`, and modular squad components under `apps/frontend/components/squad/` (including mobile-native and accessibility fixes in `apps/frontend/app/globals.css`, `apps/frontend/components/Layout.tsx`, and `apps/frontend/app/manifest.ts` where scoped to `/squad`).
- **Mode:** `operate`
- **Audience & Job:** Personas en el reto 75 Days Challenge que abren `/squad` desde móvil (375px+) o escritorio para ver en menos de dos segundos quién va ganando hoy el duelo 1v1 en vivo, la diferencia exacta y qué le falta cerrar a cada uno, con fallback limpio a tabla si son 3+ miembros.
- **Constraints:** Preservar modo oscuro y modo claro (corrigiendo inversiones de tokens en light mode), respetar las paletas configurables por el usuario (`--accent-fill`, `--accent-soft`, `--accent-text`, `--on-accent`, `--surface-*`), español con voseo rioplatense, mobile-native (`>=44px` touch targets, `:active` feedback, `safe-area-inset-bottom`, `overscroll-contain`, `16px` inputs), sin datos inventados y manteniendo `AppLayout`, SSE/Redis realtime y todas las reglas de privacidad.

## Direction contract

- **THESIS:** Un Broadcast Scorebug + Lista Editorial que concentra toda la competencia en un único marcador hero 1v1 con barra tug-of-war unificada arriba y elimina por completo el "box dentro de box" debajo: métricas, metas diarias y side quests viven en listas planas con divisores hairline, con panel de invitación e instrucciones de puntaje bajo demanda en sheets y el historial de 14 días colapsado al pie.
- **OWN-WORLD:** Superficies semánticas de la app (`--surface-card` con `rounded-2xl` / `--radius-card`, `--divider` hairlines, sin `rounded-3xl` anidados ni `-m-2`), tipografía tabular de alto peso (`32px font-black tabular-nums`) para puntajes hero, piso mínimo de `12px` (`text-xs`) en toda etiqueta, acento de marca (`--accent-fill` / `--accent-soft`) para el líder/usuario activo y `--status-success` para metas cumplidas.
- **STORY:** Al abrir `/squad`, el usuario lee el marcador en vivo de hoy en menos de dos segundos, entiende la ventaja y cuánto falta cerrar, alterna entre su día y el del rival con tabs subrayados de 44px sin recargar ni perder contexto, y abre invitación, ayuda de puntaje, ajustes de privacidad o el historial de 14 días solo cuando lo necesita.
- **FIRST VIEWPORT:** Cabecera compacta de 1 fila (`Squad` + punto live sutil + 2 acciones de 44px: Invitar y Ajustes); debajo, 1 sola card hero 1v1 (`Hoy · Día X/75` y brecha arriba, cada jugador en stack vertical con avatar, nombre en 1 línea, racha y puntaje `32px tabular-nums` + metas cerradas, y barra tug-of-war unificada al pie); inmediatamente debajo, tabs subrayados (`Tu día` / rival), tira de 3 métricas con hairlines (`Pasos | Entreno | Dieta`) y lista plana de `Metas de hoy` con divisores hairline; al pie, fila colapsable para el historial de 14 días.
- **FORM:** Broadcast Scorebug + Lista Editorial (candidato #5 de 7, deal lead), `seed:c1cdabce16014702`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
