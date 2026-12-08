# /squad aplana su jerarquía a profundidad máxima 2

La pantalla de Squad pasa de hasta cinco niveles de cajas anidadas (card → card inset → pill → badge) a una sola card —el marcador 1v1— con todo el resto en listas planas separadas por hairlines. En 375px el anidamiento consumía hasta 92px de ancho (24,5%) y dejaba ~72px para el nombre y la racha de cada jugador, que es justo lo que el usuario abre la pantalla para leer.

**Status**: accepted (2026-12-08, implementación pendiente)

**Considered Options**: mantener las cards y solo ajustar paddings; *Arena Sin Cajas* (sin card, comparativa Vos/Rival fila por fila); *Pizarra de Brecha* (banda de diferencia + tres tabs, historial dentro de un tab); *Broadcast Scorebug + Lista Editorial* (una card hero + listas planas, invitación y ayuda en sheets, historial colapsado).

**Consequences**: se elige Scorebug + Lista Editorial porque es la única que conserva el marcador como foco y escala a 3+ miembros cambiando el contenido de la misma card por un ranking. Exige partir `app/squad/page.tsx` (1.365 líneas) en componentes bajo `components/squad/`, crear el token `--accent-soft` que hoy se usa sin estar definido, y prohibir en esta ruta los bordes anidados, `rounded-3xl` fuera de sheets y texto menor a 12px (ver `design-system/75-days-challenge/pages/squad.md`). La comparación lado a lado de metas pasa a requerir un toque en el tab del rival. Plan y auditoría: `docs/design/squad-mobile-redesign.md`.
