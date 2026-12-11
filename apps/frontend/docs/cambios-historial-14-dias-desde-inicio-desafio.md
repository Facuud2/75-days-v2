# Cambio: historial de 14 días desde el inicio del desafío

## Solicitud
El historial visual de 14 días del squad no debe mostrar los días relativos al día actual de cada desafío. Debe mostrar los últimos 14 días calendario tomando como referencia la fecha en que comenzó el desafío.

## Registro incremental

### Archivo de documentación
- Se creó este documento para registrar de forma incremental los cambios de la tarea.

## Investigación inicial
- El componente visual involucrado es `components/squad/SquadHistory.tsx`.
- La construcción de `historyDays` ocurre en `lib/server/controllers/core/squadController.ts`.
- La implementación actual genera las fechas usando `todayParsed` y `subDays`, por lo que el origen del comportamiento está en el controlador.

### `lib/server/controllers/core/squadController.ts`
- Se añadió `addDays` a los imports de `date-fns`.
- Se reemplazó la ventana móvil basada en los 13 días anteriores a hoy por una ventana de 14 fechas que comienza en `localChallengeDate(tzOffset, squad.createdAt)`.
- La consulta de logs continúa usando exactamente esas fechas, por lo que las celdas y sus estados quedan alineados con el nuevo rango.
- Motivo: el historial debe representar el período inicial del desafío compartido, no una ventana distinta para cada usuario ni un rango que se desplace diariamente.

## Verificación
- `npx vitest run tests/squad.test.ts`: correcto, 19 pruebas aprobadas.
- `npx tsc --noEmit`: correcto, sin errores de TypeScript.

## Cierre
El controlador ahora ancla el historial de 14 días a la fecha local de creación/inicio del squad y genera las fechas en orden cronológico desde ese inicio. `SquadHistory.tsx` no requirió cambios porque ya renderiza de forma genérica las fechas recibidas en `historyDays`; la API mantiene el mismo contrato y solo cambia el origen de esas fechas.
