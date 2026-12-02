---
version: 1
slug: "end-components-fitness-cardioliveview-tsx-dafc1f55"
primary_target: "apps/frontend/components/fitness/CardioLiveView.tsx"
related_targets: ["apps/frontend/hooks/useOutdoorTracker.ts","apps/frontend/store/useActiveWorkoutStore.ts"]
---

# Surface Brief: Al Aire Libre / Cardio (CardioLiveView)

- **Scope:** `apps/frontend/components/fitness/CardioLiveView.tsx`, `apps/frontend/hooks/useOutdoorTracker.ts`, `apps/frontend/store/useActiveWorkoutStore.ts`, `apps/frontend/components/fitness/LiveWorkoutOverlay.tsx`.
- **Mode:** `operate`
- **Audience & Job:** Usuario iniciando una caminata, corrida o salida en bici desde la PWA con un toque, guardando el teléfono en el bolsillo y leyendo telemetría automática (distancia, pasos, ritmo, kcal, tiempo) sin formularios manuales durante la actividad.
- **Constraints:** Mantener coherencia visual total con `ImmersiveStrengthStage` (mismo Escenario Superior + Dock Flotante, modo claro y oscuro seguros); cero inputs manuales durante la ejecución; pausa/reanudación real; Modo Bolsillo OLED contra toques accidentales; notas y ajuste opcional solo al terminar.

## Direction contract

- **THESIS:** Un cockpit automático al aire libre que conserva el mismo Escenario + Dock Flotante de Gimnasio pero reemplaza todos los formularios manuales por telemetría GPS/pasos en vivo, pausa real y Modo Bolsillo.
- **OWN-WORLD:** Escenario oscuro superior con tinte por deporte, curvas topográficas sutiles y 3 anillos concéntricos junto a la distancia/ritmo; dock flotante `rounded-[28px]` sobre `--surface-card` con cápsula verde (`Pausar | Reloj | Terminar`), grid 2×2 automático (`Pasos`, `Calorías`, `Ritmo`, `Velocidad`) y botón de Modo Bolsillo OLED.
- **STORY:** El usuario toca iniciar caminata, ve el estado del GPS y sus anillos en vivo, pausa o activa Modo Bolsillo con un toque y recién al terminar revisa el resumen o agrega notas opcionales.
- **FIRST VIEWPORT:** Mitad superior: header flotante (`Minimizar`, deporte + estado GPS, `Modo Bolsillo`), anillos concéntricos 3-ring a la izquierda y Distancia + Ritmo promedio a la derecha. Mitad inferior: dock flotante con cápsula `Pausar | 00:14:38 | Terminar`, grid 2×2 automático y botón `Modo Bolsillo`.
- **FORM:** Anillos en Escenario + Grid Automático (candidato #3 de 7, deal lead), `seed:15e4c5a553b3856e`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
