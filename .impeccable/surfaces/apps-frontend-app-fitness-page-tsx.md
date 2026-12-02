---
version: 1
slug: "apps-frontend-app-fitness-page-tsx"
primary_target: "apps/frontend/app/fitness/page.tsx"
related_targets: ["apps/frontend/components/fitness/TodayPlanHeroCard.tsx","apps/frontend/components/fitness/FitnessSkeleton.tsx"]
---

# Surface Brief: /fitness

- **Scope:** `apps/frontend/app/fitness/page.tsx`, `apps/frontend/components/fitness/TodayPlanHeroCard.tsx`, `apps/frontend/components/fitness/FitnessSkeleton.tsx`, and new modular dashboard components under `apps/frontend/components/fitness/`.
- **Mode:** `operate`
- **Audience & Job:** Personas en el reto 75 Days Challenge que abren `/fitness` desde móvil (375px+) o escritorio para ver al instante su avance de la meta diaria de 45+ min y lanzar la sesión del día en un toque.
- **Constraints:** Preservar modo oscuro y modo claro, respetar las paletas configurables por el usuario (`--accent-fill`, `--accent-text`, `--on-accent`, `--surface-*`), español con voseo rioplatense, sin datos inventados, manteniendo `AppLayout` y todas las sheets existentes.

## Direction contract

- **THESIS:** Un hub de entrenamiento Bento Balance & Anillos que reemplaza las tarjetas planas y uniformes por una telemetría diaria inmediata: anillos concéntricos de actividad, ritmo de 7 días en barras píldora y lanzamiento de sesión en un toque.
- **OWN-WORLD:** Superficies esculpidas de contraste limpio (`--surface-card`, `--surface-inset`, bordes hairline `--border-subtle`), tipografía tabular de alto peso para cifras (`tabular-nums`), tres roles cromáticos semánticos en los anillos (Energía `#FA114F`, Tiempo `#22C55E`/`#92E82A`, Ritmo `#0EA5E9`/`#38BDF8`), y el acento de marca (`--accent-fill`) reservado al CTA píldora principal y al día activo del gráfico semanal.
- **STORY:** Al abrir `/fitness`, el usuario lee su balance de hoy (minutos vs meta 45 min, energía quemada, constancia semanal) en menos de dos segundos, distingue si ya cerró el día o cuánto le falta, y dispara la sesión planificada o un entrenamiento libre con un solo toque; desde los tabs navega sin fricción a su biblioteca de rutinas y a su progreso detallado.
- **FIRST VIEWPORT:** Cabecera compacta con título `Fitness`, estado del día (badge de meta cumplida o minutos restantes) y tabs segmentados (`Hoy`, `Rutinas`, `Progreso`); debajo, hero card **Balance de hoy** (izquierda: 3 filas de telemetría con íconos tintados; derecha: anillos concéntricos SVG animados con porcentaje central; pie: CTA píldora ancho completo `Entrenar ahora` con badge circular + botón secundario `Registrar`); inmediatamente debajo, fila bento de 2 columnas (**Meta diaria** con barra píldora y **Últimos 7 días** con mini gráfico de 7 barras verticales donde brilla el día de hoy), seguida por el **Plan de hoy**.
- **FORM:** Bento Balance & Anillos (candidato #5 de 7, deal lead), `seed:e943ad46da33682f`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
