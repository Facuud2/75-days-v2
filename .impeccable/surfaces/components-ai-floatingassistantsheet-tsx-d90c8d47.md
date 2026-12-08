---
version: 1
slug: "components-ai-floatingassistantsheet-tsx-d90c8d47"
primary_target: "apps/frontend/components/ai/FloatingAssistantSheet.tsx"
related_targets: ["apps/frontend/components/tasks/TaskRuleAssistant.tsx"]
---

# Surface Brief: FloatingAssistantSheet (Coach IA)

- **Scope:** `apps/frontend/components/ai/FloatingAssistantSheet.tsx`, `apps/frontend/components/tasks/TaskRuleAssistant.tsx`
- **Mode:** `operate`
- **Audience & Job:** Personas en el reto 75 Days Challenge que abren el asistente flotante para consultar cómo se cuenta o ajusta una tarea activa, o para conversar con el Coach IA por texto o voz sobre su día.
- **Constraints:** Preservar modo oscuro y modo claro mediante tokens reales de `globals.css` (`--surface-raised`, `--surface-inset`, `--surface-card`, `--accent-fill`, `--accent-text`, `--on-accent`, `--border-subtle`, `--border-control`, `--divider`, `--text-primary`, `--text-muted`, `--focus-ring`, `--status-warning`), español con voseo rioplatense, respetar `useReducedMotion()`, mantener compatibilidad total con `useUIStore`, y mostrar la barra de escritura/voz únicamente al elegir "Consultas generales" (o el follow-up puntual dentro de Paso 3 de una tarea).

## Direction contract

- **THESIS:** Un asistente guiado en 3 pasos livianos con píldoras flotantes centradas que elimina los tabs segmentados y oculta la barra de escritura hasta que el usuario elige iniciar una conversación en "Consultas generales".
- **OWN-WORLD:** Hoja continua `var(--surface-raised)` con riel de progreso discreto (`1 Tema · 2 Tarea · 3 Ajuste` o `1 Tema · 2 Chat`), píldoras flotantes redondeadas sin tarjetas pesadas ni bloques rígidos, y acento de marca (`--accent-fill` / `--accent-text`) reservado a la ruta principal, el paso activo y el botón de envío/confirmación.
- **STORY:** El usuario abre Coach IA, elige en un toque entre "Consultar sobre tareas" (con contador de tareas activas) o "Consultas generales"; en tareas avanza de Tema → Tarea → Ajuste inline (y el deep-link con `aiTaskRuleTarget` entra directo a Paso 3), mientras que en Consultas generales aparece recién el compositor inferior de texto + voz (`VoiceOrb`) con sugerencias contextuales.
- **FIRST VIEWPORT:** Cabecera unificada de una sola fila (`Coach IA` + pill de ruta + cierre), riel discreto de pasos debajo del header, y escenario central limpio con ícono sutil, pregunta breve y dos píldoras flotantes centradas sin barra de escritura inferior.
- **FORM:** Guía de 3 pasos con píldoras flotantes (`guided-three-step-pills`, candidato #3, dealt), `seed:7fc253fa04962076`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
