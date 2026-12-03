---
version: 1
slug: "apps-frontend-components-shareprogressmodal-tsx"
primary_target: "apps/frontend/components/ShareProgressModal.tsx"
related_targets: ["apps/frontend/lib/utils/shareCardData.ts","apps/frontend/lib/utils/shareCardRenderer.ts"]
---

# Share Progress Canvas Surface

- **Visitor mode:** experience
- **Scope:** `apps/frontend/components/ShareProgressModal.tsx` (modal controls, preview, export) + `apps/frontend/lib/utils/shareCardData.ts` + `apps/frontend/lib/utils/shareCardRenderer.ts`.
- **Audience & job:** Usuario de 75 Days Challenge que quiere compartir su progreso de **Día**, **Semana** o **Reto completo** en redes sociales (9:16 Story o 4:5 Post) con un lienzo que refleje solo los datos reales que registró.

## Direction contract

- **THESIS:** La métrica protagonista del período (`%` del día, `X/7` de la semana, `X/75` del reto) domina el lienzo con tipografía monumental y solo se renderizan las bandas de datos (entrenamiento, nutrición, ayuno, peso, metas semanales) que el usuario realmente registró.
- **OWN-WORLD:** Fondo oscuro profundo `#090608` (o claro editorial `#FAF6F7`) teñido dinámicamente con la paleta activa del usuario (`Pink Neon`, `Fitness`, `Bamboo Green` o `Custom`), acentos semánticos esmeralda (`#10B981`) y ámbar (`#F59E0B`), tipografía geométrica tabular y cápsulas de contorno sutil.
- **STORY:** Al abrir el modal de compartir, el usuario ve al instante qué datos reales detectó la app, alterna entre **Día**, **Semana** y **Reto completo**, ajusta formato (`9:16` / `4:5`), tema (`Oscuro` / `Claro`) o privacidad de tareas, y exporta la tarjeta.
- **FIRST VIEWPORT:** Modal centrado/bottom-sheet con selector de alcance (`Día` / `Semana` / `Reto completo`), chips compactos de datos detectados, controles de formato/tema, vista previa viva del `<canvas>` y barra inferior de acciones (`Guardar`, `Compartir`, `Copiar`).
- **FORM:** Póster Tipográfico Dinámico (`monumental-data-poster`), posición 1 (assigned) en la mesa de decisión, `seed:25f56777851835e4`, prototipo de referencia `.impeccable/mocks/decision/monumental-data-poster.html`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
