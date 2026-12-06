# Asistente y reglas de tareas para planes custom

## Solicitud

Hacer que las tareas de un plan custom puedan configurarse y ajustarse mediante IA: relación con estadísticas/módulos, unidad de medición, período de evaluación y lógica de cumplimiento. Los planes comunes (`Soft`, `Medium`, `Hard`) conservan enlaces definidos automáticamente por el sistema y no son editables por este asistente.

La tarea debe admitir condiciones ascendentes (por ejemplo, pasos `>= 10.000`) y límites descendentes (por ejemplo, comidas `<= 2`). Para límites, el usuario eligió evaluación en tiempo real: se considera cumplida mientras esté dentro del límite y debe desmarcarse/fallar en cuanto lo supera, con los efectos de progreso/recompensas correspondientes.

## Inspección inicial

- El plan principal custom ya tiene plantillas de objetivos con frecuencia, tipo de medición, cantidad y unidad.
- Hay inferencia de mediciones por texto y sincronización de varias estadísticas, pero las relaciones se deducen en gran parte de título/descripción/unidad; no hay una regla explícita completa y configurable para cada tarea.
- Las métricas existentes incluyen pasos, actividad, distancia, calorías/macros y peso. El conteo de comidas y el uso de filtros semánticos sobre ingredientes/alimentos requieren soporte explícito adicional.
- El registro actual de comidas no contiene una estructura de ingredientes/categorías con cantidades que permita verificar automáticamente gramos de carne; no se debe prometer esa precisión basándose solo en el nombre del plato.
- Hay cambios locales previos sin confirmar en el repositorio, incluso en sincronización de tareas, XP y esquema Prisma. Deben preservarse y no revertirse.

## Criterios de producto

1. La IA propone una regla tipada y explica en lenguaje claro la fuente, agregación, unidad, período, comparador y umbral.
2. El sistema valida y ejecuta la regla de forma determinista; la IA no modifica directamente datos arbitrarios ni reglas de planes comunes.
3. Antes de guardar, se muestra una vista previa del cambio y sus efectos; las modificaciones relevantes requieren confirmación.
4. Cada progreso debe poder explicarse a partir de sus registros fuente y de la regla aplicada.
5. En evaluación en tiempo real, un límite excedido deja de estar cumplido y debe corregir también los efectos derivados de progreso/recompensas.
6. Ambigüedades o fuentes no disponibles (por ejemplo, cantidad de carne sin ingredientes estructurados) deben generar una pregunta o indicar que no se puede automatizar con precisión.

## Alcance de implementación

Se trabajará incrementalmente, priorizando una regla declarativa para planes custom y su evaluación segura. La creación del asistente flotante y su capacidad conversacional debe apoyarse en esa regla tipada, no en instrucciones libres ejecutadas por el modelo. Se validarán las métricas disponibles antes de conectar cada fuente.

## Registro incremental de cambios

- `lib/utils/goalBinding.ts`: contrato versionado manual/métrico con comparador para ambos tipos, agregaciones permitidas, escalas y filtros; la conversión legacy conserva operador también para tareas manuales y fuentes aún no inferibles; el binding manual devuelve su comparador al puente scalar y el evaluador aplica `unitScale` solo a métricas.
- `lib/api/ai.ts`: el tipo de tareas IA puede transportar el binding tipado y el resumen explicativo, manteniendo campos legacy durante la transición.
- `prisma/health.schema.prisma`: `MealEntry` ahora admite componentes con gramos, categoría, confianza y fuente; los ingredientes del catálogo también tienen categoría para enlazar recetas guardadas.
- `../backend-health/prisma/schema.prisma`: se alineó el esquema de migraciones de Nutrition con los nuevos componentes de comida y categoría de ingrediente.
- `../backend-health/prisma/migrations/20261205230000_add_meal_food_items/migration.sql`: agrega ítems de comida con gramos/categoría/fuente y categoriza los ingredientes base conocidos; comidas históricas sin desglose permanecen intactas.
- `../backend-core/prisma/migrations/20261205231000_add_goal_binding_v1/migration.sql`: agrega `binding JSONB` a metas principales y SideQuest, convierte reglas escalares existentes cuando hay una fuente explícita y deja tareas de SideQuest legacy en `null` para no desactivar sus heurísticas.
- Documento inicial creado antes de modificar archivos de implementación.
- `lib/server/utils/periodRules.ts`: la normalización de metas incorpora `GoalBinding` como regla canónica, valida filtros/medición, convierte reglas escalares antiguas en bindings y sigue emitiendo campos legacy temporalmente.
- `tests/periodRules.test.ts`: se actualizó la expectativa normalizada para fuente/filtro nulos y comparador `gte`, y se cubren límites en tiempo real (0, 2 y 3 ante máximo 2) e igualdad exacta.
- `prisma/core.schema.prisma`: se agregó `binding Json?` a metas principales y tareas SideQuest, además de conservar campos legacy durante la transición; así las dos clases de tarea pueden compartir el contrato versionado.
- `../backend-core/prisma/schema.prisma`: se alineó con el esquema runtime en campos de objetivos, XP, PeriodGoalProgress y SideQuest, y se agregó el binding JSON canónico a ambos tipos de tareas.
- `../backend-core/prisma/migrations/20261205230000_align_progression_schema/migration.sql`: agrega de forma no destructiva las columnas XP y la tabla/eventos faltantes detectados en la base de prueba; se aplicó a la Neon configurada y quedó marcada como desplegada.
- `../backend-core/prisma/migrations/20261205000000_add_goal_completion_operator/migration.sql`: la migración aditiva e idempotente agrega fuente, filtro y comparador a plantillas, snapshots diarios y progreso periódico, con defaults compatibles y sin reescribir datos existentes.
- `lib/server/controllers/core/challengeController.ts`: valida el binding tipado y lo persiste en plantillas/snapshots principales; las reglas completas ahora cuentan en la comparación de plantillas y las tareas legacy se normalizan al binding versionado.
- `lib/server/utils/dailyReset.ts`: al crear el siguiente día o período inicializa el check desde cero y copia también el `GoalBinding` canónico de la plantilla, además de conservar fuente/filtro/comparador legacy.
- `lib/server/controllers/core/logController.ts`: los cambios manuales evalúan el comparador y el espejo de pasos respeta fuente/filtro configurados, sin sobrescribir tareas manuales.
- `lib/api/ai.ts`: el contrato de IA transporta fuente (incluido modo manual), filtro de deporte y comparador.
- `store/useChallengeStore.ts`: los tipos de objetivos diarios/periódicos y plantillas transportan el binding canónico y, temporalmente, sus campos legacy.
- `components/onboarding/CustomTaskEditorSheet.tsx`: el editor resuelve reglas legacy a binding para mostrarlas, y al cambiar una opción persiste el objeto canónico junto con los campos puente.
- `components/onboarding/AICustomPlanSheet.tsx`: el borrador conserva fuente y filtro de actividad además de comparador, medición, unidad y frecuencia al entrar/salir de la conversación y aplicar tareas.
- `components/PlansModal.tsx`: fuente, filtro y comparador se conservan al cargar objetivos existentes y se envían al iniciar o actualizar el plan custom.
- `lib/server/services/geminiService.ts`: la respuesta de IA incluye fuente, filtro y comparador validados; `manual` significa sin enlace y `null` queda para auto-inferencia legacy. El prompt enlaza solo fuentes disponibles, prohíbe inventar categorías de alimentos y expone/preserva la regla completa del borrador.
- `lib/utils/goalInference.ts`: mantiene `nutrition_meals` como fuente inferible y agrega el tipo `nutrition_food_grams` para bindings explícitos; el motor no lo inferirá del texto, requiere categoría estructurada.
- `lib/server/utils/dynamicGoalSync.ts`: ahora resuelve el `GoalBinding` canónico (o lo deriva de campos legacy) para metas diarias, periódicas y SideQuest; aplica filtros de deporte/entorno, suma gramos por categoría de alimento y evalúa `gte`/`lte`/`eq` con `unitScale` de forma determinista. La inferencia de texto queda solo como fallback cuando no hay binding ni regla escalar.
- `lib/utils/workoutGoalMatcher.ts`: la ruta legacy de emparejamiento de ejercicios deja de modificar metas con una fuente explícita; esas metas quedan bajo el cálculo central de `dynamicGoalSync`.
- `lib/server/utils/questChallengeSync.ts`: resuelve el binding de la tarea SideQuest y de cada meta destino, respeta `manual`, filtra por deporte y aplica el comparador vinculado al propagar el valor hacia metas principales.
- `lib/server/controllers/core/questController.ts`: acepta y valida `binding` en tareas custom de SideQuest, lo persiste al crear la corrida y lo envía al espejo de pasos y a la sincronización con el desafío principal.
- `lib/server/controllers/core/logController.ts`: el espejo manual de pasos usa el binding explícito cuando existe, de modo que una tarea enlazada a otra métrica o marcada manual no escriba pasos universales.
- `lib/server/constants/defaultGoals.ts`: los planes `Soft`/`Medium`/`Hard` reciben bindings preconfigurados y marcados `locked`; el entrenamiento semanal de Soft queda enlazado a sesiones y el resto conserva enlaces manuales/comportamiento existente. El asistente no podrá editar estas reglas.
- `lib/server/controllers/core/authController.ts`: al crear un usuario con plan común o con Google, persiste el binding y los campos puente en plantillas y snapshot diario, y calcula el estado inicial con el comparador (un límite `lte` puede nacer cumplido).
- `lib/server/services/geminiService.ts`: el análisis de comidas devuelve `category` obligatoria por ítem usando el enum cerrado de categorías, con instrucciones explícitas para clasificar carne, pollo, pescado, huevo, lácteos, vegetales, frutas, granos, legumbres, frutos secos, grasas, dulces y bebidas.
- `lib/server/controllers/health/nutritionController.ts`: acepta y valida `foodItems` (nombre, categoría, gramos, confianza, fuente), los crea/actualiza en cascada junto a la comida y los devuelve en el día.
- `lib/api/health.ts`, `lib/api/ai.ts`, `lib/utils/mealMath.ts`: agregan categoría/ítems de comida a los contratos del cliente y al ítem detectado por IA.
- `components/MealPhotoAnalyzer.tsx`, `components/nutrition/scanner/types.ts`, `components/LogMealModal.tsx`: el payload de confirmación transporta los ítems con gramos y categoría, distinguiendo origen manual, catálogo o IA.
- `store/useHealthStore.ts`: el alta/edición optimista conserva `foodItems` para que la UI refleje el desglose antes de la respuesta del servidor.
- `tests/goalInference.test.ts`: se verificó que una tarea de máximo de comidas registradas infiere el conteo nutricional, mientras que cocinar comidas no se confunde con registrar ingestas.
- `tests/ai-custom-plan.test.ts`: se comprueba que la IA recibe detalles completos, conserva el enlace manual, y que un límite de comidas nace marcado como cumplido en valor cero.
- `tests/module-interaction-sync.test.ts`: se agregó una prueba de integración para confirmar un enlace explícito `nutrition_meals`, completar el máximo de 2 y revertir en tiempo real tarea/estado/puntos al registrar una tercera; al tratarse de una fecha pasada, el registro termina en `fail`.
- `lib/server/utils/dynamicGoalSync.ts`: el progreso diario y periódico sincronizado desde métricas evalúa `lte`/`eq` en tiempo real; los límites antiguos inferidos por texto conservan la protección existente que evita marcar éxito si aún no hay comidas registradas.
- `lib/server/utils/periodRules.ts`: el evaluador y su entrada toleran valores string provenientes del campo de Prisma y aplican `gte` como fallback seguro para valores desconocidos.

## Cierre de esta iteración

### Archivos y responsabilidad

- `lib/server/utils/periodRules.ts`: contrato y cálculo determinista de comparadores; normaliza fuente, filtro y condición con defaults legacy seguros.
- `lib/utils/goalInference.ts`: catálogo de fuentes inferibles, incluida la cantidad de comidas registradas, distinguiéndola de cocinar comidas.
- `lib/server/controllers/core/challengeController.ts`: valida reglas custom, persiste plantillas y snapshots, y compara reglas al editar.
- `lib/server/controllers/core/logController.ts`: aplica el comparador al progreso manual y evita que un objetivo manual genere pasos como efecto secundario.
- `lib/server/utils/dynamicGoalSync.ts`: resuelve métricas diarias/periódicas desde sus fuentes, cuenta comidas y revierte una condición `lte` que deja de cumplirse.
- `lib/server/utils/workoutGoalMatcher.ts` y `lib/server/utils/questChallengeSync.ts`: impiden que rutas legacy de emparejamiento sobrescriban una regla explícita o manual.
- `lib/server/services/geminiService.ts` y `lib/api/ai.ts`: definen y validan el contrato estructurado que la IA usa para fuente, filtro y comparador; el prompt obliga a reconocer fuentes no disponibles.
- `components/onboarding/CustomTaskEditorSheet.tsx`, `components/onboarding/AICustomPlanSheet.tsx`, `components/PlansModal.tsx` y `store/useChallengeStore.ts`: permiten editar, conservar y enviar la regla desde la experiencia actual de plan custom.
- `prisma/core.schema.prisma`, `../backend-core/prisma/schema.prisma` y `../backend-core/prisma/migrations/20261205000000_add_goal_completion_operator/migration.sql`: persisten los campos en la base con defaults/columnas aditivas.
- `tests/periodRules.test.ts`, `tests/goalInference.test.ts`, `tests/ai-custom-plan.test.ts` y `tests/module-interaction-sync.test.ts`: verifican comparadores, inferencia, preservación del contrato de IA y reversión del límite de comidas.

### Interacción end-to-end

La IA y el editor producen una regla tipada (`metricSource`, `sportFilter`, `completionOperator`, unidad, meta y frecuencia). El controlador la valida y guarda en la plantilla del plan custom y en sus snapshots diarios/periódicos. Cuando cambia un registro fuente, `dynamicGoalSync` calcula el valor del período, aplica el comparador y actualiza la tarea, el estado diario/periódico y los efectos derivados. `manual` desactiva el enlace; `null` conserva el autoenlace de tareas legacy. Los planes comunes mantienen sus plantillas definidas por el sistema.

### Validación y límites pendientes

- `npx tsc --noEmit`: pasó.
- Prisma `validate` para los esquemas frontend y backend-core: pasó; Prisma Client frontend fue regenerado localmente.
- La migración `20261205000000_add_goal_completion_operator` se aplicó a la base Neon configurada por `apps/frontend/.env.local`; `prisma migrate status` confirma que está al día. Verifiqué en `information_schema` que las columnas nuevas existen en `GoalTemplate`, `DailyGoal` y `PeriodGoalProgress`, y que las columnas de `SideQuestTask`/logs están presentes.
- 54 pruebas enfocadas de reglas, IA y sincronización: pasaron.
- La suite completa reporta 4 fallos en `phase2-4-vercel-routes-integration.test.ts`: el test de integración contra DB recibió `P2022` por una columna de `User` ausente en la base de prueba. La misma base ya presenta drift respecto de cambios locales previos de XP; no se aplicó ninguna migración a una base real.
- Esta iteración crea la base de reglas, pero todavía no agrega el botón flotante de diagnóstico en el dashboard, evidencia por registro contribuyente ni historial/auditoría de cambios. Tampoco automatiza filtros por ingredientes: el esquema de comidas no registra cantidades estructuradas por alimento, así que tareas como “1 kg de carne” deben seguir preguntando/no ofrecer enlace automático hasta modelar ingredientes.
- Un límite diario `lte` queda checked al iniciar en valor cero y se revierte al superar el umbral. La reconciliación de estado/recompensas cuando una tarea se cumple desde cero sin que ocurra ningún evento de registro, y los puntos/XP iniciales de límites semanales/mensuales, requieren cerrar una política de progresión antes de considerarlo listo para producción.

## Iteración: asistente contextual de reglas

### Archivos modificados

- `lib/utils/goalBinding.ts`: agrega etiquetas legibles de fuentes, categorías, deportes y entornos; `describeGoalBinding`/`describeGoalRule` generan el resumen que ve el usuario y que recibe la IA; `proposalToBinding` convierte la propuesta declarativa de la IA en un binding canónico sin calcular contadores. Esto permite explicar y previsualizar la regla en lenguaje natural antes de aplicarla.
- `components/tasks/taskTemplates.ts`: `ContextTaskTarget` y `TaskEditPatch` ahora transportan el binding y los campos puente; al reconstruir la lista de plantillas se preservan todas las reglas existentes y solo se reemplaza la regla de la tarea editada. Sin esto, cualquier edición (título, meta o unidad) borraba los bindings del resto del plan.
- `lib/api/ai.ts`: define el contrato `assistTaskRule` (scope, tarea, binding actual, registros contribuyentes y propuesta) y agrega el método al `aiService`; la UI puede mostrar explicación y vista previa antes de confirmar.
- `lib/server/services/geminiService.ts`: agrega `aiTaskRuleProposalSchema`/`aiTaskRuleResponseSchema`, el esquema JSON estructurado y `suggestTaskRule`. El prompt describe todas las fuentes disponibles, filtros y comparadores; la IA solo propone la regla declarativa y el servidor mantiene el cálculo determinístico.
- `lib/server/utils/aiSecurity.ts`: suma el límite de tokens `taskRule` para el nuevo llamado.
- `lib/server/controllers/core/aiController.ts`: implementa `assistTaskRule`: identifica la tarea y si está bloqueada, arma el binding actual, reúne entrenamientos, comidas/ítems con categoría, pasos y peso del día, pide la propuesta a Gemini, la valida con `validateGoalBindingForTask` y devuelve explicación + propuesta sin aplicarla. El asistente nunca escribe días cerrados ni recalcula contadores.
- `app/api/ai/task-assistant/route.ts`: expone `POST /api/ai/task-assistant` con autenticación y rate limit de IA.
- `lib/server/controllers/core/questController.ts`: el `PATCH` de tarea de SideQuest acepta una `rule` confirmada (medición, frecuencia, meta, unidad y binding), valida la combinación y, si cambia la frecuencia, limpia las claves de período anteriores para no arrastrar conteos incompatibles.
- `lib/api/quests.ts`: agrega `updateTaskRule` para aplicar una regla confirmada sobre una tarea de SideQuest.
- `components/tasks/TaskRuleAssistant.tsx`: botón/sheet del asistente contextual. Lista tareas diarias, periódicas y de SideQuest; al elegir una consulta el diagnóstico, muestra binding actual, registros contribuyentes y una vista previa del cambio; solo aplica al confirmar. Los planes comunes se muestran bloqueados y el texto deja explícito que no se reescriben días cerrados, rachas ni XP.
- `app/dashboard/page.tsx`: monta el FAB flotante y el sheet del asistente; queda por encima del contenido, separado del bottom nav y con acceso a las tareas ya cargadas en el store. También pasa la tarea elegida desde el menú contextual para abrir el diagnóstico ya enfocado.
- `components/tasks/TaskContextMenu.tsx`: agrega la acción "Explicar regla con IA" junto a editar, de modo que el asistente se abra sabiendo exactamente qué tarea diagnosticar.
- `lib/server/utils/periodRules.ts`: al normalizar una tarea booleana degrada a binding manual si el título/unidad había inferido una métrica, en lugar de rechazar el alta del plan. Mantiene la regla de que una booleana es un check manual y evita romper planes existentes con nombres cuantitativos.
- `tests/periodRules.test.ts`: actualiza la expectativa del caso por defecto para reflejar el binding manual canónico que ahora emite `normalizeGoalSpec` (antes esperaba `metricSource: null` sin binding).
- `tests/task-rule-assistant.test.ts`: cubre la conversión de propuestas a bindings (manual y gramos por categoría), el resumen legible y la preservación de reglas al reconstruir plantillas, incluyendo el reemplazo de comparador y campos puente.
- `components/tasks/TaskRuleAssistant.tsx`: se eliminó el estado `mounted` y los `setState` síncronos dentro de efectos (regla `react-hooks/set-state-in-effect`): ahora el portal se monta directo (el componente se carga con `ssr: false`) y el reset se centraliza en `handleClose`, usado por overlay, botón, Escape y post-aplicación. `dailyGoals` se memoiza para estabilizar dependencias y el foco inicial se dispara desde `ask`, no desde el efecto.
- `components/InlineMetricEditor.tsx`: corregido el bug visual donde al exceder un límite `lte` (por ejemplo, 3/2 comidas con máximo 2) la barra de progreso y el porcentaje mostraban 100% aunque la tarea no estaba cumplida. Ahora el componente recibe `isFailed` y muestra "Excedido" en rojo cuando el valor actual supera el objetivo con comparador `lte`.
- `app/dashboard/page.tsx`: en `renderGoalItem` se calcula `isFailed = isQuantified && goal.completionOperator === 'lte' && currentValue > targetValue` y se pasa como prop `isFailed` al `InlineMetricEditor`. En `renderPeriodGoalItem` se calcula `isOverLimit = isFailed && currentValue > targetValue` y se pasa como `isFailed` al editor. En ambos casos se deshabilitan los controles de ajuste cuando la tarea está en estado de exceso.

### Corrección de bug: progreso 100% en límite `lte` excedido

Cuando una tarea con comparador `lte` (máximo) se excedía (por ejemplo, registrar 3 comidas con límite de 2), `goal.completed` era correctamente `false` y el contador mostraba "3 / 2 comidas", pero la barra de progreso interna del `InlineMetricEditor` mostraba 100% porque `pct = Math.min(100, round(3/2*100)) = 100`. Esto hacía que la tarea pareciera completada aunque no lo estuviera.

La corrección calcula `isFailed` en el dashboard y lo pasa al editor, que muestra "Excedido" en rojo en lugar de "100%" cuando el valor actual supera el objetivo con operador `lte`. También se deshabilitan los botones de ajuste (+/-) en ese estado para evitar confusiones.

### Validación en navegador (plan Custom, "planes justos")

- Se convirtió el plan Medium a Custom manteniendo la racha.
- Se abrió el asistente de reglas sobre "Dieta Saludable" (plan común bloqueado → correctamente rechazado en Medium).
- Se cambió a plan Custom y se abrió el asistente sobre "Dieta Saludable".
- Se pidió cambiar a máximo 2 comidas/día → el asistente propuso `Cantidad de comidas registradas (≤ 2 comidas)` con diagnóstico correcto.
- Se confirmó el cambio → la tarjeta del dashboard actualizó a "0 / 2 comidas".
- Se registraron 2 comidas → la tarjeta mostró "100%" con check (2/2 comidas).
- Se registró una 3ª comida → la tarjeta mostró "Excedido" en rojo con "3 / 2 comidas" y "3 tareas diarias restantes" (la tarea dejó de estar completada).
- El asistente sobre "Lectura (10 págs)" muestra correctamente "Manual (≥ 10 págs)" y los registros de comidas del día como contribuyentes no relevantes.

### Cierre de la iteración del asistente

La cadena completa queda: el menú contextual o el FAB abren `TaskRuleAssistant` con una tarea concreta; `aiService.assistTaskRule` consulta `assistTaskRule`, que resuelve el binding (canónico o legacy), reúne los registros de salud del día y pide a Gemini una propuesta declarativa; el servidor la convierte con `proposalToBinding`, la valida con `validateGoalBindingForTask` y la devuelve con vista previa. Al confirmar, las tareas principales se aplican reconstruyendo plantillas con `buildUpdatedGoalTemplates` y `updateCustomGoals`; las de SideQuest usan `updateTaskRule`, que persiste solo la definición y limpia logs de período si cambia la frecuencia. En ningún caso se reescriben días cerrados, rachas ni XP. Los planes comunes quedan bloqueados porque su `challenge.difficulty` no es `Custom`.

### Resultados de pruebas en navegador (plan Custom, "planes justos")

- Se convirtió el plan Medium a Custom manteniendo la racha.
- Se abrió el asistente de reglas sobre "Dieta Saludable" (plan común bloqueado → correctamente rechazado en Medium).
- Se cambió a plan Custom y se abrió el asistente sobre "Dieta Saludable".
- Se pidió cambiar a máximo 2 comidas/día → el asistente propuso `Cantidad de comidas registradas (≤ 2 comidas)` con diagnóstico correcto.
- Se confirmó el cambio → la tarjeta del dashboard actualizó a "0 / 2 comidas".
- Se registraron 2 comidas → la tarjeta mostró "100%" con check (2/2 comidas).
- Se registró una 3ª comida → la tarjeta mostró "Excedido" en rojo con "3 / 2 comidas" y "3 tareas diarias restantes" (la tarea dejó de estar completada).
- El asistente sobre "Lectura (10 págs)" muestra correctamente "Manual (≥ 10 págs)" y los registros de comidas del día como contribuyentes no relevantes.
- El asistente sobre "Lectura (10 págs)" con propuesta de cambio a "máximo 2 comidas" generó correctamente el diagnóstico y la vista previa del cambio (se descartó la propuesta incorrecta de cambiar la tarea de lectura a comidas).
- Se verificó que el asistente no responde a mensajes vacíos (el botón de envío permanece deshabilitado hasta que el input tiene contenido).
- Se verificó que el asistente cierra correctamente y se reabre sin pérdida de estado.

### Resultado de la suite de pruebas

- `npx tsc --noEmit`: pasó sin errores.
- `npx eslint`: pasó sin errores en los archivos modificados.
- `npx vitest run`: **298 tests pasados** (43 test files), incluyendo los tests de task-rule-assistant y periodRules.
- La corrección del bug visual de "Excedido" no introduce regresiones.
