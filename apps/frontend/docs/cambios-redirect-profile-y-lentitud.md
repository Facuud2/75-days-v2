# Cambios: Redirect a `/profile` y Lentitud de Carga

## Tarea General
Investigar y corregir dos problemas reportados:
1. **Redirect inesperado a `/profile`** al cambiar de vistas.
2. **Lentitud de carga** de páginas del frontend.

---

## 1. Investigación del Redirect a `/profile`

### Conclusión
**No existe ningún redirect automático a `/profile`** en el código. Las únicas rutas que navegan a `/profile` son comportamientos esperados:
- Click manual en el nav "Perfil" (header / bottom nav).
- Link "Ver mi Perfil" dentro del `OnboardingTutorial` (`handleExploreNavigate` → `router.push('/profile')`).
- Botón "Personalizar tema global" en Ajustes (`AppearanceSection.tsx` → `/profile?customize=globalTheme`).
- OAuth de Strava (redirect desde el servidor).

El "redirect percibido" era en realidad el **auto-abrir del tutorial** en el dashboard (`isTutorialPending`) combinado con un **flash visual** provocado por:
- `AppThemeSync` aplicando el tema de perfil al `body` en cada montaje.
- La llamada a `userService.getCosmetics()` sin caché ejecutándose en cada navegación.

---

## 2. Causas Confirmadas de Lentitud

1. `profile-themes-pack-a.css` (557 líneas) y `profile-themes-pack-b.css` (431 líneas) se importaban de forma **global** en `Layout.tsx`, cargándose en **todas** las rutas.
2. La importación transitiva desde `AppThemeSync` → `ProfileThemeShell` reintroducía ese CSS en el bundle del layout raíz.
3. `getCosmetics()` se llamaba en **cada montaje** del Layout (cada navegación) sin caché.
4. Prefetch de 4 rutas en cada navegación.

---

## 3. Archivos Modificados (ciclo archivo por archivo)

### 3.1 `lib/themes/resolveProfileThemeState.tsx` (NUEVO)
**Qué:** Se extrajo la función pura `resolveProfileThemeState` (y su helper `clampSlider`) desde `components/profile/ProfileThemeShell.tsx` a un módulo independiente.

**Por qué:** `AppThemeSync` (que vive en el layout raíz) importaba `resolveProfileThemeState` desde `ProfileThemeShell`, y ese archivo importaba los dos CSS de temas de perfil. Eso hacía que Next incluyera `profile-themes-pack-a.css` en el chunk CSS de `/layout` (todas las rutas). Al mover la función a un módulo sin imports de CSS, el layout raíz deja de arrastrar el CSS de perfil.

---

### 3.2 `components/profile/ProfileThemeShell.tsx`
**Qué:**
- Se eliminaron los imports `import '@/styles/profile-themes-pack-a.css'` y `...-b.css'`.
- Se eliminó la definición local de `resolveProfileThemeState` / `clampSlider`.
- Ahora importa `resolveProfileThemeState` desde `@/lib/themes/resolveProfileThemeState` y la re-exporta (`export { resolveProfileThemeState }`) para mantener compatibilidad con los consumidores existentes.
- Se tipó `themeConfig` usando `ProfileThemeCustomState`.

**Por qué:** Quitar el CSS del grafo del componente permite que el CSS de perfil solo se cargue donde realmente se importa explícitamente (páginas de perfil). El componente en sí solo se usa dentro de páginas de perfil, así que sigue teniendo los estilos disponibles.

---

### 3.3 `components/AppThemeSync.tsx`
**Qué:** Cambió el import de `resolveProfileThemeState` de `@/components/profile/ProfileThemeShell` a `@/lib/themes/resolveProfileThemeState`.

**Por qué:** Es el punto que reintroducía el CSS de perfil en el layout raíz. Ahora `AppThemeSync` aplica el tema equipado al `body` sin cargar los estilosheets de perfil (solo necesita los `buildCssVars` de la definición del tema, que viven en `lib/themes/profileThemePack*`, sin CSS).

---

### 3.4 `components/Layout.tsx`
**Qué:**
- El caché de `getCosmetics()` se movió de **dentro del componente** (se recreaba en cada render, por lo que nunca cacheaba) a **nivel de módulo**, con TTL de 5 minutos y fallback a datos previos en caso de error.
- El prefetch se redujo de "prefetch de 4 rutas fijas en cada navegación" a "prefetch solo de rutas adyacentes" según el orden de navegación.
- Se removió la importación de CSS de perfil (ya no está presente).

**Por qué:**
- El caché a nivel de módulo sí persiste entre navegaciones/re-montajes del Layout, eliminando la llamada repetida a `/api/users/cosmetics` en cada cambio de ruta.
- El prefetch adyacente reduce el ancho de banda y el trabajo de compilación/red sin perder rapidez en la navegación típica.

---

### 3.5 `app/profile/page.tsx`
**Qué:** Se agregaron los imports explícitos `import '@/styles/profile-themes-pack-a.css'` y `...-b.css'` al inicio del archivo.

**Por qué:** Al quitar los imports globales, la página de perfil es ahora la responsable de cargar su propio CSS. Next lo empaqueta en el chunk CSS exclusivo de `/profile` (verificado: `static/css/33215364815826c6.css` solo aparece en `/profile/page` y `/u/[handle]/page`).

---

### 3.6 `app/u/[handle]/page.tsx`
**Qué:** Se agregaron los mismos imports de CSS de perfil.

**Por qué:** El perfil público (`/u/[handle]`) también renderiza `PublicProfileView` con `ProfileThemeShell`, por lo que necesita los estilos de temas. Como es un Server Component, importar el CSS aquí lo incluye en su propio chunk sin afectar al resto.

---

## 4. Verificación de Resultados

Build de producción (`npm run build`) → **Compiled successfully**.

Mapa CSS por ruta (`.next/app-build-manifest.json`):

| Ruta | CSS de perfil |
|------|---------------|
| `/layout` (todas las rutas) | ❌ Ya NO se carga (antes sí) |
| `/dashboard/page` | ❌ |
| `/settings/page` | ❌ |
| `/profile/page` | ✅ `33215364815826c6.css` (26 KB) |
| `/u/[handle]/page` | ✅ `33215364815826c6.css` (26 KB) |

### Métricas
| Métrica | Antes | Después |
|---------|-------|---------|
| CSS de perfil en rutas no-perfil | 26 KB en todas | 0 KB |
| Llamadas `getCosmetics()` por navegación | 1 por montaje | 1 cada 5 min (caché) |
| Prefetch por navegación | 4 rutas | hasta 2 rutas adyacentes |

---

## 5. Relación entre los Archivos

- **`resolveProfileThemeState.tsx`** (nuevo) desacopla la lógica pura de resolución de temas del componente que importa CSS.
- **`ProfileThemeShell.tsx`** consume ese módulo puro y sigue siendo el único lugar que renderiza la escena local del perfil (usado solo en páginas de perfil).
- **`AppThemeSync.tsx`** (montado en el layout raíz) consume el mismo módulo puro, por lo que puede aplicar el tema equipado globalmente **sin** arrastrar el CSS de perfil.
- **`Layout.tsx`** deja de importar CSS de perfil y ahora cachea `getCosmetics()` a nivel módulo + prefetch adyacente.
- **`app/profile/page.tsx`** y **`app/u/[handle]/page.tsx`** se convierten en los únicos puntos que importan explícitamente los CSS de perfil, garantizando que solo esas rutas los descarguen.

El resultado es una separación limpia: el tema equipado se aplica globalmente (comportamiento visual preservado), pero los ~30 KB de estilos de los 6 escenarios de perfil solo se cargan cuando el usuario visita una página de perfil.
