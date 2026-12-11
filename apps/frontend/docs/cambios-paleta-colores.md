# Cambios en la paleta de colores (Ajustes → Apariencia)

## Tarea general solicitada
En la pantalla de Ajustes → Apariencia:
- Eliminar la fila "Personalizar colores" y el tile "Custom" (ambos confundían y duplicaban la acción).
- Fusionar la sección "Temas exclusivos" dentro de la grilla "Paleta de colores" como opciones desbloqueables.
- Mostrar en cada tema bloqueado el indicador de tier (Pro / Elite) además del precio en puntos.

Decisión del usuario: eliminar por completo la paleta Custom (incluido el editor de 3 colores).

## Ciclo archivo por archivo

### 1. `store/useThemeStore.ts`
- `ColorPalette` ya no incluye `'custom'`; se elimina `customPalette` / `setCustomPalette` del estado y de `PaletteConfig.isCustom`.
- `getPaletteConfig` deja de devolver `null` para custom.
- Se exporta `BASE_PALETTE_IDS` (orden de render de las paletas base, con `pink-neon` primero).
- Migración de persistencia sube a `version: 3` y convierte `colorPalette === 'custom'` a `'pink-neon'` para usuarios existentes.

### 2. `components/settings/sections/AppearanceSection.tsx` (reescrito)
- Eliminada la fila "Personalizar colores", el tile "Custom" y el `SettingsSheet` del editor de colores.
- Eliminada la sección separada "Temas exclusivos": ahora hay **una sola grilla** ("Paleta de colores") que concatena paletas base (`BASE_PALETTE_IDS`) + temas exclusivos (`EXCLUSIVE_PALETTES`).
- Cada tile calcula su estado de bloqueo: base ≠ `pink-neon` requiere `customPalettes` (Pro); exclusivos requieren estar en `unlockedIds` del servidor.
- Indicador de tier: se muestra una píldora `PRO` (sky) o `ELITE` (amber) derivada de `requiredTier`/`includedInTier` del catálogo, y el precio en pts cuando está bloqueado y es comprable.
- El click en un exclusivo bloqueado mantiene el comportamiento previo: si es de tier sin precio → `openUpgrade`; si es comprable → toast + `/profile?customize=globalTheme`.
- Al elegir exclusivo se equipa en backend (`equipCosmetics`), al volver a base se envía `globalTheme: null`.

### 3. `components/Layout.tsx`
- Quitado el manejo de `customPalette` (ya no existe) y la función `pickOnAccent` / `relativeLuminance`, que solo servían a la paleta custom.
- El efecto que aplica `data-palette` / `data-global-theme` se simplifica: solo limpia variables rose residuales.

### 4. `components/ShareProgressModal.tsx`
- `accentHex` se resuelve únicamente con `getPaletteConfig`; eliminado el caso `custom` y la lectura de `customPalette`. Se conserva `appearance` para el tema de la tarjeta.

### 5. `tests/helpers/mobile-ai.ts`
- `PaletteSeed` ya no incluye `'custom'`; el seed de `theme-storage` sube a `version: 3` y deja de escribir `customPalette`.

### 6. `tests/mobile-ai-themes.spec.ts`
- Matriz de paletas reducida a `pink-neon`, `fitness`, `bamboo-green`.

### 7. `tests/membership-plans.spec.ts`
- El chequeo "Personalizar colores" en Pro se reemplaza: verifica que "Paleta de colores" esté visible y que elegir `Bamboo Green` en Pro aplique `data-palette="bamboo-green"` sin abrir el MembershipSheet.

### 8. `tests/cosmetics.spec.ts`
- El test de AppearanceSection ahora verifica que "Temas exclusivos" y "Personalizar colores" ya **no** existan, que "Paleta de colores" esté visible, y mantiene la activación de Atardecer de Pista, el reset a Pink Neon (`globalTheme: null`) y el redirect de Ciber-Pulso.

## Relación e interacción entre archivos
- `useThemeStore` es la fuente de verdad de paletas y del tipo `ColorPalette`; al quitar `'custom'`, todos los consumidores (`Layout`, `ShareProgressModal`, `AppearanceSection`) debían dejar de leer `customPalette`, lo que evitó referencias rotas y tipos inválidos.
- `AppearanceSection` consume el catálogo (`COSMETICS_CATALOG`) para derivar tier/precio y el store para aplicar la paleta; es el único punto donde se fusionan base y exclusivos visualmente.
- `Layout` sigue aplicando los atributos `data-palette` / `data-global-theme` en todas las rutas, por lo que la selección hecha en Ajustes se propaga globalmente sin cambios adicionales.
- Los tests E2E/unitarios reflejan el nuevo contrato de UI (sin sección separada ni botón Custom) y validan que el desbloqueo por tier sigue funcionando.

## Verificación
- `tsc --noEmit`: sin errores.
- `eslint` en los 4 archivos modificados: sin warnings.
- `vitest run`: 63 archivos / 464 tests en verde (incluye `tests/cosmetics.test.ts` con la sincronía `EXCLUSIVE_PALETTES` ↔ catálogo).
