# Cambios: Notificaciones (toasts) compactas, pulsables y sin ruido

## Tarea general solicitada por el usuario

Las notificaciones in-app eran incómodas: ocupaban una porción importante del contenido
(ancho completo del móvil), no se podían quitar ni pulsar, y flotaban por encima del
contenido (incluso sobre hojas/modales abiertos).

Decisiones tomadas con el usuario:

1. **Opción A**: toast compacto (chip al contenido), sin botón de cierre (X).
2. **El toast entero se cierra al pulsarlo** (tap) para que sea dinámico.
3. **Desaparecen más rápido**.
4. **Las confirmaciones obvias dejan de mostrarse** (ej. "+500 pasos" cuando el número ya
   cambió en pantalla, "Código copiado" cuando hay feedback nativo del portapapeles).

## Diagnóstico técnico previo

- El renderer es `apps/frontend/components/StackedToaster.tsx` (react-hot-toast +
  `useToaster`), montado en `apps/frontend/app/layout.tsx`.
- El toast tenía `drag="y"` con `dragListener` por defecto: al apoyar el dedo arrancaba el
  drag y el `click` nunca llegaba a la X → "no se puede pulsar".
- `w-full max-w-sm` + `px-4` → ~350px de ancho en un móvil de 390px.
- `z-[120]`: por encima de la mayoría de las hojas (`z-[95]`–`z-[110]`).
- Duración por defecto 4s (react-hot-toast), con varias confirmaciones redundantes.

## Ciclo de cambios (archivo por archivo)

### 1. `apps/frontend/components/StackedToaster.tsx`

- Se reescribe el renderer con el nuevo contrato visual/comportamental:
  - Chip compacto: `w-auto`, `max-w-[min(92vw,22rem)]`, `py-2`, `text-[13px]`.
  - **Sin botón X**: todo el toast es un `button`; el tap lo cierra con `toast.dismiss`.
  - Drag sin robar el click: `drag="x"` + `dragListener={false}` + `useDragControls()`;
    el gesto se inicia desde un `pointerdown` capturado en captura, se cancela si el
    puntero no se mueve más de ~10px, y el `onClick` se ignora si hubo swipe.
    - Swipe (izquierda/derecha) cierra.
    - Tap (sin movimiento) cierra.
  - `touch-action: pan-y` (`touch-pan-y`) para no romper el scroll vertical.
  - `pointer-events-none` cuando hay un `[aria-modal="true"]` abierto: el toast ya no
    tapa los sheets/modales; se reposiciona arriba (bajo el header) para no tapar
    la parte inferior de la hoja.
  - Pausa del timer solo con hover de puntero fino (`@media (hover: hover)`), no en touch.
  - Duraciones más cortas vía `useToaster({ success: { duration: 2200 }, blank: { duration: 2400 }, error: { duration: 3200 } })`.
  - Iconos más pequeños y colores con `var(--status-success)` / `var(--status-danger)`.

#### Resultado del cambio (implementado)

- `TOAST_DURATIONS`: `success` 2200ms, `blank` 2400ms, `error` 3200ms (antes 4000ms).
- `useModalOpen()`: observa `[aria-modal="true"]` en el DOM. Si hay modal, el toast se
  ancla arriba (bajo el header), deja de interceptar el puntero (`interactive=false`) y no
  tapa el contenido de la hoja.
- `ToastItem`:
  - Es un `button` completo → **tap cierra**.
  - `drag="x"` + `dragListener={false}` + `useDragControls()`: el drag solo arranca si el
    dedo se mueve >10px horizontal (con guard de dirección `dx > dy`), por lo que el tap
    nunca se pierde. Si se movió, el `onClick` se ignora.
  - Swipe lateral (>72px o velocidad >420) cierra.
  - `touch-pan-y` preserva el scroll vertical.
  - Chip compacto: `w-auto max-w-[min(92vw,22rem)] rounded-full px-3 py-2 text-[13px]`.
  - Sin botón X. Iconos 16px con `--status-success` / `--status-danger`.
  - Pausa por hover del contenedor (solo punteros finos) para no interrumpir en touch.

### 2. `apps/frontend/app/layout.tsx`

- Sin cambios: sigue montando `<StackedToaster />` fuera de `AuthGuard`, al nivel del
  `body`. El nuevo renderer es autónomo (detecta modales por DOM) y no requiere
  props ni providers extra.

### 3. `apps/frontend/lib/utils/achievementToast.ts`

- Las notificaciones de logros son eventos no obvios: se mantienen, pero se les pasa
  `{ duration: 4000 }` explícito al `toast.success` para que se puedan leer aunque el
  default global de éxito bajó a 2200ms. El `toastFn` inyectable de los tests no cambia.

### 4. Callers con confirmaciones obvias (se eliminan)

Regla aplicada: se quita el toast de éxito cuando la propia UI ya refleja el cambio
(número actualizado, estado `copied`, descarga/portapapeles nativo). Los errores se
mantienen siempre.

- `app/dashboard/page.tsx` → `+500/+1k pasos`: la tarjeta ya actualiza el número y el
  botón tiene estado `quickAddingSteps`. Se elimina el `toast.success`, se conserva el
  `toast.error`.
- `app/fitness/page.tsx` → mismo caso de pasos rápidos.
- `components/LogStepsSheet.tsx` → "+N pasos sumados" y "N pasos guardados": la hoja se
  cierra y la tarjeta se actualiza. Se conserva el toast de la meta global (ajuste de
  configuración que no se ve reflejado en la misma pantalla).
- `components/nutrition/HydrationCard.tsx` → "+N ml registrados": la tarjeta muestra el
  total inmediatamente.
- `components/nutrition/HydrationSheet.tsx` → "Registrados N ml (hora)": el resumen de la
  hoja se actualiza. Se conserva el toast de cambio de meta.
- `app/squad/page.tsx` → "Código copiado": feedback nativo del portapapeles.
- `components/profile/PublicProfileSheet.tsx` → "Link público copiado.": ya existe el
  estado `copied` ("Copiado" + check).
- `components/ShareProgressModal.tsx` → "Link público copiado." e "Imagen copiada al
  portapapeles": ya existe el estado `copied`. "Imagen descargada": descarga nativa del
  navegador. Se conserva el aviso "Imagen guardada (tu navegador no soporta el menú nativo
  aquí)" porque aporta información no obvia.

#### Archivo `app/squad/page.tsx` (modificado)

- `handleCopyCode`: se eliminó `toast.success('Código copiado')`. Motivo: el usuario ya
  percibe la copia y el toast tapaba la parte baja de la hoja. El `toast.error` de fallo
  se conserva (es accionable).

#### Limpieza del arnés temporal de verificación

- Se eliminó `app/dev/toast-harness/page.tsx`, creado solo para verificar localmente el
  renderer, junto con su acceso temporal en `components/AuthGuard.tsx`; no forma parte del
  producto.

#### Archivo `app/dashboard/page.tsx` (modificado)

- `handleQuickAddSteps` (+500 / +1k): se eliminó `toast.success('+N pasos')`. Motivo: la
  tarjeta de pasos ya actualiza el número al instante (optimista) y el botón se
  deshabilita con `quickAddingSteps`; el toast duplicaba información y tapaba la tarjeta.
  El `toast.error` se conserva.

#### Archivo `app/fitness/page.tsx` (modificado)

- `handleQuickAddSteps` (+500 / +1k): mismo criterio; se eliminó el `toast.success`. La
  barra de pasos ya refleja el nuevo total.

#### Archivo `components/LogStepsSheet.tsx` (modificado)

- `handleSaveTotal`: se eliminó `toast.success('N pasos guardados')`. La hoja se cierra y
  la tarjeta de pasos del dashboard/fitness ya muestra el total guardado.
- `handleQuickAdd`: se eliminó `toast.success('+N pasos sumados')`. El valor de la hoja se
  actualiza al instante.
- Se conserva `handleSaveGlobalGoal` → "Meta global actualizada…": cambia una preferencia
  que no se refleja en la misma vista.

#### Archivo `components/nutrition/HydrationCard.tsx` (modificado)

- `handlePreset` (registro rápido de agua): se eliminó `toast.success('+N ml registrados')`.
  Motivo: la tarjeta muestra el total (`setSummary(res.summary)`) al instante. Se conserva
  el `toast.error` y el flujo de upgrade.

#### Archivo `components/nutrition/HydrationSheet.tsx` (modificado)

- `handleSubmit`: se eliminó `toast.success('Registrados N ml (hora)')`. La hoja actualiza
  el resumen (`onSummaryChange`) y limpia el campo de notas, así que el usuario ve el
  resultado. Se conservan errores y el toast de meta diaria (ajuste de configuración).

#### Archivo `components/profile/PublicProfileSheet.tsx` (modificado)

- `handleCopyLink`: se eliminó `toast.success('Link público copiado.')`. El botón ya
  cambia a estado `copied` ("Copiado" + icono check) durante 2s. Se conserva el
  `toast.error` de fallo.

#### Archivo `components/ShareProgressModal.tsx` (modificado)

- `handleDownload`: se eliminó `toast.success('Imagen descargada')`. La descarga la maneja
  el navegador (barra de descargas / notificación nativa). Se conserva el `toast.error`.
- `handleCopy`: se eliminó `toast.success('Imagen copiada al portapapeles')`. El botón ya
  pasa a estado `copied` ("Copiada" + check) por 2s. Se conserva el `toast.error`.
- Botón "Link" del perfil público: se eliminó el `.then(() => toast.success('Link público
  copiado.'))`. Se conserva el `.catch` de error.
- Se conserva `toast.success('Imagen guardada (tu navegador no soporta el menú nativo
  aquí)')` porque explica un fallback no obvio del navegador.

### 5. Tests

- Verificación realizada con `npx tsc --noEmit`: correcta, sin errores TypeScript.
- Verificación realizada con `npx vitest run tests/achievement-toast.test.ts`: 6 tests
  correctos. Vitest muestra únicamente avisos preexistentes de persistencia de Zustand
  sobre storage no disponible en el entorno de tests.
- `tests/achievements.spec.ts`: los toasts existentes siguen siendo compatibles porque el
  renderer conserva el contenido textual y las props ARIA de `react-hot-toast`.
- No se agregó todavía una aserción E2E específica de tap-to-dismiss; queda como cobertura
  recomendada para una siguiente iteración con sesión/mocks de Playwright.

## Cierre global

La implementación concentra el cambio visual e interactivo en `components/StackedToaster.tsx`:
los toasts ahora son chips compactos, se cierran tocando el cuerpo, permiten swipe lateral
sin robar el tap y reducen su duración. Los emisores de feedback redundante en dashboard,
fitness, registro de pasos, hidratación, squad y compartir fueron limpiados; se conservaron
los errores y avisos que aportan información no visible en la UI. `achievementToast.ts` deja
los logros con una duración especial de 4 segundos para que no pierdan legibilidad frente al
nuevo default. `app/layout.tsx` no necesitó cambios porque ya monta el renderer correctamente.

También se retiró el arnés temporal de verificación y su ruta pública de desarrollo. Los
cambios no alteraron los archivos preexistentes ajenos a esta tarea.

## Estado

- Implementación: completada.
- Typecheck: correcto.
- Tests unitarios de logros: correctos (6/6).
- Pendiente recomendado: agregar y ejecutar un E2E dedicado para tap/swipe en viewport móvil.
