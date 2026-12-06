---
version: 1
slug: "apps-frontend-components-shareprogressmodal-tsx"
primary_target: "apps/frontend/components/ShareProgressModal.tsx"
related_targets: ["apps/frontend/lib/utils/shareCardData.ts","apps/frontend/lib/utils/shareCardRenderer.ts"]
---

# Share Progress Canvas Surface

- **Visitor mode:** experience
- **Scope:** `apps/frontend/components/ShareProgressModal.tsx` (modal controls, cosmetic toggles, preview, export) + `apps/frontend/lib/utils/shareCardData.ts` + `apps/frontend/lib/utils/shareCardRenderer.ts` + `apps/frontend/app/profile/page.tsx`.
- **Audience & job:** Usuario de 75 Days Challenge que quiere compartir su **Perfil**, **Día**, **Semana** o **Reto completo** en redes sociales (9:16 Story o 4:5 Post) con una credencial coleccionable que comunique su identidad y progreso en 2 segundos y luzca sus cosméticos de niveles y logros.

## Direction contract

- **THESIS:** El lienzo de perfil abandona la pila de cuatro cajas iguales y se organiza como un escenario vertical de tres actos sin cajas anidadas: identidad con marco/aura y pines arriba, prueba monumental `Día X / 75` a ancho completo en el centro, y firma tabular limpia abajo.
- **OWN-WORLD:** Fondo atmosférico profundo `#090608` (o claro editorial `#FAF6F7`) teñido por la paleta activa del usuario (`Pink Neon`, `Fitness`, `Bamboo Green` o `Custom`), con acabados cosméticos escalables (`matte`, `obsidian-foil`, `prismatic`), marcos de avatar (`none`, `neon-ring`, `conic-aura`, `gold-crest`) y acentos semánticos esmeralda (`#10B981`) y ámbar (`#F59E0B`).
- **STORY:** Al abrir el modal en Perfil, el usuario ve de inmediato su credencial dominando el modal, puede activar o alternar marco, acabado foil e insignias destacadas en vivo, ajustar formato (`9:16` / `4:5`) y tema (`Oscuro` / `Claro`), y exportar sin fricción.
- **FIRST VIEWPORT:** Modal centrado/bottom-sheet con selector de alcance (`Perfil` / `Semana` / `Reto completo` o `Día` / `Semana` / `Reto completo`), barra compacta de cosméticos/formato/tema, vista previa ampliada del `<canvas>` y barra inferior de acciones (`Guardar`, `Compartir`, `Copiar`).
- **FORM:** Escenario de Prestigio (3 Actos) (`obsidian-monolith-stage`), posición 1 (assigned) en la mesa de decisión, `seed:3c574cea58c0d450`, prototipo de referencia `.impeccable/mocks/decision/obsidian-monolith-stage.html`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
