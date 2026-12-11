# Cambios de anclaje de skeletons

## Problema
Los skeletons de la app se veían "sueltos" (flotando sin contenedor) sobre el fondo degradado, sin coincidir con el layout real de cards.

## Solución
Envolver los bloques skeleton en contenedores tipo card (`bg-[var(--surface-card)] border border-[var(--border-subtle)]`) para anclarlos visualmente a la estructura de cards reales.

## Archivos modificados

### 1. `components/auth/RouteBootSkeleton.tsx`
- **AuthBootSkeleton**: Cambiado `bg-white/[0.03]` por `bg-[var(--surface-card)]` en el contenedor principal (línea 36). Ahora usa el fondo de surface y borde consistente con el resto de skeletons.
- **DefaultAppBootSkeleton**: Los bloques `h-8 w-48` y `h-32 w-full` ahora están dentro de `rounded-[28px]/[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6` y `rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5` respectivamente, en lugar de flotar sueltos.
- **OnboardingBootSkeleton**: Los tres bloques `pv2-skeleton` dentro de un `rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 space-y-3`, en lugar de divs sueltos con `space-y-2` y `space-y-3`.

### 2. `components/nutrition/NutritionSkeleton.tsx`
- Header superior (h-8 w-36 rounded-lg + h-10 w-40 rounded-free) mantiene layout free-floating para coincidir con la página real de nutrición, donde el título "Nutrición" + date switcher son elementos libres sin card wrapper (línea 463-535 de page.tsx).
- Las 3 cards reales (arco + donas + plan de comidas) ya tenían sus wrappers `rounded-[28px/22px/24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5|sm:p-6|p-4`.

### 3. `components/fitness/FitnessSkeleton.tsx`
- Header superior (h-8 w-28 rounded-lg + h-9 w-28 rounded-free) mantiene layout free-floating para coincidir con la página real de fitness, donde "Fitness" + header son elementos libres.
- Las 3 cards reales (bento hero, strips 2-col, plan card) ya tenían sus wrappers `rounded-[24px/22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4|sm:p-5`.

### 4. `components/profile/ProfileSkeleton.tsx`
- **Aside (ProfileHeader loading)**: Quité el wrapper `pv2-card` extra alrededor del `ProfileHeader` en modo loading, ya que `ProfileHeader` ya devuelve `<section className="pv2-card overflow-hidden">` por sí mismo (línea 86 de ProfileHeader.tsx). Mantener el aside sin card adicional para evitar doble-envoltorio.
- **Contenido principal**: Envuelto en `pv2-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 lg:p-5 lg:space-y-5`, coincidiendo con la estructura de cards reales del perfil.
- **Footer**: Ya usaba `pv2-card overflow-hidden`, sin cambios necesarios.

### 5. `components/squad/SquadSkeleton.tsx`
- **Header**: `rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3`. Los ítems de header (3x w-10 rounded-xl) usan `bg-[var(--surface-raised)]` para coincidir con la disposición libre del header real de la página squad.
- **Hero card (h-44)**: Mantiene `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]` (ya estaba correcto).
- **Métricas (h-11 w-3/4, h-16 w-full)**: Cambiadas a `bg-[var(--surface-card)]` para anclarse a la superficie card.
- **Strips métricas (h-5 w-36, 4x h-11 w-full)**: Cambiadas a `bg-[var(--surface-card)]` para anclarse a la superficie card.

### 6. `app/dashboard/loading.tsx`
- **Columna derecha**: Dos secciones envueltas en `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6` y `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5`, para anclar los skeletons sueltos de resumen rápido y tareas.

### 7. `app/calendar/loading.tsx`
- Las 3 columnas de calendario envueltas individualmente en `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 mb-4` (o mb-4 en la primera), para anclar los skeletons `calendar-skeleton` que antes flotaban sobre el background.

### 8. `app/settings/loading.tsx`
- **Sección general**: Envuelta en `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 lg:p-8 mb-6`.
- **Secciones de configuración**: Envuelta en `rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 lg:p-8 space-y-4`.

## Resumen visual
Antes: skeletons como divs grises sueltos sobre degradado.
Después: skeletons anclados a cards con `background: var(--surface-card)` + `border: 1px solid var(--border-subtle)`, manteniendo la animación `.pv2-skeleton-pulse` existente.