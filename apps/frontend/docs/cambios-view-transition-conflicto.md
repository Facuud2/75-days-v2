# Cambios: conflicto de View Transition al cambiar de tema

## Tarea solicitada
Eliminar el error/warning de consola:

```
Skipped ViewTransition due to another transition starting
lib/themeTransition.ts (50:34) @ startCircularReveal
```

disparado al togglear el tema desde `components/Layout.tsx` (y también desde
`AppearanceSection.tsx` / `AuthThemeToggle.tsx`).

## Causa raíz
`startCircularReveal()` llamaba a `document.startViewTransition()` directamente
sin comprobar si otra View Transition seguía en curso. Si el usuario hace doble
click rápido (o vuelve a togglear durante los ~520ms de la animación circular),
el navegador descarta la nueva transición con ese warning y **no ejecuta el
callback** que aplica el cambio de tema, por lo que el toggle se siente muerto.

## Solución
Serializar las transiciones de tema: solo puede haber una View Transition en
vuelo a la vez.

## Archivo modificado

### `lib/themeTransition.ts`
- Se agregaron tipos locales `ViewTransitionLike` y `ViewTransitionDocument`
  (en lugar del cast `(document as any)`).
- Se agregó estado de módulo:
  - `activeReveal`: la View Transition actualmente en curso (o `null`).
  - `pendingReveal`: la última solicitud encolada mientras hay una activa.
- Se extrajo la lógica en `runReveal(x, y, maxRadius, domMutation)`, que arranca
  una sola transición y, en su `finished`, limpia `no-transition`,
  `data-theme-transition`, libera `activeReveal` y drena la solicitud encolada.
- `startCircularReveal` ahora:
  - Si hay una transición activa, guarda la solicitud en `pendingReveal` (latest
    wins) y retorna sin llamar a `startViewTransition` (evita el solapamiento).
  - Si no hay ninguna, arranca de inmediato.
  - Mantiene el fallback para navegadores sin la API (`theme-transition-fallback`)
    y un `try/catch` defensivo que aplica el `domMutation` directo si el motor
    rechaza la transición, asegurando que el tema siempre se actualice.
- Se conserva la animación circular (`--vt-x`, `--vt-y`, `--vt-r`) y la clase
  `no-transition` para capturar un snapshot limpio.

## Resultado
- Ya no se llama a `startViewTransition` mientras otra está en curso → el warning
  desaparece.
- El cambio de tema nunca se pierde: si llega durante una animación, se aplica
  apenas la anterior termina.
- Sin cambios de API para los consumidores (`startCircularReveal(e, domMutation)`
  se mantiene igual).

## Relación con los demás archivos
- `components/Layout.tsx`, `components/settings/sections/AppearanceSection.tsx`
  y `components/auth/AuthThemeToggle.tsx` son los consumidores; no requirieron
  cambios porque la firma pública se conservó.
- El CSS de las pseudo-clases `::view-transition-*` y `theme-circle-reveal` en
  `app/globals.css` se sigue usando tal cual.
