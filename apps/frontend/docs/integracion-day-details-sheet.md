# Integración de DayDetailsSheet en la página de calendario

## Tarea
Integrar `DayDetailsSheet` en la página `/calendar` para que los usuarios puedan marcar tareas de días pasados. La causa raíz era que `/calendar` era de solo lectura: `DayDetailsSheet` (el único componente con checkboxes de meta que soporta días pasados) existía pero nunca se importaba ni se montaba.

## Cambios realizados

### `app/calendar/page.tsx`
- **Import**: Agregado `import DayDetailsSheet from '@/components/calendar/DayDetailsSheet'`
- **Estado**: Agregado `const [sheetOpen, setSheetOpen] = useState(false)`
- **Callback `openSheetForDay`**: Nueva función que llama a `selectDay(dayNumber)` y `setSheetOpen(true)` — abre la hoja al seleccionar un día
- **`handleJumpToday`**: Ahora también cierra la hoja con `setSheetOpen(false)`
- **`MonthCalendarCard`**: `onSelectDay` cambiado de `selectDay` a `openSheetForDay` — hacer clic en un día abre la hoja editable
- **`SelectedDayPanel`**: Las flechas prev/next siguen usando `handlePreviousDay`/`handleNextDay` (navegan el panel, y la hoja se actualiza si está abierta)
- **Renderizado de `DayDetailsSheet`**: Bloque condicional `{sheetOpen && selectedDay && (<DayDetailsSheet .../>)}` con props `onClose`, `onPrevious`, `onNext`

### `components/calendar/DayDetailsSheet.tsx` (sin cambios)
- Ya soporta días pasados: solo deshabilita metas para `status === 'future'`
- Tiene navegación prev/next propia y botón de cerrar
- Soporta toggles de metas, side quests, comidas y métricas

### `components/calendar/MonthCalendarCard.tsx` (sin cambios)
- `onSelectDay` prop ahora recibe `openSheetForDay` en lugar de `selectDay`

## Comportamiento resultante
1. Hacer clic en un día del calendario abre `DayDetailsSheet` con capacidades de edición
2. La hoja permite marcar metas como completadas en días pasados
3. La navegación prev/next dentro de la hoja abre la hoja para el día anterior/siguiente
4. Las flechas del `SelectedDayPanel` navegan el día seleccionado; si la hoja está abierta, se actualiza automáticamente
5. El botón "Hoy" cierra la hoja si está abierta

## API y soporte para días pasados
- `PUT /api/logs/:date/goal/:goalId` solo rechaza fechas futuras
- El servidor crea entradas `DailyLog` faltantes para días pasados con status `'fail'`
- `buildChallengeDays` marca días pasados sin logs como `'fail'` (sintético)

## Estado de verificación
- TypeScript compila sin errores (`npx tsc --noEmit`)
- Build de producción exitoso (`npm run build`)
- Tests unitarios relevantes pasan (`past-days-editing.test.ts`, `calendar-days.test.ts`)
- 4 tests fallan en `phase2-4-vercel-routes-integration.test.ts` — preexistentes, no relacionados con esta integración

## Cambios adicionales realizados

### `app/calendar/page.tsx` (segunda pasada)
- **`handlePreviousDay` / `handleNextDay`**: Ahora usan `openSheetForDay` en lugar de `selectDay` — las flechas del `SelectedDayPanel` abren la hoja al navegar, eliminando la inconsistencia donde el panel navegaba sin abrir la hoja

## Consideraciones pendientes
- Si `SelectedDayPanel` debería ocultar sus chips de metas cuando la hoja está abierta (para evitar redundancia visual)
