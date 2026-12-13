# Cambios — Tema global “Vice Sunset” en todas las vistas

## Tarea general solicitada

El tema de perfil **Vice Sunset** seleccionado en la primera captura solo se aplicaba a la vista de Perfil. Se pidió que el tema elegido afecte a **toda la app**, no únicamente a la paleta de colores sino también al diseño general (atmósfera, superficies, texturas y acentos) en Dashboard, Fitness, Nutrición, Calendario, etc.

## Ciclo archivo por archivo

### 1. `store/useThemeStore.ts`

- Se agregaron al estado persistido `profileTheme` (`ProfileThemeId`) y `profileThemeConfig` (`ProfileThemeConfig | null`), con el setter `setProfileTheme(theme, config)`.
- `resetTheme()` ahora también vuelve el tema de perfil a `none` y limpia su configuración, para que una sesión nueva no herede la escena anterior.
- La persistencia sube a `version: 4`; la migración conserva los estados viejos y completa los campos nuevos con `none` / `null`.
- Motivo: el tema de perfil vivía solo en el estado local de `/profile`; para aplicarlo globalmente hacía falta una fuente de verdad accesible desde `Layout` y desde cualquier vista.

### 2. `components/AppThemeSync.tsx` (nuevo)

- Componente cliente que lee `profileTheme` / `profileThemeConfig` del store, resuelve la escena con `resolveProfileThemeState` y la promueve a nivel global.
- Aplica `data-app-theme="<id>"` en `<html>`, agrega la clase `ptheme-*` al `<body>` y publica las variables `--pt-*` de intensidad (profundidad, atmósfera, glow, tono).
- Renderiza el `renderBackdrop` del tema en un contenedor `fixed` detrás del contenido (`.app-theme-backdrop`), por lo que Dashboard, Fitness, Nutrición y el resto de rutas reciben la atmósfera completa, no solo el acento.
- Espera a `mounted` antes de renderizar el backdrop para evitar desajustes de hidratación con el estado persistido.
- Limpia clases, atributo y variables al desmontar o cambiar de tema, de modo que `/login`, `/register` y `/u/:handle` no hereden la escena.
- Motivo: centralizar la aplicación del tema en un único controlador evita repetir la sincronización en cada página y mantiene el preview local del perfil separado del tema equipado.

### 3. `components/Layout.tsx`

- Se importa y renderiza `<AppThemeSync />` dentro del shell de la app, antes del contenedor `.app-shell`, para que el fondo del tema quede detrás de todas las rutas.
- Se importan las hojas `styles/profile-themes-pack-a.css` y `styles/profile-themes-pack-b.css` en el layout raíz: antes solo las cargaba la vista de perfil y las demás rutas no tenían disponibles las clases `.ptheme-*`.
- El efecto que hidrata cosméticos desde `userService.getCosmetics()` ahora también sincroniza `profileTheme` y `profileThemeConfig` con `useThemeStore`. Si el dispositivo no tiene la copia persistida (o cambió en otro dispositivo), el tema se restaura antes de pintar cualquier superficie.
- La comparación usa `JSON.stringify` para evitar re-renderizados cuando la configuración no cambió.
- Motivo: `Layout` es el único punto que ya se ejecuta autenticado en todas las rutas y ya hidrataba el tema global; reutilizarlo garantiza que el tema de perfil equipado se aplique también en una sesión nueva.

### 4. `app/profile/page.tsx`

- Se importa `useThemeStore`.
- `applyCosmeticsResponse` ahora escribe `profileTheme` y `profileThemeConfig` en el store global con `setProfileTheme`, además de actualizar `cosmeticsState` y `useHealthStore`.
- Motivo: todos los flujos de equipar (tarjeta de vista previa, compra + equipar, equipar desde `CustomizeProfileSheet`, guardar ajustes y fijar insignias) pasan por esta función; sincronizar aquí asegura que el cambio se refleje al instante en Dashboard/Fitness/Nutrición sin repetir la lógica en cada handler.

### 5. `app/globals.css`

- Se agregó la sección **“Profile scenes promoted to the whole app”**, activa cuando `<body>` lleva una clase `.ptheme-*`.
- **Puente de tokens:** mapea los semánticos de la escena (`--surface-card`, `--border-subtle`, `--accent-fill`, `--text-*`) a los roles globales (`--app-bg`, `--app-surface`, `--app-text`, `--progress-*`, `--status-*`, `--chart-*`, etc.). Así todos los componentes que ya usan roles semánticos cambian sin tocar JSX.
- **Escala `rose-*`:** se remapea `--color-rose-50…950` con `color-mix` a partir del acento de la escena. Los cientos de utilidades `text-rose-*`, `bg-rose-*` y `border-rose-*` existentes siguen el tema automáticamente.
- **Fondo base por escena:** `--pt-app-bg` define el color de página de Vice Sunset (`#1e1142`), Synthwave, Obsidian, Neo-Tokyo, Candlelit y Chromatic, con variantes claras para `data-appearance="light"`.
- **Backdrop global:** `.app-theme-backdrop` queda fijo detrás del shell; `.app-shell` pasa a fondo transparente y `z-index: 1` para que las palmeras, grids y nieblas del `renderBackdrop` se vean en todas las rutas.
- **Atmósfera del shell:** gradientes propios por escena sobre `.app-shell` (trama synthwave, bloom carmesí, HUD rosa/cian, resplandor de vela, atardecer violeta/durazno, split RGB).
- **Tratamiento de contenedores:** se aplica a `[data-theme-surface]`, `[data-theme-slot]`, `.surface-card`, `.pv2-card`, `.pv2-inset`, `.dashboard-card` y a las combinaciones inline `bg-[var(--surface-card)]` / `bg-[var(--surface-inset)]`, con textura específica para Vice Sunset (halftone), Synthwave (mesh), Neo-Tokyo (corchetes HUD), Obsidian (lustre metálico), Candlelit (bloom cálido) y Chromatic (split RGB).
- **Chrome:** header, bottom nav y títulos heredan el tema; se respeta `prefers-reduced-motion`.
- Se respeta la exclusión `[data-theme-plain]` para que hojas y modales puedan mantener superficies neutras.
- Motivo: la paleta sola no alcanzaba; el pedido era que el tema elegido cambie también la atmósfera, los materiales y el acabado de las superficies en todas las vistas.

### 6. `components/dev/DevDatasetPicker.tsx`

- Se agregó el import faltante `import { useState } from 'react'`.
- Motivo: el componente ya usaba `useState` para `showProgression`, pero el archivo no lo importaba. En desarrollo eso lanzaba `ReferenceError: useState is not defined`, el error boundary reemplazaba `/profile` por “Algo salió mal” y bloqueaba la verificación visual del tema. Es una corrección ancilar necesaria para validar el cambio principal.

### 7. `app/profile/page.tsx` — segunda iteración (duplicado de fondo y bloque Elite)

- **Backdrop duplicado:** `ProfileThemeShell` se sigue usando, pero ahora recibe `themeId`/`themeConfig` únicamente desde `themePreview`. Cuando no hay preview, devuelve los children sin envoltorio. El tema equipado ya lo pinta `AppThemeSync` en toda la app, así que el perfil deja de renderizar una segunda capa de palmeras y de aplicar el padding `p-3 sm:p-5` que lo separaba del resto.
- **Bloque Elite que parecía cargar infinito:** se reemplazó el `FeatureGate` con cuatro tarjetas skeleton por un panel compacto bloqueado. El botón **“Disponible en Elite”** queda arriba, dentro de la tarjeta, visible sin scroll; ya no hay skeletons que simulen una carga eterna.
- Cuando el plan es Elite se sigue renderizando `ProfileVisualBoard` con `locked={false}` y navegación real.
- Se eliminó el import de `FeatureGate` (ya no se usa en esta página) y se agregó `Lock` de `lucide-react`.
- Motivo: la escena global ya cubre el fondo y los materiales; mantener el shell local duplicaba la atmósfera y rompía la continuidad visual. Además, el CTA centrado sobre un tablero alto quedaba fuera de pantalla y el estado bloqueado se confundía con carga.

### 8. `store/useThemePreviewStore.ts`

- Se agregó `previewProfileTheme` y `setProfileThemePreview` al store efímero de previews.
- Motivo: mientras se previsualiza otra escena desde el perfil, la escena equipada seguía pintando su clase `.ptheme-*` en `<body>` y sus selectores directos de tarjetas podían ganarle al preview local. El store permite que `AppThemeSync` suspenda temporalmente el tema global y el preview se vea fiel.

### 9. `components/AppThemeSync.tsx` — suspensión durante preview

- Se suscribe a `previewProfileTheme` del store efímero.
- Mientras hay un preview activo, elimina `data-app-theme`, la clase `.ptheme-*` y el backdrop global; el `ProfileThemeShell` local queda como única fuente visual.
- Al cerrar el preview o equipar el tema, el efecto vuelve a aplicar la escena equipada.
- Motivo: evitar que la escena equipada y la escena previsualizada compitan con selectores directos y produzcan una preview incorrecta.

### 10. `app/profile/page.tsx` — registro del preview

- Se importa `useThemePreviewStore`.
- Un efecto publica `themePreview?.themeId` en `previewProfileTheme` y otro limpia el valor al desmontar la página.
- Motivo: conectar el estado local del preview con el controlador global sin agregar acoplamiento al store persistido.

## Cierre global

### Resumen de archivos modificados

| Archivo | Rol dentro del cambio |
| --- | --- |
| `store/useThemeStore.ts` | Fuente de verdad persistida del tema de perfil equipado y su configuración. |
| `components/AppThemeSync.tsx` | Controlador que promueve la escena a `<html>`/`<body>` y renderiza su backdrop global; la suspende durante un preview. |
| `store/useThemePreviewStore.ts` | Señal efímera de preview de escena para que el tema equipado no compita con el local. |
| `components/Layout.tsx` | Carga las hojas de escenas, hidrata el tema desde el servidor y monta `AppThemeSync` en todas las rutas. |
| `app/profile/page.tsx` | Sincroniza el store global al equipar y evita duplicar el backdrop/padding del perfil; reemplaza el tablero bloqueado por un panel Elite compacto. |
| `app/globals.css` | Puente de tokens, remapeo de `rose-*`, fondos, atmósferas, superficies y chrome para las seis escenas. |
| `components/dev/DevDatasetPicker.tsx` | Corrección ancilar del import faltante de `useState` para desbloquear la vista de perfil. |
| `docs/cambios-tema-global-sunset.md` | Registro incremental de la tarea y su cierre. |

### Interacción entre archivos

1. `Layout` consulta `getCosmetics()` al autenticarse y escribe el tema equipado en `useThemeStore`.
2. `app/profile/page.tsx` hace lo mismo en cada respuesta de equipamiento, por lo que el cambio se ve al instante sin esperar una recarga.
3. `AppThemeSync` observa el store, resuelve la escena con `resolveProfileThemeState` y publica la clase `.ptheme-*`, `data-app-theme` y las variables `--pt-*`.
4. `app/globals.css` detecta esa clase en `<body>` y traduce los tokens de la escena a los roles semánticos que ya consume el resto de la app.
5. El perfil no vuelve a envolver el contenido con la escena equipada: usa el shell local solo para previews, de modo que no haya doble fondo ni un panel interno separado del resto.
6. Durante un preview, el estado efímero hace que `AppThemeSync` suspenda la escena equipada; el shell local es la única capa visual.
7. El resultado: Dashboard, Fitness, Nutrición, Calendario, Perfil y el chrome (header/nav) comparten la misma paleta, atmósfera, texturas y profundidad; las vistas que optan por `data-theme-plain` conservan superficies neutras.

### Motivo técnico y funcional

- **Antes:** el tema de perfil era un detalle local de `/profile`; el resto de la app solo conocía `globalTheme`/`data-palette`, por lo que elegir “Vice Sunset” no cambiaba nada fuera del perfil.
- **Ahora:** el tema equipado es la identidad visual de toda la app. Se reutilizó el lenguaje de diseño que ya existía en los packs (variables, texturas, `renderBackdrop`) en lugar de duplicar estilos, y se mantuvo compatibilidad con las paletas exclusivas y con la preferencia claro/oscuro.
- **Robustez:** la hidratación desde servidor cubre dispositivos nuevos; `resetTheme()` limpia la escena al cerrar sesión; la migración v4 evita estados corruptos; `prefers-reduced-motion` desactiva transiciones añadidas; y el build/typecheck no introduce errores nuevos (los únicos errores de `tsc` en el árbol de trabajo estaban en `DevDatasetPicker`, ya corregidos).

### Verificación de la segunda iteración

- `tsc --noEmit` y ESLint sobre `app/profile/page.tsx`: sin errores.
- Prueba E2E temporal con “Vice Sunset” equipado en viewport 375x812:
  - `data-app-theme="vice-sunset"` presente.
  - `.ptheme-stage` en `/profile`: 0 instancias (sin backdrop local duplicado).
  - `.app-theme-backdrop`: 1 instancia global.
  - Botón “Disponible en Elite” visible dentro del viewport.
- `tests/membership-plans.spec.ts -g "switches Básico"`: pasa el cambio Básico → Pro → Elite → Básico y la visibilidad del CTA.
