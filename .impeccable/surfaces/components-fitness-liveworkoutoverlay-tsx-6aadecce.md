---
version: 1
slug: "components-fitness-liveworkoutoverlay-tsx-6aadecce"
primary_target: "apps/frontend/components/fitness/LiveWorkoutOverlay.tsx"
related_targets: ["apps/frontend/components/fitness/ImmersiveStrengthStage.tsx","apps/frontend/components/fitness/WorkoutActivityRings.tsx"]
---

# Surface Brief: Entrenamiento Inmersivo (LiveWorkoutOverlay)

- **Scope:** `apps/frontend/components/fitness/LiveWorkoutOverlay.tsx`, `apps/frontend/components/fitness/ImmersiveStrengthStage.tsx`, `apps/frontend/components/fitness/WorkoutActivityRings.tsx`.
- **Mode:** `operate`
- **Audience & Job:** Usuario ejecutando una sesión de fuerza en vivo desde el teléfono con una sola mano, necesitando ver la demostración del ejercicio, controlar el tiempo/descanso y completar cada serie sin scroll ni distracciones.
- **Constraints:** `100dvh` sin scroll obligatorio para completar series; soporte completo para modo claro y oscuro + paletas configurables; preservar WakeLock, descanso guiado (`+15s`, `Saltar`, `Deshacer`), hoja de técnica, drawer de rutina, añadir serie y flujo de finalización/resumen.

## Direction contract

- **THESIS:** Un escenario inmersivo edge-to-edge con dock flotante que elimina las cajas anidadas y concentra la telemetría viva, la cápsula de tiempo/descanso y el gesto de completar serie en la zona del pulgar.
- **OWN-WORLD:** Fotografía del ejercicio a ancho completo con scrims de contraste seguro, dock elevado `rounded-[30px]` sobre `--surface-card` con borde `--border-subtle`, cápsula verde de alto contraste para el reloj en vivo (que muta al temporizador de descanso), dos tiles limpios (`Energía` y `Series`) y CTA píldora ancho completo con `--accent-fill`.
- **STORY:** Al iniciar la sesión, el usuario ve la técnica del ejercicio en primer plano, lee su tiempo activo, calorías y series de un vistazo, y completa cada serie o gestiona el descanso con el pulgar sin abandonar la pantalla.
- **FIRST VIEWPORT:** Mitad superior: imagen del ejercicio full-bleed con header flotante de 3 controles (`Minimizar`, título del ejercicio, `WakeLock`/`Rutina`), barra segmentada fina y chip `Técnica`. Mitad inferior: dock flotante superpuesto con cápsula `00:50` + `Terminar`, 2 tiles (`Energía` y `Series`), lectura compacta `Serie X · N reps` con dots de progreso, CTA píldora `Completar Serie X` y tira inferior `+ Añadir serie` / `Rutina X/Y`.
- **FORM:** Escenario Full-Bleed + Dock Flotante (candidato #4 de 7, deal lead), `seed:5331faef44c31d23`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
