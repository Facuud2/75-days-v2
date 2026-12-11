# Cambios: menú debug de puntos y experiencia

## Solicitud
Crear un menú de depuración disponible únicamente en localhost/entorno de desarrollo para sumar y restar puntos cosméticos y experiencia, facilitando las pruebas de compras y temas de perfil.

## Registro incremental

### Inicio
Se inspeccionó la arquitectura existente de endpoints dev, el panel `DevTimePanel`, el modelo `User` y el flujo de cosméticos. La implementación seguirá el patrón de endpoints `/api/dev/*` con guardado persistente y protección server-side `devOnly`.

### `lib/server/controllers/core/devController.ts`
Se añadió el esquema estricto `adjustProgressionSchema`, que valida incrementos/decrementos enteros acotados para puntos cosméticos y experiencia, y exige que llegue al menos uno de los dos valores. Esto prepara el endpoint dev sin permitir payloads ambiguos o cantidades descontroladas.
También se añadió `adjustProgression`, que persiste ambos valores, evita que puntos o XP queden debajo de cero y recalcula el nivel desde la experiencia resultante.

### `app/api/dev/adjust-progression/route.ts`
Se creó la ruta POST protegida por autenticación y `devOnly`, de modo que la operación no está disponible en producción aunque alguien intente invocarla directamente.

### `lib/api/dev.ts`
Se añadió el contrato `DevProgressionState` y el cliente `adjustProgression`, que encapsula la llamada para actualizar puntos y experiencia desde los controles del panel.

### `components/dev/DevProgressionPanel.tsx`
Se creó el panel dev-only con controles visuales `+100` y `-100` independientes para puntos y experiencia. Tras cada operación refresca el estado de la página y muestra feedback de éxito o error.

### `components/dev/DevDatasetPicker.tsx`
Se integró el nuevo panel junto al selector de datasets y el panel temporal existentes. La composición conserva el montaje dev-only y permite notificar a la página luego de cada ajuste.

### `app/profile/page.tsx`
Se conectó la notificación del panel con `refreshCosmetics` y `fetchProfile`, para que los puntos, XP, nivel y temas disponibles reflejen inmediatamente el valor persistido.

## Cierre técnico
El flujo completo queda compuesto por la UI dev-only, el cliente API, la ruta protegida y el controlador que actualiza `User`. Los controles modifican la base de datos, recalculan el nivel a partir de XP y refrescan la tienda de cosméticos; fuera de desarrollo el componente no se renderiza y el endpoint rechaza la operación mediante `devOnly`.
