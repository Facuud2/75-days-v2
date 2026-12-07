# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Personas que están cursando un reto de 75 días (75 Days Challenge) desde el teléfono o escritorio, entrenando a diario (gimnasio, casa o aire libre) con el objetivo de sostener constancia y cumplir su meta mínima diaria de actividad (45+ minutos).

## Product Purpose

Centralizar el seguimiento diario del reto de 75 días —entrenamientos, planes semanales, rutinas, nutrición, hábitos y progreso— para que el usuario vea en segundos cuánto le falta para cerrar el día y actúe sin fricción. El éxito en `/fitness` es ver el avance diario al instante y lanzar la sesión del día en un toque.

## Positioning

Combina el compromiso diario estricto del reto 75 Days (meta de 45+ min verificable día a día) con un entrenador IA integrado que arma y ajusta planes semanales o rutinas concretas a partir del historial real del usuario, conectado a un tracker de sesiones en vivo y a integraciones externas como Strava.

## Operating Context

- Uso frecuente, principalmente mobile-first (PWA instalable en iOS/Android) y también accesible en escritorio.
- Escenario típico: antes, durante o justo después de entrenar, con poco tiempo y una sola mano; la navegación global (`AppLayout`) y los sheets de acción rápida ya existen en toda la app.
- Datos reales en vivo desde las rutas API de Next.js (`/api/*` sobre Neon Postgres, esquema `health`) y `useHealthStore`: minutos de hoy vs meta diaria (`requiredWorkoutMin`, default 45 min), resumen de los últimos 7 días (sesiones, minutos, volumen en kg, calorías estimadas), distribución muscular, mejores marcas (30 días), historial de sesiones, planes de entrenamiento activos y biblioteca de rutinas + plantillas sugeridas.

## Capabilities and Constraints

- Stack: Next.js 15, React 19, Tailwind CSS v4, Zustand, Motion (`motion/react`), Lucide icons.
- Idioma y voz: español con voseo rioplatense ("empezá", "tenés", "adaptá", "revisá"), directo y práctico.
- Soporte obligatorio de modo oscuro y modo claro, y respeto a las paletas configurables por el usuario (`--accent-fill`, `--accent-text`, `--on-accent`, `--color-rose-*`, etc.) definidas en `apps/frontend/app/globals.css`.
- Preservar el shell global (`AppLayout`), los flujos de `useActiveWorkoutStore` y los sheets existentes (`RoutinePreviewSheet`, `AiRoutinePlannerSheet`, `TrainingPlanBuilderSheet`, `RoutineBuilderSheet`, `WorkoutSessionDetailSheet`).
- Sin datos ni afirmaciones inventadas: mostrar solo métricas derivadas de `overview`, `historyWorkouts`, `routines`, `trainingPlans` y `storeTodayStats`.

## Brand Commitments

- Nombre del producto: **75 Days Challenge**.
- Identidad de marca configurable por el usuario (paletas Pink Neon por defecto, Fitness naranja/verde, Bamboo Green y personalizada) con soporte dual claro/oscuro.
- Estética de anillos de actividad concéntricos (Energía / Tiempo / Intensidad o Progreso) ya presente en el resumen post-entrenamiento (`WorkoutActivityRings`).

## Evidence on Hand

- Ruta actual y lógica de datos: `apps/frontend/app/fitness/page.tsx`, `apps/frontend/components/fitness/TodayPlanHeroCard.tsx`, `apps/frontend/components/fitness/FitnessSkeleton.tsx`, `apps/frontend/components/fitness/WorkoutActivityRings.tsx`.
- Referencias visuales aportadas por el usuario en sesión: modal de entrenamiento guardado de la propia app (anillos concéntricos + telemetría), tarjetas de progreso y recomendaciones con CTA tipo píldora y thumbnails/pills de categoría, y dashboard bento oscuro con anillo hero de balance diario, 2 KPIs compactos con barras píldora y gráfico de barras verticales con barra activa destacada.

## Product Principles

1. **Estado diario en el primer vistazo:** al abrir `/fitness`, el usuario entiende de inmediato su avance hacia la meta diaria de 45 min y su actividad reciente.
2. **Acción en un toque:** iniciar la sesión planificada del día o un entrenamiento libre debe ser el gesto más inmediato y evidente.
3. **Coherencia con el reto:** toda métrica y recomendación apunta a sostener la constancia de los 75 días sin fricción ni ruido decorativo.
4. **Resiliencia de temas y pantallas:** cada componente funciona con contraste WCAG AA en modo oscuro y modo claro, en todas las paletas configurables y desde 375px hasta escritorio.

## Accessibility & Inclusion

- Contraste mínimo WCAG AA (4.5:1 para texto normal) tanto en modo oscuro como en modo claro y en todas las paletas configurables.
- Objetivos táctiles mínimos de 44px en móvil, estados de foco visibles para navegación por teclado y respeto estricto a `prefers-reduced-motion`.
