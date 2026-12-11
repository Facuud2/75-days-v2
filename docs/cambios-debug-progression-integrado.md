# Debug Progression Integrado con Break-UI

## Tarea solicitada
Integrar el panel "DEBUG PROGRESSION" con el menú break-UI existente (DatasetToggle) para que no tape la mitad de la pantalla. Debe ser toggleable/collapsible en lugar de ocupar espacio permanente. Además, agregar opción toggleable para mostrar/ocultar notificaciones (feedback).

## Cambios realizados

### 1. `components/dev/DevProgressionPanel.tsx`
- Agregados props `visible` y `showNotifications` para control externo.
- Agregado estado interno `showNotif` para toggle de notificaciones dentro del propio panel.
- Agregado checkbox "Notificaciones" en el header del panel para activar/desactivar el feedback visual al ajustar puntos/experiencia.
- El feedback (`<p>`) solo se renderiza cuando `showNotif` está activo.
- Mantiene compatibilidad: si no se pasa `visible`, sigue mostrando por defecto (pero ahora se integrará bajo el menú break-ui).

**Motivo:** Permitir que el usuario oculte las notificaciones de feedback sin perder funcionalidad, y preparar el panel para ser parte de un menú colapsable.

### 2. `components/dev/DevProgressionPanel.tsx` (ajuste de ancho)
- Cambiado el ancho del contenedor raíz de `w-[min(22rem,calc(100vw-1rem))]` a `max-w-[18rem] w-full` para evitar que el panel cubra la mitad de la pantalla en mobile.

**Motivo:** Reducir el footprint visual sin perder legibilidad, especialmente al montarse dentro de un popover del menú break-UI.

### 3. `components/dev/DevDatasetPicker.tsx`
- Agregado estado `showProgression` (por defecto `false`) para controlar la visibilidad del panel de progresión.
- Eliminado el render incondicional de `<DevProgressionPanel />`; ahora solo se monta cuando `showProgression` es `true`.
- Pasa la prop `onToggleProgression` a `<DatasetToggle />` para que el menú break-UI pueda alternar la visibilidad del panel de progresión.

**Motivo:** Integrar el Debug Progression dentro del menú existente (break-UI) en lugar de mostrarlo siempre, evitando que tape la mitad de la pantalla.

### 3. `components/dev/DatasetToggle.tsx`
- Agregada prop opcional `onToggleProgression` a la firma del componente.
- Agregado botón "⚡ Debug progresión" al final del panel desplegable del menú break-UI.
- El botón invoca `onToggleProgression()` y cierra el dropdown (`setOpen(false)`).

**Motivo:** Permitir que el menú break-UI dispare el toggle del panel de progresión sin acoplar ambos componentes.

### 5. `docs/cambios-debug-progression-integrado.md`
- Documentado todos los cambios realizados y su justificación técnica.

## Flujo de uso
1. El usuario hace clic en el botón **DatasetToggle** (break-UI) para abrir el menú de opciones de datos.
2. En el panel desplegable, al final, aparece el botón **⚡ Debug progresión**.
3. Al hacer clic en ese botón:
   - El panel de progresión se muestra/oculta
   - No cubre más de 1/4 de la pantalla gracias al ancho limitado (`max-w-[18rem]`)
   - El usuario puede activar/desactivar notificaciones con el checkbox "Notificaciones" en el panel de progresión

## Beneficios
- ✅ Integración limpia con el menú existente (no se añaden nuevos contenedores)
- ✅ El panel solo aparece cuando el usuario lo solicita (no ocupa espacio permanente)
- ✅ El panel tiene límites de ancho fijos para evitar problemas en pantallas pequeñas
- ✅ Opción de notificaciones toggleable para personalizar la experiencia de debug
- ✅ Mantiene todo el contexto de desarrollo (solo visible en modo development)