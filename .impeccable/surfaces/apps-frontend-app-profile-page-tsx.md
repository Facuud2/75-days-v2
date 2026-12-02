---
version: 1
slug: "apps-frontend-app-profile-page-tsx"
primary_target: "apps/frontend/app/profile/page.tsx"
related_targets: ["apps/frontend/components/profile/ProfileHeader.tsx","apps/frontend/components/profile/ProfileVisualBoard.tsx","apps/frontend/components/profile/MembershipSheet.tsx"]
---

# Surface Brief: Perfil (`/profile`)

- **Scope & Visitor Mode:** `Operate` — Reestructura de la vista de perfil (`/profile`) en **75 Days Challenge**.
- **Audience & Job:** Usuario en curso del reto de 75 días que consulta su identidad, membresía, frase motivacional, KPIs rápidos y progreso visual (Reto, Peso, Nutrición, Logros) y abre hojas de detalle para registrar o editar datos.
- **Primary Task & Proof:** Ver de un vistazo su identidad, tier (`Básico / Pro / Elite`), frase motivacional, 3 métricas clave y 4 tarjetas visuales de telemetría real; tocar cualquier tarjeta para abrir su `BottomSheet` completo sin perder ninguna acción existente.
- **Constraints:** Hereda el sistema de diseño existente (`pv2-*` y tokens semánticos en `apps/frontend/app/globals.css`), soporte claro/oscuro y 4 paletas (`Pink Neon`, `Fitness`, `Bamboo Green`, `Custom`). Sin cambios de backend; selección de plan (`Básico / Pro / Elite`) persistida localmente en `localStorage` bajo `75days:membership-tier`.

## Direction contract

THESIS: El perfil abandona los tres acordeones colapsados (`01/02/03`) y adopta una portada inmersiva sobre la que asciende una hoja editorial con identidad, tier, frase motivacional, 3 cifras clave y un tablero visual 2×2 de telemetría accionable.
OWN-WORLD: Superficies mate `--surface-card` (`#16171a`) y `--surface-inset` (`#1d1f23`) sobre fondo `--surface-page` (`#0d0e10`), bordes de 1px `--border-subtle`, acento dinámico `--accent-fill`/`--accent-text`, verde `--status-success` para delta de peso y tokens de macros (`--chart-protein`, `--chart-carb`, `--chart-fat`).
STORY: El usuario reconoce al instante su portada y avatar, identifica su plan y frase motivacional, lee 3 métricas clave y escanea sus 4 gráficos de progreso; al tocar cualquier bloque abre el panel detallado correspondiente.
FIRST VIEWPORT: Portada full-bleed arriba con botones flotantes de compartir y editar; hoja redondeada ascendente (`rounded-t-[28px]`) con avatar circular montado en el borde superior, nombre centrado, pill interactiva de plan (`Básico / Pro / Elite`), frase motivacional, tira de 3 estadísticas (`Reto`, `Peso`, `Kcal`) y tablero 2×2 de progreso.
FORM: Portada Inmersiva + Sheet Editorial (opción 2 de la mesa de decisión). seed:17ea65da5ed5a3e6.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
