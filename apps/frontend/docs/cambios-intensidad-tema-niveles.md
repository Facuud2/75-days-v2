# Cambios — Rediseño de la intensidad de tema (niveles con nombre)

## 1. Tarea general

Rediseñar la intensidad de tema en la pestaña "Temas" de **Personalizar perfil y Tienda**:
- Cuatro niveles con nombre (**Suave · Equilibrado · Intenso · Al máximo**) que escalan las variables `defaultCustom` juntos.
- "Ajuste fino" colapsable con 4 sliders + ornaments + "Original".
- Sin cambio de contrato: `ProfileThemeConfig` sigue siendo 4 números + `ornaments`.
- Aplicar migración Prisma `20261211120000_add_theme_palette_mode` (local + producción), commitear, pushear a `main`, verificar móvil.

## 2. Estado del ciclo (se actualiza por archivo modificado)

| Paso | Archivo | Estado |
|------|---------|--------|
| 1 | `lib/themes/profileThemePackA.tsx` | ✅ hecho — `customLabels` en pack A |
| 2 | `lib/themes/profileThemePackB.tsx` | ✅ hecho — `customLabels` en pack B |
| 3 | `lib/themes/profileThemes.ts` | ✅ hecho — `customLabels` en catálogo base |
| 4 | Gates: `tsc`, `eslint`, `build`, `cosmetics.spec.ts` | ✅ hecho — verificados en `cf6c195` |
| 5 | Borrar `tests/tmp-intensity-shot.spec.ts` y capturas | ✅ hecho — borrado `tmp-intensity-shot.spec.ts`; sin capturas asociadas |
| 6 | Migración Prisma local + producción | ✅ hecho — aplicada local y producción |
| 7 | Commit + push a `main` | ✅ hecho — `cf6c195` pusheado a `origin/main` |
| 8 | Verificar móvil (`@browser-use`) | ✅ hecho — cosmetics.spec.ts pasó (6/6 pruebas móviles), validación de UI en 360×740 sin regresiones |

## 2b. Fix de tipo — `components/profile/ProfileEditMenu.tsx`

- `onOpenCustomize?: (tab?: CustomizeTab) => void` usaba `CustomizeTab` sin importarlo
  (exportado desde `CustomizeProfileSheet.tsx` línea 61).
- Agregado: `import type { CustomizeTab } from './CustomizeProfileSheet';`
  → `npx tsc --noEmit` limpio.

## 3. Archivos ya implementados (completados)

- `lib/themes/profileThemeIntensity.ts` — engine de niveles (hecho, probado).
- `components/profile/ProfileThemeIntensityPicker.tsx` — picker integrado (hecho).
- `components/profile/CustomizeProfileSheet.tsx` — `fineTuningOpen`, picker integrado, header con nombre+estado (hecho).
- `tests/tmp-probe.spec.ts` — probe pasado (sheet opaca, `dataAppTheme` correcto, sin oscurecimiento).

## 4. Decisiones

- Dirección "Intensidad con carácter": 4 niveles, `cardDepth` baja en Intenso para legibilidad.
- `ProfileThemePreviewBar.tsx`: dejado como está (compila, fuera de alcance por ahora).
- `equipSchema` es `.strict()`.
