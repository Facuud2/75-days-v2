---
version: 1
slug: "apps-frontend-app-nutrition-page-tsx"
primary_target: "apps/frontend/app/nutrition/page.tsx"
related_targets: ["apps/frontend/components/MealsPlanCard.tsx","apps/frontend/components/CaloriesBurnedCard.tsx","apps/frontend/components/nutrition/NutritionSkeleton.tsx"]
---

# Surface Brief: /nutrition

- **Scope:** `apps/frontend/app/nutrition/page.tsx`, `apps/frontend/components/MealsPlanCard.tsx`, `apps/frontend/components/CaloriesBurnedCard.tsx`, `apps/frontend/components/nutrition/NutritionSkeleton.tsx`.
- **Mode:** `operate`
- **Audience & Job:** Personas cursando el reto 75 Days Challenge desde móvil (375px+) o escritorio que entran a `/nutrition` varias veces al día para leer de un vistazo su balance calórico y macros, registrar comidas en segundos (Foto IA, Buscador o Mis comidas) y tachar los ítems pendientes de su rutina alimentaria.
- **Constraints:** Preservar modo oscuro y modo claro, respetar las paletas configurables por el usuario (`--accent-fill`, `--accent-text`, `--on-accent`, `--surface-*`, `--chart-*`), español rioplatense, cero datos inventados, y mantener todos los modales/sheets existentes (`LogMealModal`, `EditMealModal`, `MealRoutineBuilderSheet`, `MealRecommendationsSheet`, `openLogWorkoutModal`).

## Direction contract

- **THESIS:** Un hub nutricional **Arco BitePal Unificado & Donas** que reemplaza la tarjeta plana de barras lineales por un balance calórico radial simultáneo (Meta · Arco central Consumidas · Restantes) integrado con 3 anillos dona de macros y un plan de comidas filtrable por turno.
- **OWN-WORLD:** Superficies esculpidas de contraste limpio (`--surface-card` con radios de `28px`/`22px`, `--surface-inset`, bordes hairline `--border-subtle`), halo radial ambiental sutil en el hero, tipografía tabular de alto peso (`tabular-nums`), tres roles cromáticos semánticos en los anillos de macros (`--chart-carb`, `--chart-fat`, `--chart-protein`), progreso calórico en lima energético `#b8d420` (o `--status-warning` al excederse) y acento de marca (`--accent-fill`) reservado al CTA primario `+ Foto IA`, pills de `Ideas IA` y acciones de registro.
- **STORY:** Al abrir `/nutrition`, el usuario ve en menos de dos segundos cuánto comió, su meta y cuánto le resta sin tener que alternar vistas (manteniendo igualmente el toggle al tocar el centro), escanea sus 3 anillos de macros, lanza una captura con `+ Foto IA` / `Buscador` / `Mis comidas` desde el pie de la tarjeta hero, consulta su actividad quemada y registra con 1 toque las comidas pendientes de su rutina filtrando por turno.
- **FIRST VIEWPORT:** Cabecera compacta con título `Nutrición` (sin kicker) y selector de fecha píldora (`‹ Hoy ›` + `Ir a hoy`); debajo, **Hero Card BitePal unificada** (fila superior con `Meta kcal` a la izquierda, **Arco Radial SVG** central con cifra gigante + `% del día` + toggle Consumidas/Restantes, y `Restantes` a la derecha; debajo, **3 Anillos Dona SVG** de Carbohidratos, Grasas y Proteínas con íconos Lucide semánticos; tira de fotos `FoodPhotoGrid` + micro-datos Fibra/Azúcares; pie con botón `Meta` inline y 3 pills rápidos `Buscador`, `Mías` y `+ Foto IA`); inmediatamente debajo, tarjeta compacta **Actividad / Calorías por quemar** y **Plan de comidas** con pills por turno (`Todas`, `Desayuno`, `Almuerzo`, `Merienda`, `Cena`), pendientes de rutina y comidas registradas.
- **FORM:** Arco BitePal Unificado & Donas (fusión dirigida de Bento Dual & Anillos de Macros + Cockpit Arco Radial, `bitepal-arc-unified`), `seed:71eb330610175d91`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
