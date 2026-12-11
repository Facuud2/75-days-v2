# Cambios: Política de Paleta vs Tema Global

## Tarea General

Corregir el bug por el cual, con **Pink Neon** seleccionada en Ajustes, entrar a `/profile`
pintaba toda la app con la paleta del **tema de perfil equipado** (ej. verde) y las demás
paletas dejaban de poder cambiarse.

Junto al fix se implementa un **modelo coherente de interacción tema ↔ paleta** con dos modos
persistidos en la base de datos:

| Modo | Color de la app | Efectos visuales del tema (texturas, atmósfera, backdrop, ornamentos) | Uso |
|------|-----------------|------------------------------------------------------------------------|-----|
| `palette` (default) | Paleta elegida en Ajustes | Solo dentro de `/profile` (y `/u/[handle]`) | La paleta manda en toda la app |
| `theme` | Paleta del tema equipado | En toda la app | Tema estricto: las paletas base aparecen con candado |

Decisiones confirmadas con el usuario:

1. Al **seleccionar un nuevo tema de perfil** se abre un sheet preguntando si quiere adoptar
   la paleta del tema (mostrando sus 3 colores) o mantener la paleta actual.
2. En modo `palette`, **todo el color lo manda la paleta** (el tema no aporta colores).
3. En modo `theme` (estricto), las paletas base se ven **con candado** y aparece una tarjeta
   nueva con el nombre y la paleta de 3 colores del tema equipado.
4. La columna en la DB existe y se sincroniza entre dispositivos.

---

## 1. Diagnóstico del Bug

Tres escritores peleaban por la paleta, sin política de precedencia:

1. **`Layout.tsx`** (reconcile effect) pedía `getCosmetics()` y **pisaba** `colorPalette`:
   si había `equippedTheme` → `setColorPalette(equippedTheme)`; si no → **demotaba** cualquier
   paleta exclusiva a `pink-neon`. En cada montaje del layout.
2. **`AppThemeSync.tsx`** aplicaba el **tema de perfil** equipado al `<body>` en **todas** las
   rutas: añadía la clase `ptheme-*` al body y por eso las reglas
   `body[class*='ptheme-'] { --surface-*, --accent-* ... }` repintaban toda la app con los
   colores del tema (el "todo se puso verde").
3. **`AppearanceSection.tsx`** re-ejecutaba `getCosmetics()` en cada cambio de paleta
   (dependencia `[colorPalette]`), volviendo a disparar la reconciliación del Layout.

---

## 2. Archivos Modificados (ciclo archivo por archivo)

### 2.1 `store/useThemeStore.ts` ✅
**Qué:**
- Nuevo tipo `PaletteMode = 'palette' | 'theme'`.
- Nuevo campo `paletteMode` (persistido) + `setPaletteMode()`.
- Helpers puros `getEffectivePalette()` y `isStrictThemeMode()`.
- `resetTheme()` vuelve `paletteMode` a `'palette'`.
- Migración de persist `version: 5` → añade `paletteMode: 'palette'`.

**Por qué:** Una sola fuente de verdad local para "qué paleta debe pintarse" y "qué modo
está activo". `getEffectivePalette()` resuelve el caso estricto (si `paletteMode === 'theme'`
y el `globalTheme` equipado es un exclusivo, esa es la paleta; si no, `colorPalette`).

### 2.2 `lib/utils/cosmeticsCatalog.ts` ✅
**Qué:** Se añadió `PaletteMode`, el campo `paletteMode` a `EquippedCosmeticsState` (default
`'palette'`), a `DEFAULT_EQUIPPED_COSMETICS` y a `resolveEffectiveCosmetics()` (normaliza el
valor guardado: cualquier cosa que no sea `'theme'` cae a `'palette'`).

**Por qué:** Es el contrato compartido cliente/servidor de "cosméticos equipados". La política
se persiste como un cosmético más, por lo que viaja en `equipped` y se sincroniza entre
dispositivos.

### 2.3 `lib/api/users.ts` ✅
**Qué:** `EquipCosmeticsPayload` acepta `paletteMode?: PaletteMode`.
**Por qué:** Permitir que el cliente escriba la política en el backend.

### 2.4 `prisma/core.schema.prisma` ✅
**Qué:** Nueva columna `paletteMode String @default("palette")` en `User`.
**Por qué:** Persistencia entre dispositivos.

### 2.5 `prisma/migrations-core/20261211120000_add_theme_palette_mode/migration.sql` (NUEVO) ✅
**Qué:** `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "paletteMode" TEXT NOT NULL DEFAULT 'palette'`.
**Por qué:** Idempotente (mismo patrón que la migración de timezone), para producción.

### 2.6 `lib/server/controllers/core/cosmeticsController.ts` ✅
**Qué:**
- `equipSchema` acepta `paletteMode` (`z.enum(['palette','theme'])`). Era necesario porque
  el schema es `.strict()` y rechaza campos desconocidos.
- `loadUserCosmeticContext` incluye `paletteMode` en `equipped` (normalizado a `'palette'`
  por defecto).
- `equipCosmetics` escribe `updateData.paletteMode`.
**Por qué:** Backend como fuente de verdad para la sincronización entre dispositivos.

### 2.7 `components/Layout.tsx` ✅
**Qué:**
- Eliminado el bloque que **pisaba** `colorPalette` con el `globalTheme` o la demotaba.
- Ahora hidrata `profileTheme`, `profileThemeConfig` y `paletteMode` desde el servidor.
- `data-palette` usa `getEffectivePalette()` (respeta el modo estricto).
- `AppThemeSync` recibe `sceneScope` (ver 2.8).
**Por qué:** Un único consumidor decide la paleta; el server solo aporta hechos.

### 2.8 `components/AppThemeSync.tsx` ✅
**Qué:**
- Nueva prop `sceneScope: 'global' | 'profile'` (default `'global'`).
- En `'profile'` (modo `palette`): no añade la clase `ptheme-*` al `<body>` ni las CSS vars
  al body; solo expone `data-app-theme` en `<html>` para habilitar el backdrop global sin
  pintar las superficies.
- En `'global'` (modo `theme`): comportamiento anterior (el tema pinta toda la app).
**Por qué:** Resolver la tensión entre "la escena debe verse en toda la app" y "la escena no
debe pisar la paleta elegida".

### 2.9 `components/settings/sections/AppearanceSection.tsx` ✅
**Qué:**
- El `useEffect` de `getCosmetics()` corre **una sola vez** (deps `[]`); ya no vuelve a
  dispararse en cada cambio de paleta.
- Nuevo `SegmentedControl` de política: `Mi paleta` (`palette`) / `Tema estricto` (`theme`).
  Al cambiar, se persiste con `equipCosmetics({ paletteMode })` y se actualiza el store.
- En modo estricto: todas las paletas base/exclusivas se muestran con candado (`isTileLocked`
  devuelve `true`), y aparece una tarjeta nueva con nombre + 3 colores de la paleta del tema
  equipado; tocarla devuelve a modo `palette`.
- Al elegir cualquier paleta: `setColorPalette(id)` + `paletteMode='palette'` +
  `equipCosmetics({ globalTheme, paletteMode: 'palette' })`.
**Por qué:** Cumplir las decisiones 2 y 3 y eliminar el bucle de reconciliación.

### 2.10 `components/profile/CustomizeProfileSheet.tsx` ✅
**Qué:**
- `handleEquip` de un `profileTheme` ya **no** aplica payload inmediatamente: abre un
  `BottomSheet` de decisión (adoptar paleta del tema o mantener la actual).
- `equipItem(item, 'adopt' | 'keep')` centraliza el equip: siempre escribe
  `paletteMode: 'palette'` (la paleta manda), y al adoptar añade `globalTheme` con el
  exclusivo mapeado por `PROFILE_THEME_PALETTE`, actualizando `colorPalette` en el store.
- El nuevo prompt muestra los 3 swatches (`getProfileThemePalettePreview`) y dos opciones.
- La compra de un `profileTheme` abre el mismo prompt tras auto-equipar.
- Se eliminan los `setAttribute('data-palette', …)` manuales (centralizados en el store/Layout).
- `handleResetTheme` también fija `paletteMode='palette'`.
- El fallback de `equipped` incluye `paletteMode: 'palette'`.
**Por qué:** Decisiones 1 y 4: preguntar al equipar y mantener consistencia entre dispositivos.

### 2.11 `lib/themes/profileThemePalette.ts` (NUEVO) ✅
**Qué:** Mapa `PROFILE_THEME_PALETTE` que asocia cada tema de perfil con un `ExclusiveThemeId`
representativo (usado cuando el usuario adopta la paleta del tema) y helpers
`getProfileThemePalettePreview()` / `getProfileThemePaletteConfig()` para derivar los 3 colores.
**Por qué:** El tema de perfil no tiene un `globalTheme` asociado; el usuario adoptó la paleta
visual y necesita una paleta exclusiva concreta para que `data-palette` y el backend queden
consistentes.

### 2.12 `app/profile/page.tsx` ✅
**Qué:** `applyCosmeticsResponse()` ahora hidrata `paletteMode` y, si la respuesta trae
`globalTheme` (el usuario adoptó la paleta), espeja esa paleta en el store (`setColorPalette`).
**Por qué:** Mantener el store en sincronía con la respuesta del servidor para que `data-palette`
cambie sin esperar al siguiente reconcile del Layout.

### 2.13 `components/ShareProgressModal.tsx` ✅
**Qué:** `accentHex` usa `getEffectivePalette(colorPalette, paletteMode)`.
**Por qué:** Las tarjetas compartidas deben seguir la misma paleta que pinta la app, incluido el
modo estricto.

### 2.14 `app/globals.css`
**Qué:** Las reglas `body[class*='ptheme-'] { … }` (puente de tokens de la escena) siguen
vigentes solo cuando `AppThemeSync` añade la clase al body. En modo `palette` no se emiten las
variables de color de la escena, por lo que la app conserva la paleta elegida. No se cambia la
especificidad. (Actualizado en 6.4: se añade la regla `3b` que elimina `backdrop-filter` de las
superficies de escena.)

### 2.15 `components/StackedToaster.tsx` ✅
**Qué:** El contenedor de notificaciones se renderiza con `createPortal(..., document.body)`
y, para no romper SSR/hidratación, devuelve una cáscara vacía hasta que el componente está
montado (`useIsClient` vía `useSyncExternalStore`).
**Por qué:** El wrapper `fixed inset-x-0` quedaba dentro de páginas con `animate-in`
(`transform`), que lo convertía en **bloque contenedor** de los hijos `fixed`: la barra de
toasts crecía hasta ~560px de alto y tapaba los tiles de la paleta, por lo que los clics en
"Ajustes" no llegaban al botón. El portal garantiza que el viewport sea el bloque contenedor.

### 2.16 Tests
- `tests/cosmetics-controller.test.ts`: `equipped` incluye `paletteMode`; nuevo caso que
  persiste `paletteMode: 'theme'`, lo devuelve en la respuesta y rechaza valores inválidos
  con 400.
- `tests/cosmetics.test.ts`: expectativa actualizada con `paletteMode: 'palette'` y nuevo
  test de normalización (solo `'theme'` habilita el modo estricto).
- `tests/cosmetics.spec.ts`:
  - El mock `equipped` incluye `profileTheme`, `profileThemeConfig` y `paletteMode`, y el
    handler de `equip` guarda `paletteMode` en el estado mockeado.
  - El test de `AppearanceSection` en modo `palette` activa un tema exclusivo y vuelve a
    Pink Neon verificando `data-palette`.
  - Nuevo test "modo estricto bloquea las paletas base y persiste la política": activa el
    modo, verifica `paletteMode: 'theme'` en la llamada, la tarjeta "Paleta del tema
    equipado", que el tile bloqueado no cambia `data-palette` y que volver a "Mi paleta"
    desbloquea.
  - Los tiles bloqueados usan `aria-disabled` (no `disabled`) por accesibilidad, así que se
    dispara `dispatchEvent('click')` en vez de `click()`.
  - `openAppearanceSection()` espera a que el grid de paletas monte (el Settings móvil
    monta secciones progresivamente).
- `tests/achievements.spec.ts`: los dos payloads de `cosmetics.equipped` incluyen los
  campos nuevos.

### 2.17 `tests/cosmetics.spec.ts` (ajustes finales)
**Qué:** Se usa `dispatchEvent('click')` en los tiles bloqueados (`Pink Neon` y
`Ciber-Pulso`) y se corrige el tipo del seed (`palette: 'track-sunset' as never`).
**Por qué:** Los tiles bloqueados exponen `aria-disabled="true"` (siguen enfocables para
lectores de pantalla), así que Playwright los trata como "no enabled" y `click()` espera
indefinidamente; `dispatchEvent` verifica justamente que el click no cambia la paleta.

### 2.18 `docs/cambios-politica-paleta-vs-tema.md`
Documentación de la tarea (este archivo).

---

## 6. Corrección del bug de translucidez (escena visible a través del perfil)

### 6.1 `styles/profile-themes-pack-a.css` ✅
**Qué:** Se reemplazan las superficies semitransparentes por colores opacos equivalentes:
- `.ptheme-synthwave-grid`: `--surface-card` pasa de `rgba(24, 9, 38, 0.72)` a `#170925` y
  `--surface-inset` de `rgba(15, 7, 28, 0.78)` a `#0f071c`. En la tarjeta, el último stop del
  gradiente (`rgba(72, 18, 56, 0.88…)`) pasa a `color-mix(...)` sobre `#240b2e` (opaco), el stop
  medio a `#240b2e` y se elimina `backdrop-filter: blur(16px)`. El sheet usa `#140820` y
  gradiente opaco (`#180926` → `#481238`) sin `backdrop-filter`. El chip usa `#0f071c`.
- `.ptheme-neotokyo-kitsune`: `--surface-card` → `#120d12`, `--surface-inset` → `#0e0b12`, sin
  `backdrop-filter` en la tarjeta; sheet `#120d12` con gradiente opaco (`#180f18` → `#0f172a`);
  chip `#0e0b12`.
- Overrides de **modo claro** (synthwave, obsidian, neotokyo): tokens, sheets y chips pasan de
  `rgba(..., 0.84–0.96)` a sus hex equivalentes (`#fffaff`, `#f5eeff`, `#fcfbf9`, `#f2f0ec`,
  `#f8fafd`, `#eef3fa`, `#ecfdf5`, `#fff1f2`, `#f0f9ff`, …) y los gradientes de tarjeta/sheet
  dejan de tener alfa.
**Por qué:** El fondo de escena (`.app-theme-backdrop`) se pinta **detrás** del app shell, así que
cualquier alfa en las superficies convierte cada tarjeta en un vidrio sobre la grilla/horizonte.
La atmósfera se conserva en los gradientes internos (esmeralda/ciruela, corchetes HUD, luster
metálico); el color ya no depende de ver la página a través de la tarjeta. `.ptheme-obsidian-tribal`
ya era opaco (0.92) y no se tocó.

**Revisión 6.1b (tras el diagnóstico real):** verificar en navegador demostró que las tarjetas ya
eran opacas y que la sensación de vidrio venía de la **composición** de capas, no del alfa. Por eso:
- La tarjeta de `.ptheme-synthwave-grid` deja de apilar dos radiales (esmeralda + ciruela) y un
  gradiente de tres stops; queda `background-color: var(--surface-card)` + **un** radial esmeralda
  al `0.14 × cardDepth` en la esquina superior izquierda.
- El sheet pierde el gradiente lineal `#180926 → #481238` y conserva solo el radial esmeralda al
  `0.14 × cardDepth`.
**Por qué:** Con el fondo ya opaco, los radiales y el gradiente lineal seguían dibujando dos masas
de color desplazadas que, sumadas a la rejilla `::after`, se leían como un panel de vidrio sobre la
escena. Una sola fuente de luz sutil mantiene la identidad synthwave sin competir con el contenido.

### 6.2 `styles/profile-themes-pack-b.css` ✅
**Qué:** Mismo criterio en el pack B:
- `.ptheme-vice-sunset`: `--surface-card` `rgba(44, 19, 62, 0.78)` → `#2c133e`, `--surface-inset`
  → `#1c0c2c`, tarjeta/sheet `rgba(54, 24, 72, 0.68)` → `#361848` sin `backdrop-filter`, stat
  strip `#1e0c2e`.
- `.ptheme-chromatic-glitch`: `--surface-card` → `#16161a`, `--surface-inset` → `#0e0e12`,
  tarjeta/sheet `#16161a` sin `backdrop-filter`, stat strip `#0e0e12`.
- Overrides de **modo claro** (vice sunset y chromatic glitch): tokens y gradientes pasan a hex
  opacos (`#fffbfe`, `#faf0fc`, `#fcf4ff`, `#cffafe`, `#ffffff`, `#f4f4f6`, `#dcfce7`) y se
  elimina `backdrop-filter` en las tarjetas.
**Por qué:** Vice Sunset era el otro gran ofensor de translucidez (palmeras y horizonte visibles a
través del header y del tablero). Candlelit Occult ya era opaco (`#080709` / `#faf6f0`) y se dejó
intacto; su stat strip claro (`rgba(242, 234, 224, 0.92)`) es una franja interna sobre una tarjeta
opaca, así que no muestra la escena.

**Revisión 6.2b:** mismo criterio que en 6.1b para las tarjetas de este pack:
- `.ptheme-vice-sunset`: se elimina el `radial-gradient` de puntos halftone y el stop violeta
  intermedio; queda un único `linear-gradient(165deg, rosa tenue → transparent 52 % → naranja
  tenue)` sobre el fondo opaco `#361848` (y `#fffbfe` en claro, con alfas `0.55`/`0.45`).
- `.ptheme-chromatic-glitch`: se elimina el `radial-gradient` de puntos y el split verde→rosa;
  queda solo el `radial-gradient` elíptico de brillo superior (`0.08 × cardDepth`, y `0.55` fijo en
  claro) sobre `#16161a` / `#ffffff`.
**Por qué:** ambos patrones de puntos son visualmente indistinguibles de un panel de vidrio sobre la
escena (mismo síntoma que la rejilla de synthwave), y el gradiente bicolor creaba dos masas de color
que competían con el contenido. Los bordes RGB de chromatic glitch se conservan: son la identidad
del tema y no afectan la opacidad del interior.

**Revisión 6.2c (valor del surface en Vice Sunset):** aunque ya era opaco, el `#2c133e` (y la
tarjeta `#361848`) quedaba **más claro** que el cielo de la escena y se leía como un panel elevado
"flotando" sobre el horizonte. Se baja a `--surface-card: #1f0e2e`, `--surface-inset: #170a24`,
tarjeta `#241134` y stat strip `#170a24`.
**Por qué:** con la superficie por debajo del brillo del fondo, la tarjeta se percibe como parte de
la composición en lugar de una lámina encima. Sigue siendo un aubergine con matiz violeta, así que
la identidad Miami se mantiene.

**Revisión 6.4c (brillo `::after` de Vice Sunset):** el brillo lineal que quedó en la regla `5a` de
`globals.css` se bajó a `rgba(253,244,255,0.06) → transparent` al 38 %, con `opacity`
`0.16 + 0.12 × cardDepth` (antes `0.3 + 0.2`) y máscara diagonal hasta el 62 %.
**Por qué:** con `0.1` a `opacity 0.45`, el `::after` cubría **toda** la tarjeta del tablero (que
matchea `[data-theme-surface]` pero no el header) y la volvía una lámina más clara que el resto de
la UI, exactamente el "panel que flota sobre la escena". El brillo ahora solo insinúa la esquina.

**Revisión 6.2d (lavado rosa de las tarjetas anidadas):** el `linear-gradient` de la tarjeta se
bajó de `rgba(244,114,182, 0.08 + depth*0.1)` (≈15 % con depth 0.75) a
`0.02 + depth*0.04` (≈5 %), el stop naranja de `0.04 + tone*0.08` a `0.015 + tone*0.035`, y el
punto transparente de 52 % a 55 %.
**Por qué:** las tarjetas internas del tablero heredan el mismo gradiente, y al apilarse sobre la
tarjeta contenedora el 15 % se sumaba: el resultado era un bloque claramente más claro que el
header y la página. Al 5 % el tinte se percibe como color de marca sin alterar el nivel de brillo.

### 6.3 `components/AppThemeSync.tsx` ✅
**Qué:** En `sceneScope === 'profile'` ya no se hace un `return` temprano antes de añadir la
clase: se añade `body.classList.add(resolved.theme.className)` y el cleanup la quita junto con
`data-app-theme`. Las variables de color de la escena (`buildCssVars`) siguen aplicándose **solo**
en `global`. Se actualiza el comentario del componente.
**Por qué:** Sin la clase, las reglas `body[class*='ptheme-'] { … }` de `globals.css` (incluida
`--surface-page`/`--app-surface` que derivan de `--surface-card`) no aplicaban y la estética
`ptheme-*` de tarjetas/chips quedaba sin vigencia. Además, la clase es la que activa el set de
materiales opacos: mantenerla mientras el fondo se sigue renderizando es lo que permite tener
atmósfera de escena sin superficies translúcidas. La paleta elegida por el usuario se mantiene
porque en modo `palette` no se emiten variables de color.

### 6.4 `app/globals.css` ✅
**Qué:** Nuevo bloque `3b` junto a la regla `.app-shell` transparente:
`body[class*='ptheme-'] .app-shell :is(.pv2-card, .pv2-inset, .pv2-sheet, .ptheme-board-card,
.ptheme-sheet) { backdrop-filter: none; -webkit-backdrop-filter: none; }`. Se actualiza la
sección 2.14 (antes decía que no hacían falta cambios de estilos).
**Por qué:** Red de seguridad a nivel app: aunque una escena nueva (o un override) olvide pintar
un fondo opaco, ninguna tarjeta puede volver a aplicar blur sobre el backdrop y volverse vidrio.
El color sigue viniendo de los fondos opacos de cada escena; la regla solo elimina el efecto
translúcido, no cambia la paleta.

**Revisión 6.4b (capas decorativas `::after`):** el diagnóstico en navegador mostró que la rejilla
visible **dentro** de tarjetas opacas era la regla `5b` de este mismo archivo
(`body.ptheme-synthwave-grid … ::after` con `background-size: 18px 18px`), y que en Vice Sunset el
patrón de puntos halftone de `5a` producía el mismo efecto. Cambios:
- **5b (synthwave):** `content: none`. La grilla sigue viviendo en el backdrop de la escena; ya no
  se pinta encima de cada superficie.
- **5a (vice sunset):** se elimina el `radial-gradient` de puntos halftone; queda solo un brillo
  lineal violeta muy tenue en la esquina superior izquierda (`rgba(253,244,255,0.1) → transparent`
  al 46 %), con máscara diagonal y `opacity` atada a `--pt-card-depth`.
**Por qué:** una rejilla semitransparente encima de una tarjeta opaca es indistinguible de un panel
de vidrio: el usuario ve "la escena a través de la tarjeta" aunque el alfa del fondo sea 1. Al
retirarla, las superficies se leen como sólidas y la atmósfera queda confinada al fondo.

---

## 3. Relación entre los Archivos

```
Backend                          Contrato compartido            Cliente
─────────                        ──────────────────            ───────
prisma (paletteMode) ──► cosmeticsController ──► cosmeticsCatalog ◄── useThemeStore
                                                     │                    │
                                                     ▼                    ▼
                                              userService  ◄──── Layout (getEffectivePalette)
                                                     │                    │
                                          CustomizeProfileSheet    AppThemeSync (sceneScope)
                                                     │                    │
                                          ThemePalettePrompt       body.ptheme-* / data-app-theme
```

- **`useThemeStore`** es la única fuente local de `paletteMode` y `colorPalette`; nadie más
  escribe la paleta salvo el usuario (o la hidratación inicial).
- **`Layout`** hidrata del servidor (`profileTheme`, `profileThemeConfig`, `paletteMode`) y
  calcula `data-palette` con `getEffectivePalette()`.
- **`AppThemeSync`** aplica la escena del perfil:
  - `sceneScope='global'` (modo `theme`) → clase `ptheme-*` en body + vars en body + backdrop.
  - `sceneScope='profile'` (modo `palette`) → solo `data-app-theme` en `<html>`; la clase
    `ptheme-*` y las vars quedan a cargo del `ProfileThemeShell` **dentro** de `/profile`.
- **`AppearanceSection`** y **`CustomizeProfileSheet`** escriben el modo y la paleta juntos,
  siempre vía `equipCosmetics` + store.
- **Backend** normaliza y devuelve `paletteMode` en `equipped`, garantizando consistencia
  entre dispositivos.

---

## 4. Verificación

| Comando | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ✅ sin errores |
| `npx eslint` (archivos tocados) | ✅ sin errores |
| `npm run build` | ✅ `Compiled successfully` |
| `npx vitest run tests/cosmetics.test.ts tests/cosmetics-controller.test.ts` | ✅ 16/16 |
| `npx vitest run` (suite completa) | ✅ 461/465 (las 4 fallas son de `phase2-4-vercel-routes-integration.test.ts`, que exige Postgres real: `expected 500 to be 201`) |
| `npx playwright test tests/cosmetics.spec.ts` | ✅ 17/17 |
| `npx playwright test tests/achievements.spec.ts tests/membership-plans.spec.ts` | ✅ 7/7 |
| `npx playwright test tests/meal-ai-bitepal.spec.ts` | ✅ 3/3 |

---

## 5. Resumen Global de la Tarea

### Archivos modificados y por qué

| Archivo | Rol en el modelo |
| --- | --- |
| `store/useThemeStore.ts` | Fuente local de verdad: `paletteMode`, `getEffectivePalette()`, `isStrictThemeMode()`, migración v5. |
| `lib/utils/cosmeticsCatalog.ts` | Contrato de datos compartido: `paletteMode` dentro de `EquippedCosmeticsState` y normalización en `resolveEffectiveCosmetics`. |
| `lib/api/users.ts` | Tipo del payload que viaja al backend (`EquipCosmeticsPayload`). |
| `prisma/core.schema.prisma` + migración | Persistencia real del modo para consistencia entre dispositivos. |
| `lib/server/controllers/core/cosmeticsController.ts` | Validación (`equipSchema` estricto), lectura y escritura de `paletteMode`. |
| `components/Layout.tsx` | Hidratación y cálculo de `data-palette`; ya no degrada ni pisa la elección del usuario. |
| `components/AppThemeSync.tsx` | Decide si la escena pinta toda la app (`global`) o solo `/profile` (`profile`). |
| `components/settings/sections/AppearanceSection.tsx` | UI de la política + tiles bloqueados en modo estricto. |
| `components/profile/CustomizeProfileSheet.tsx` | Pregunta al equipar una escena qué paleta usar. |
| `lib/themes/profileThemePalette.ts` | Mapea cada escena a la paleta exclusiva que la representa. |
| `app/profile/page.tsx` | Sincroniza store ↔ respuesta del servidor al equipar. |
| `components/ShareProgressModal.tsx` | Las tarjetas compartidas usan la paleta efectiva. |
| `components/StackedToaster.tsx` | Deja de bloquear clics sobre la página (portal). |

### Interacción entre archivos

1. El usuario elige la política en **`AppearanceSection`** (o implícitamente al elegir paleta).
2. Esa elección se guarda en **`useThemeStore`** y viaja por **`userService.equipCosmetics`**
   al **`cosmeticsController`**, que la valida con **`equipSchema`** y la persiste en Prisma.
3. En cualquier carga, **`Layout`** hidrata el estado desde la respuesta del servidor y calcula
   `data-palette` con **`getEffectivePalette()`**: en modo `palette` manda `colorPalette`; en
   modo `theme` manda la paleta del tema equipado.
4. **`AppThemeSync`** usa el mismo estado para decidir si la escena de perfil pinta toda la app
   (`sceneScope='global'`) o solo dentro de `/profile` (`sceneScope='profile'`), de modo que
   elegir una paleta nunca se ve "secuestrado" por la escena.
5. Al equipar una escena desde **`CustomizeProfileSheet`**, el usuario decide entre adoptar sus
   colores (se resuelve con **`profileThemePalette.ts`**, se equipa también el `globalTheme`
   equivalente) o mantener su paleta (la escena aporta solo textura/atmósfera).
6. **`app/profile/page.tsx`** cierra el círculo: tras cada equip, espeja `paletteMode` y
   `globalTheme` en el store sin esperar al siguiente reconcile.

### Motivo técnico y funcional

- **Bug original:** `Layout` sobrescribía `colorPalette` con la paleta del tema de perfil
  equipado, así que entrar a `/profile` teñía toda la app y las demás paletas dejaban de
  "pegar". Separar *política* (quién manda) de *selección* (qué paleta) elimina la
  sobreescritura y hace la elección explícita y reversible.
- **Modelo aprobado:** dos modos claros — "Mi paleta" (el color siempre lo decide la paleta;
  la escena aporta texturas) y "Tema estricto" (la paleta del tema bloquea las base). El
  usuario puede cambiar de modo en cualquier momento y la decisión se pregunta al equipar una
  escena nueva.
- **Consistencia:** el modo vive en una columna real (`paletteMode`) y se devuelve en
  `equipped`, así que la experiencia es idéntica en cualquier dispositivo.
- **Accesibilidad/UX:** los tiles bloqueados siguen siendo enfocables (`aria-disabled` +
  mensaje), y las notificaciones ya no interceptan clics sobre la página.

---

## 7. Cierre del bug de translucidez

### Archivos modificados y por qué

| Archivo | Cambio | Motivo |
| --- | --- | --- |
| `styles/profile-themes-pack-a.css` | Tokens/`backdrop-filter` opacos, gradiente de tarjeta y sheet reducidos a un solo radial esmeralda; overrides claros a hex opacos. | Eliminar el alfa que convertía las tarjetas en vidrio sobre el backdrop. |
| `styles/profile-themes-pack-b.css` | Tokens opacos, patrón halftone fuera, gradiente bicolor atenuado, surface de Vice Sunset a `#1f0e2e`; overrides claros equivalentes. | Mismo motivo + evitar que el panel quedara más claro que el cielo. |
| `app/globals.css` | Regla `3b` (sin `backdrop-filter` en superficies de escena); `5a` sin puntos y con brillo al 6 %; `5b` con `content: none`. | La rejilla/patrón encima de tarjetas opacas era la causa visible del "todo es translúcido". |
| `components/AppThemeSync.tsx` | En `sceneScope='profile'` sí se añade la clase `ptheme-*` (sin vars de color). | Activar los materiales opacos de la escena sin robarle la paleta al usuario. |

### Interacción

1. `AppThemeSync` añade `body.ptheme-*` y renderiza `.app-theme-backdrop` detrás del shell.
2. `globals.css` deja el `.app-shell` transparente y garantiza que ninguna tarjeta aplique blur.
3. Los packs A/B pintan superficies **opacas** con un único tinte sutil; la atmósfera vive en el
   backdrop y en los bordes/glows, nunca en la transparencia del contenido.

### Motivo técnico y funcional

- **Diagnóstico real:** las tarjetas ya tenían fondo opaco; el efecto de vidrio lo producían
  (a) `backdrop-filter` heredado, (b) gradientes internos de dos colores y (c) la rejilla/patrón
  `::after` pintada encima de cada superficie. Una rejilla semitransparente sobre una tarjeta
  opaca es visualmente idéntica a un panel de vidrio.
- **Solución:** superficie sólida + un solo tinte direccional tenue; se retiran las capas
  decorativas que simulaban transparencia. La identidad de cada tema se conserva en bordes,
  sombras, chips y en la escena de fondo.
- **Verificación visual:** capturas Playwright (360×740, dark) de synthwave-grid, vice-sunset,
  neotokyo-kitsune y chromatic-glitch: superficies sólidas, sin grilla ni horizonte a través del
  contenido.

