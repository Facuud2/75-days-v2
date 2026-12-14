# /squad — Rediseño mobile-first "Broadcast Scorebug + Lista Editorial"

> Documento de planificación e implementación. Fuente de verdad para reconstruir `/squad`.
> Fecha: 2026-12-08 · Estado: **dirección aprobada, implementación pendiente**.
>
> | Artefacto | Ruta | Rol |
> |---|---|---|
> | Este plan | `docs/design/squad-mobile-redesign.md` | Auditoría, decisión, fases y criterios de aceptación |
> | Override de diseño | [`design-system/75-days-challenge/pages/squad.md`](../../design-system/75-days-challenge/pages/squad.md) | Reglas que pisan a `MASTER.md` en `/squad` |
> | Surface brief (Impeccable) | [`.impeccable/surfaces/apps-frontend-app-squad-page-tsx.md`](../../.impeccable/surfaces/apps-frontend-app-squad-page-tsx.md) | Direction contract que audita el finish review |
> | Sketch aprobado | [`docs/design/squad-assets/scorebug-sketch-390.html`](squad-assets/scorebug-sketch-390.html) | Composición del primer viewport (390×844) |
> | ADR | [`docs/adr/0007-squad-profundidad-maxima-2.md`](../adr/0007-squad-profundidad-maxima-2.md) | Por qué se aplana la jerarquía de cajas |
>
> Nivel de confianza de los hallazgos: **Leído** (verificado en código por tres auditores + verificador cruzado). Lo que exige hardware real está marcado aparte (§6).
>
> ⚠️ Las referencias `L###` apuntan a `page.tsx` en el commit `8df4531`. Hay cambios locales sin commitear en ese archivo (+10 líneas al 2026-12-08), así que algunas líneas pueden estar corridas; buscá por la clase o el texto citado.

---

## 1. Resumen ejecutivo

`/squad` no se ve genérico por tener muchos datos, sino porque **todo vive dentro de una caja dentro de otra caja**: hasta 5 niveles de `rounded-3xl border` → `rounded-2xl border bg-inset` → pill → badge. En 375px eso se come hasta **92px de ancho (24,5%)** y deja al dato que importa —quién va ganando hoy— en una columna de ~72px con el nombre truncado.

La dirección aprobada concentra la competencia en **una única card hero** (marcador 1v1 con barra tug-of-war) y saca todo lo demás a **listas planas con hairlines**. Invitación y "¿Cómo se puntúa?" pasan a sheets bajo demanda; el historial de 14 días queda colapsado al pie.

**Decisiones del usuario (2026-12-08):**

1. Lo primero que se lee: **marcador del día en vivo** (quién gana, diferencia exacta, qué le falta a cada uno).
2. Caso principal: **duelo 1v1**, con fallback limpio a tabla si hay 3+ miembros.
3. A segundo plano: **historial de 14 días** (colapsable) e **invitación + ayuda de puntaje** (sheets).

---

## 2. Estado actual (auditoría)

Base: `apps/frontend/app/squad/page.tsx` (monolito de 1.365 líneas, sin subcomponentes extraídos) + `apps/frontend/app/squad/loading.tsx` (12 líneas). Shell: `components/Layout.tsx:399` (`px-4` → 343px útiles en 375px).

### 2.1 Mapa de "box dentro de box" (375px)

| Sección | Prof. | Cadena (`page.tsx`) | Costo en 375px |
|---|:-:|---|---|
| Header | 2 | `flex-wrap` L294 → 4 pills/botones con borde (L309, L348, L361, L369) | Salta a 2 filas; el chrome compite con el `h1` |
| Invitación | **4** | card L491 → icon box L495 + fila L523 → code box inset L524 + 3 botones | 66px perdidos; `min-w-[160px]` fuerza 2 filas |
| VS Hero | **5** | card L657 → grid L697 → botón `p-2 -m-2` L703/L762 → avatar + rank badge + pill "Vos" + bonus chips L827–858 (+ ayuda inset L680) | ~126px por jugador → ~72px para nombre+racha; L736/L788 sin `flex-wrap` |
| Detail Inspector | **5** | card L967 → tabs L983 + 5 stat pills L1014–1043 + cada meta en card L1060 + foto L1099 + cada quest en card L1120 | 92px perdidos (24,5%); 5–10 mini-cards dentro de una card |
| Matriz 14 días | 3–4 | card L1147 → `grid-cols-7` L1185 → tiles `h-9` L1205 | Celdas ~39×36px (< 44px) |
| Privacy sheet | 3 | overlay L1227 → sheet L1238 → 3 cards inset L1283 | Cards donde van filas con hairline |
| Sin squad | 3 | grid L389 → 2 cards gemelas L392/L441 | Sin jerarquía primaria/secundaria |

### 2.2 Tells de AI-slop

1. **`--accent-soft` no existe** en `globals.css` y se usa sin fallback (L75, L397, L496, L751): avatar fallback, íconos y badge `VS` quedan transparentes.
2. **Monotonía de cards**: mismo `rounded-3xl border bg-card` en L392, L441, L491, L657, L871, L967, L1147; mismo `rounded-2xl border bg-inset` en L524, L680, L1060, L1099, L1120, L1283.
3. **Sopa de pills (16+ por viewport)**, ninguna stat pill con `whitespace-nowrap`.
4. **Hacks de margen negativo**: `p-2 -m-2` (L703, L762), `px-2 -mx-2` (L913).
5. **Tipografía sub-12px en 20+ lugares** (`text-[9px]`, `[10px]`, `[10.5px]`, `[11px]`).
6. **Sin punto focal**: el puntaje hero (`text-xl` = 20px, L737/L792) es más chico que el `h1` (24px).
7. Glifo `✓` crudo (L1136) mezclado con Lucide.
8. `hover:scale-105` que mueve layout (L1205); `animate-ping`/`animate-pulse` sin `motion-reduce` (L320, L381, `loading.tsx:3`); glow esmeralda hardcodeado (L659).
9. Copy redundante: eyebrow fijo "Competencia 1v1" (L298) aun con 3+ miembros; "Detalle de tu día" (L1007) repite el tab "Tu día".
10. Tres skeletons que no coinciden (`loading.tsx`, inline L381, `RouteBootSkeleton.tsx` sin rama `/squad`).
11. `<AuthGuard>` redundante (L291; ya lo envuelve `app/layout.tsx:79`).

### 2.3 Desvíos de `MASTER.md` y tokens

- Radios: `--radius-card: 16px` (`globals.css:147–149`) vs `rounded-3xl` (24px) en todas las cards.
- `MASTER.md:16` prohíbe blanco sobre rose-500 → violado en L1193 (`bg-rose-500/80 text-white`).
- `MASTER.md:217` (hover que mueve layout) y `:234` (reduced motion) violados.
- Tipografía: MASTER pide Barlow Condensed/Barlow; la app carga solo Inter. **Decisión:** en `/squad` se mantiene Inter (modo Operate: una familia de trabajo alcanza); ver override.

### 2.4 Contraste en light mode (rompe WCAG)

`html[data-appearance="light"]` invierte `--color-white` → casi negro y `--color-zinc-950` → casi blanco (`globals.css:278–305`). Por eso:

| Línea | Clase | Resultado en light |
|---|---|---|
| L711, L770, L920 | `bg-amber-500 text-zinc-950` (rank #1) | casi blanco sobre ámbar (~2,1:1) ❌ |
| L1343 | `bg-rose-600 text-white` ("Confirmar salida") | casi negro sobre rojo (~3,6:1) ❌ |
| L712, L771 | `bg-zinc-600 text-white` (rank #2) | negro sobre gris ❌ |
| L1305 | `bg-white` (thumb del switch) | thumb negro ❌ |
| L820, L846, L949 | `#10b981` hardcodeado | ignora `--status-success` |

### 2.5 Mobile-native

**Ya pasa (no tocar):** viewport (`layout.tsx:31–41`, `viewportFit: 'cover'`, `interactiveWidget: 'resizes-content'`, sin bloqueo de zoom); baseline CSS (`globals.css:1135–1164`: tap-highlight, text-size-adjust, `overscroll-behavior: none`, `100dvh`, `touch-action`/`user-select` solo en controles); hover gateado (Tailwind 4.1.11); `MotionConfig reducedMotion="user"`; toasts con safe-area.

**Falla:**

| # | Problema | Dónde |
|---|---|---|
| M1 | Privacy sheet sin `env(safe-area-inset-bottom)` ni `overscroll-contain` | L1226–1238 |
| M2 | 17/18 controles sin feedback `:active` | L348, 361, 369, 478, 516, 530, 538, 553, 587, 606, 633, 672, 703, 762, 803, 880, 913, 983, 1205, 1253, 1321, 1335, 1343 |
| M3 | Targets < 44px | tabs métrica L633 (34px), tabs detalle L983 (38px), celdas L1205 (36px), switches L1289–1310 (24px), links de texto L672/L880/L800–807 (~16px) |
| M4 | Inputs a 14px y sin hints de teclado | L418–426, L464–472 |
| M5 | Tablist horizontal sin `overscroll-x-contain` / snap | L970, L983 |
| M6 | Shell: `.app-main` sin `@layer` pisa `pb-36` | `globals.css:1268–1270` |
| M7 | Shell: `manifest.ts` `#050505` ≠ superficie; meta `theme-color` runtime sin `media` | `manifest.ts:13–14`, `Layout.tsx:138–145` |
| M8 | Bloque `@media (pointer: coarse)` duplicado | `globals.css:1384–1390` |

### 2.6 Accesibilidad

- `role="switch"` sin nombre accesible (L1289–1310).
- Celdas de 14 días solo con `title` y color (L1200–1212): sin `aria-label`, sin `aria-pressed`, sin marca no cromática.
- 11 íconos decorativos sin `aria-hidden` (X L518/1255, Chevron L589/608, Crown L715/774/924, CheckCircle2/Circle L1067/1069, Lock L1128, Shield L1241, LogOut L1323) + inicial de `MemberAvatar`.
- Ningún control con `focus-visible` (no hereda `.pv2-page`, `globals.css:851`).
- Privacy sheet sin focus trap / restore / scroll lock; tablists (L614, L971) sin `aria-controls`/`tabpanel`/flechas; `liveStatus` (L308–340) sin `role="status"`.

---

## 3. Dirección aprobada

**Broadcast Scorebug + Lista Editorial** — `seed:c1cdabce16014702`, modo `operate`, build code-led.

Se descartaron: *Arena Sin Cajas* (comparativa fila a fila; no escala a 3+ miembros) y *Pizarra de Brecha* (esconde el historial tras un tab).

### 3.1 Primer viewport (390×844)

```
┌──────────────────────────────────────┐
│ Squad ●                     [↗] [⚙]  │  header 1 fila, 2 acciones 44px
│ ┌──────────────────────────────────┐ │
│ │ Hoy · Día 34/75     +140 pts     │ │  ← ÚNICA card (rounded-2xl)
│ │ (F) Facu · Vos       (N) Nico    │ │
│ │ 12d racha            9d racha    │ │
│ │ 620              VS         480  │ │  32px font-black tabular-nums
│ │ 5/6 metas              4/6 metas │ │
│ │ ███████████████░░░░░░░░░░░░      │ │  tug-of-war unificada
│ └──────────────────────────────────┘ │
│ Tu día   Nico                        │  tabs subrayados 44px
│ ─────────────────────────────────────│
│ Pasos   │ Entreno  │ Dieta           │  tira 3 métricas, hairlines
│ 8.420   │ 52 min   │ Cumplida        │
│ ─────────────────────────────────────│
│ Metas de hoy             5 de 6      │
│ ✓ Entreno 45+ min         +150 pts   │  divide-y, sin cards
│ ✓ 3L de agua              +100 pts   │
│ ○ Foto de progreso        +100 pts   │
│ ─────────────────────────────────────│
│ Historial de 14 días · 12d    Ver ›  │  colapsado
└──────────────────────────────────────┘
```

### 3.2 Reglas no negociables

- **Profundidad máxima 2** (página → card). Únicas cards: hero scorebug y bottom sheets.
- Debajo del hero: **cero bordes de caja**. Separación con `divide-y divide-[var(--divider)]` y espacio.
- Piso tipográfico **12px**. Tres tiers: hero `32px/900 tabular`, sección `16px/700`, fila `14px/600` + meta `12px` muted.
- Acento (`--accent-fill`/`--accent-soft`) solo en: usuario/líder, tab activo, barra propia. Éxito = `--status-success`.
- Fallback 3+ miembros: el hero se convierte en **ranking compacto** (filas con posición, avatar, nombre, puntaje tabular, mini-barra), misma card única.

---

## 4. Plan de implementación

### 4.1 Mapa de archivos

Se parte el monolito. Estructura objetivo:

```
apps/frontend/app/squad/
  page.tsx                  # orquestación: datos, estados, composición (≤ ~250 líneas)
  loading.tsx               # skeleton alineado al nuevo layout
apps/frontend/components/squad/
  SquadHeader.tsx           # título + live dot (role=status) + Invitar/Ajustes
  SquadScorebug.tsx         # card hero 1v1 + tug-of-war
  SquadRanking.tsx          # fallback 3+ miembros (misma card)
  MemberDayTabs.tsx         # tablist accesible (Tu día / rival)
  MemberMetricStrip.tsx     # Pasos | Entreno | Dieta (+ Kcal | Peso opcional)
  MemberGoalList.tsx        # metas + side quests en divide-y
  SquadHistory.tsx          # 14 días colapsable, celdas 44px accesibles
  SquadInviteSheet.tsx      # código, copiar, compartir, regenerar
  ScoringHelpSheet.tsx      # "¿Cómo se puntúa?"
  SquadSettingsSheet.tsx    # privacidad + salir del duelo
  SquadEmptyState.tsx       # crear duelo (primario) + unirse (secundario)
  MemberAvatar.tsx          # extraído de page.tsx:70–80
  SquadSkeleton.tsx         # compartido por loading.tsx, inline y RouteBootSkeleton
```

Sin cambios de API, store (`useSquadStore`), realtime (`useSquadRealtime`, SSE/Redis) ni scoring (`lib/utils/squadScoring.ts`).

### 4.2 Fases

**Fase 0 — P0 bloqueantes (antes de tocar layout)**

- [ ] Definir `--accent-soft` en `globals.css` (dark y light), p. ej. `color-mix(in srgb, var(--accent-fill) 16%, transparent)`.
- [ ] Reemplazar `text-white` / `text-zinc-950` / `bg-white` invertibles por tokens fijos (`--on-accent`, `#ffffff`, `#111111`) en L711, 712, 770, 771, 920, 1191, 1193, 1305, 1343; `#10b981` → `var(--status-success)`.
- [ ] Privacy sheet: `pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 overscroll-contain`, `aria-labelledby` en switches, focus trap + restore + scroll lock.
- [ ] Quitar `<AuthGuard>` de `page.tsx:291`.

**Fase 1 — P1 reconstrucción (la dirección)**

- [ ] Extraer componentes según §4.1.
- [ ] `SquadScorebug`: stack vertical por jugador, puntaje 32px, barra tug-of-war única, sin `-m-2`, filas con `flex-wrap`.
- [ ] `SquadHeader` en 1 fila; sacar eyebrow "Competencia 1v1" y pill de estado con borde.
- [ ] Aplanar Detail Inspector y 14 días (sin card externa); metas, quests y filas de privacidad en `divide-y`.
- [ ] Mover invitación y ayuda de puntaje a sheets (reusar `.mobile-sheet-panel`, `globals.css:1317`).
- [ ] Targets ≥ 44px (tabs, celdas `h-11`, switches con fila clickeable, links con `hit-44`); `active:scale-[0.97]` o `active:bg-[var(--surface-raised)]` (100–160ms ease-out); `focus-visible:ring-2 ring-[var(--focus-ring)]`.
- [ ] Inputs: `text-base sm:text-sm`; invitación con `autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="go"`; nombre con `enterKeyHint="done"`.
- [ ] A11y: `aria-label` + `aria-pressed` + marca no cromática en celdas; `aria-hidden` en decorativos; Lucide en lugar de `✓`; tablist con `aria-controls`/`tabpanel`/flechas.

**Fase 2 — P2 pulido**

- [ ] Piso 12px (eliminar `text-[9px]`…`[11px]`); stat pills → `MemberMetricStrip`; quitar "Detalle de tu día".
- [ ] `SquadEmptyState`: "Crear duelo" primario, "Unirme con código" debajo de un divisor "o".
- [ ] `overscroll-x-contain snap-x snap-proximity` en tablists; `motion-reduce:animate-none` en ping/pulse; sin `hover:scale-105`.
- [ ] Unificar skeletons en `SquadSkeleton` (y rama `/squad` en `RouteBootSkeleton.tsx`).
- [ ] Shell: `.app-main` a `@layer components` o modificador `--workout-minimized` (M6); `manifest.ts` + `theme-color` runtime (M7); borrar duplicado (M8).

**Fase 3 — Cierre Impeccable**

- [ ] `impeccable detect --json` sobre los archivos tocados; arreglar lo mecánico.
- [ ] `impeccable first-viewport /squad --capture .impeccable/review` (desktop + mobile + 375px).
- [ ] Finish review contra el surface brief y `assigned.html`; aplicar veredicto.
- [ ] Documentar el mundo resultante (`DESIGN.md` + `.impeccable/design.json`) con el documenter.

---

## 5. Criterios de aceptación

| # | Criterio | Cómo se verifica |
|---|---|---|
| A1 | Profundidad de cajas ≤ 2 en todo `/squad` | Inspección de DOM: ningún `border`+`bg` dentro de otro bajo el hero |
| A2 | Nombre completo + puntaje legibles en 375px | Captura 375px, nombres de 10+ caracteres sin truncar en 1v1 |
| A3 | Puntaje hero ≥ 32px y es el elemento más grande | Captura |
| A4 | Ningún texto < 12px | `grep -E "text-\[(9\|10\|10\.5\|11)px\]"` = 0 en squad |
| A5 | Todos los targets ≥ 44×44 | Medición en captura/DevTools |
| A6 | Contraste ≥ 4,5:1 en dark **y** light | Captura de ambos temas + chequeo de pares |
| A7 | `--accent-soft` definido; avatar fallback y `VS` visibles | Captura |
| A8 | Sheets con safe-area, `overscroll-contain`, focus trap | Revisión de código + teclado |
| A9 | Realtime SSE sigue actualizando el marcador | `tests/squad-realtime.test.ts`, `tests/squad.test.ts`, `tests/squad-competition.spec.ts` en verde |
| A10 | 3+ miembros renderiza ranking sin romper | Fixture con 4 miembros |
| A11 | Estados cubiertos: sin squad, esperando rival, cargando, error, 1v1, 3+ | Captura por estado |

---

## 6. Requiere hardware real

No reproducible en emulación; validar en iPhone (Safari + PWA standalone) y Android Chrome al cerrar Fase 2:

1. Precedencia de `theme-color` al alternar tema in-app contra el del sistema.
2. Zoom al enfocar `#squad-name-input` / `#squad-invite-input` (incluye iPad con trackpad).
3. Notch / Dynamic Island / home indicator en header, bottom nav, toasts y sheets (portrait + landscape).
4. Resize con teclado abierto (`interactive-widget=resizes-content`).
5. Sensación de `:active`, rubber-band y `overscroll-behavior`.
6. Conflicto del tablist horizontal con el back-swipe de iOS.

---

## 7. Fuera de alcance

- Cambios de reglas de puntaje, API, modelo de datos o realtime.
- Migrar la tipografía global a Barlow (decisión de sistema, no de esta pantalla).
- Rediseño de otras rutas.
