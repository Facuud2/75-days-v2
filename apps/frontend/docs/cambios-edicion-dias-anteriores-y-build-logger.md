# Edición de días anteriores y corrección del build del logger

## Solicitud

Corregir el error de compilación `Module not found: Can't resolve 'crypto'` originado en `lib/server/logger.ts` y asegurar que las tareas de días anteriores puedan editarse desde el calendario, conforme al cambio de lógica de negocio solicitado.

## Investigación inicial

- `npm run build` en el estado actual compila correctamente; el error compartido no se reproduce en esta ejecución.
- `instrumentation.ts` importa `reportServerError` desde `lib/server/logger.ts`, que importa el módulo Node `crypto` para generar IDs UUID. El logger solo necesita `randomUUID`, disponible por Web Crypto en entornos modernos de Node y Edge.
- `DayDetailsSheet.tsx` solo deshabilita la edición de metas cuando `day.status === 'future'`; días `fail` (incluidos los pasados) siguen habilitados. La ruta `updateGoalStatus` también rechaza únicamente fechas futuras y admite crear el registro diario faltante desde las plantillas. No se encontró un bloqueo de días anteriores en la lógica actual inspeccionada.
- El repositorio contiene numerosos cambios locales previos sin confirmar. Se preservarán; esta tarea limitará los cambios de implementación al logger.

## Registro incremental de cambios

- Documento creado antes de modificar archivos de implementación.
- `lib/server/logger.ts`: se eliminó la importación de `crypto` de Node y las dos llamadas a `randomUUID` usan `globalThis.crypto`. Esto evita que el módulo incorporado `crypto` tenga que resolverse cuando Next compila el hook de instrumentación, y conserva la generación segura de IDs.

## Cierre

### Archivos y relación

- `lib/server/logger.ts`: el logger sigue generando UUID para IDs de request y eventos de Sentry, pero ahora usa Web Crypto, que no requiere resolver el módulo Node `crypto` durante la compilación del hook.
- `instrumentation.ts` permanece como consumidor de `reportServerError`; no necesitó cambios. `lib/server/http.ts` también consume el logger exclusivamente en código de servidor.
- `components/calendar/DayDetailsSheet.tsx` y `lib/server/controllers/core/logController.ts` ya permiten modificar un día pasado (`fail`): la UI solo deshabilita fechas `future`, y el controlador rechaza fechas posteriores a hoy. Por ese motivo no se alteraron estas reglas ni los cambios locales existentes del calendario.
- Este documento registra la solicitud, el análisis, el único cambio de implementación y las validaciones para mantener trazabilidad sin mezclarlo con los demás cambios locales.

### Validación

- `npm run build`: pasó, incluyendo compilación y chequeo de tipos. Next muestra el aviso ya existente por detección de varios lockfiles; no impide el build.
- `npm run test:unit -- tests/observability-hardening.test.ts tests/past-days-editing.test.ts`: pasó, 11 pruebas en total. Vitest muestra avisos de almacenamiento de Zustand no disponible en el entorno de pruebas, sin fallos.
