# Page Override: /squad

> **LOGIC:** Estas reglas **pisan** a [`../MASTER.md`](../MASTER.md) para `apps/frontend/app/squad/*` y `apps/frontend/components/squad/*`. Lo que no aparece acá se hereda del Master.
>
> Plan completo y auditoría: [`docs/design/squad-mobile-redesign.md`](../../../docs/design/squad-mobile-redesign.md) · Contrato: [`.impeccable/surfaces/apps-frontend-app-squad-page-tsx.md`](../../../.impeccable/surfaces/apps-frontend-app-squad-page-tsx.md)

**Generated:** 2026-12-08 · **Mode:** Operate · **Form:** Broadcast Scorebug + Lista Editorial (`seed:c1cdabce16014702`)

---

## Overrides respecto a MASTER

| Tema | MASTER | /squad | Motivo |
|---|---|---|---|
| Tipografía | Barlow Condensed + Barlow | **Inter** (familia ya cargada) | Modo Operate: una familia de trabajo; migrar fuentes es decisión global |
| Cards | `padding: 24px`, hover `translateY(-2px)`, `cursor: pointer` | **Una sola card** (hero), `rounded-2xl` (`--radius-card`), `p-4`, sin hover que mueva | Profundidad máx. 2; hover que desplaza está prohibido (MASTER:217) |
| Secciones | "Large sections (48px+ gaps)" | `space-y-4`/`space-y-6` + hairlines | Densidad de app, no de landing |
| Page pattern | Feature-Rich Showcase | **Scorebug + listas** | No es una landing |
| Paleta | tabla naranja/verde | Tokens semánticos de la app (`--accent-*`, `--surface-*`, `--status-*`) | Identidad Rose/Neon configurable por el usuario |
| Motion | Stagger `back.out(1.4)` | 150–250ms ease-out; sin stagger de carga | MASTER mismo: no usar `back.out` en UI informativa |

---

## Jerarquía de superficies

```
página (--app-bg)
 ├─ header                        sin caja
 ├─ SquadScorebug                 ← ÚNICA card: --surface-card, 1px --border-subtle, rounded-2xl
 └─ todo lo demás                 sin caja: divide-y divide-[var(--divider)]
bottom sheets                     card propia (rounded-t-3xl = --radius-sheet), filas en divide-y
```

**Prohibido en /squad**

- Un elemento con `border` + `bg-*` dentro de otro con `border` + `bg-*`.
- `rounded-3xl` fuera de sheets.
- Márgenes negativos para compensar padding (`-m-2`, `-mx-2`).
- Texto < 12px (`text-[9px]`…`text-[11px]`).
- Pills/chips para datos que caben en una fila de lista.
- Colores invertibles en light mode sobre fondos fijos (`text-white`, `text-zinc-950`, `bg-white` sobre ámbar/rosa/gris). Usar `--on-accent`, `#ffffff`, `#111111`.
- Hex sueltos para estado (`#10b981`) → `var(--status-success)`.
- `hover:scale-*` en celdas o filas.

---

## Tokens

| Token | Uso | Nota |
|---|---|---|
| `--accent-fill` | barra propia, tab activo, borde de avatar propio | existente |
| `--accent-soft` | fondo de avatar fallback, badge `VS`, íconos | **crear** en dark y light: `color-mix(in srgb, var(--accent-fill) 16%, transparent)` |
| `--accent-text` | puntaje del líder | existente |
| `--on-accent` | texto sobre `--accent-fill` | existente |
| `--surface-card` | card hero, sheets | existente |
| `--surface-raised` | `:active` de filas/tabs | existente |
| `--divider` | hairlines de listas, tira de métricas, tabs | existente |
| `--status-success` / `--status-danger` / `--status-warning` | metas, celdas 14 días | existente |
| `--focus-ring` | `focus-visible:ring-2` en todo control | existente |
| `--radius-card` (16px) / `--radius-sheet` (24px) / `--radius-control` (12px) | radios | existente |

---

## Tipografía

| Tier | Uso | Spec |
|---|---|---|
| Hero | puntaje del scorebug | `text-[32px] font-black tabular-nums leading-none tracking-tight` |
| Título | `h1` "Squad" | `text-[22px] font-extrabold` |
| Sección | "Metas de hoy", "Historial" | `text-base font-bold` |
| Fila | etiqueta de meta, tab | `text-sm font-semibold` |
| Meta | racha, puntos por meta, labels de métricas | `text-xs text-[var(--text-muted)]` (piso) |

Cifras siempre `tabular-nums`. Inputs `text-base sm:text-sm`.

---

## Componentes

| Componente | Spec clave |
|---|---|
| `SquadHeader` | 1 fila, `min-h-11`; live dot 8px con `role="status"` y `motion-reduce:animate-none`; 2 icon buttons `size-10` + `hit-44` |
| `SquadScorebug` | `grid-cols-[1fr_auto_1fr]`; jugador en stack vertical; avatar 36px; nombre 1 línea `truncate` solo como último recurso; barra `h-2 rounded-full` en dos tramos |
| `SquadRanking` (3+) | misma card; filas `min-h-12` con posición, avatar, nombre, puntaje tabular, mini-barra |
| `MemberDayTabs` | subrayado 2px `--accent-fill`; `min-h-11`; `role="tablist"` + `aria-controls` + flechas; `overscroll-x-contain snap-x` |
| `MemberMetricStrip` | `grid-cols-3`, `border-y` + `divide-x` con `--divider`, `whitespace-nowrap` |
| `MemberGoalList` | `divide-y`; filas `py-3 min-h-11`; ícono Lucide `aria-hidden`; estado textual además de color |
| `SquadHistory` | colapsado por defecto; celdas `h-11` (`gap-1 sm:gap-1.5`), `aria-label` con fecha+estado+miembro, `aria-pressed`, marca no cromática |
| Sheets | `.mobile-sheet-panel`; `pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`; `overscroll-contain`; focus trap, restore y scroll lock; filas con `divide-y` |
| Switches | fila entera clickeable o `hit-44`; `aria-labelledby` a la etiqueta; thumb `#ffffff` fijo |

**Interacción (todo control):** `touch-action: manipulation` (ya global), `active:scale-[0.97]` o `active:bg-[var(--surface-raised)]`, `transition-[transform,background-color] duration-150 ease-out`, `focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]`.

---

## Pre-Delivery Checklist (/squad)

- [ ] Profundidad de cajas ≤ 2
- [ ] Ningún texto < 12px
- [ ] Puntaje hero 32px es lo más grande de la pantalla
- [ ] Targets ≥ 44×44, con `:active` y `focus-visible`
- [ ] Contraste ≥ 4,5:1 en dark **y** light (probar ambos)
- [ ] `--accent-soft` definido
- [ ] Sheets con safe-area, `overscroll-contain` y focus trap
- [ ] Íconos decorativos `aria-hidden`; estados no dependen solo del color
- [ ] `prefers-reduced-motion` respetado
- [ ] 375px, 390px, 768px, 1024px sin scroll horizontal
- [ ] Estados: sin squad · esperando rival · cargando · error · 1v1 · 3+
