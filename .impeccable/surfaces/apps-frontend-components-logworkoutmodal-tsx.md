---
version: 1
slug: "apps-frontend-components-logworkoutmodal-tsx"
primary_target: "apps/frontend/components/LogWorkoutModal.tsx"
related_targets: []
---

---
version: 1
slug: "components-logworkoutmodal-tsx"
primary_target: "apps/frontend/components/LogWorkoutModal.tsx"
related_targets: []
---

# Surface Brief: LogWorkoutModal (Ya entrené)

- **Scope:** `apps/frontend/components/LogWorkoutModal.tsx`
- **Mode:** `operate`
- **Audience & Job:** Personas en el reto 75 Days Challenge que abren el modal desde móvil o escritorio para registrar o editar una actividad física completada en pocos segundos.
- **Constraints:** Preservar modo oscuro y modo claro, respetar las paletas configurables (`--color-rose-*` / `--color-zinc-*`), español con voseo rioplatense, mantener todas las validaciones, guardado optimista y soporte de `initialData` / `quickLog`.

## Direction contract

- **THESIS:** Un registro de entrenamiento centrado en un único número protagonista (**45 min**) con telemetría en vivo (calorías estimadas + estado de meta diaria) y controles sin bordes, reemplazando la grilla de 21 cajas y píldoras competidoras.
- **OWN-WORLD:** Superficie mate continua (`bg-zinc-950`), cifras tabulares monumentales (`54px`), rail horizontal de íconos circulares para deportes, track de intensidad en 3 nodos y acento de marca (`rose-500`/`rose-600`) reservado al estado activo y al CTA píldora principal.
- **STORY:** El usuario abre el modal, ve al instante si los minutos cumplen la meta de 45 min, ajusta duración o deporte en un toque sin distracciones y guarda; entorno, meta asociada y notas quedan accesibles en una sola fila colapsable limpia.
- **FIRST VIEWPORT:** Cabecera limpia sin kicker (`Ya entrené` + botón cerrar), readout central monumental `45 min` con `−`/`+` circulares y tira tipográfica de presets (`20 30 45 60 90`), rail horizontal de deportes, track de intensidad de 3 nodos, fila colapsable `Más detalles` y CTA píldora `Guardar actividad`.
- **FORM:** Telemetría Hero (candidato #3 de 6, dealt lead), `seed:55ca71b42c9dcd8d`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
