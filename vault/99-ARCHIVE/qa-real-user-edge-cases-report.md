# Reporte QA de Uso Real, Perfiles Mixtos y Edge Cases Extremos

**Fecha de ejecución:** 2026-12-02  
**Entorno probado:** `http://localhost:3000` (Next.js App Router, Neon Core & Health DBs, Upstash Redis)  
**Metodología:** Pruebas exploratorias y destructivas en navegador real aislado mediante `browser-use` (contextos incógnito CDP independientes con limpieza automática de cuentas QA vía `DELETE /api/users/account`) combinando criterios de `dogfood`, `break-ui`, `exploratory-testing` y `ux-audit`.

---

## 1. Perfiles y Matriz Probada

### Perfiles de usuario simulados
1. **Visitante / Usuario no autenticado:** Acceso directo a rutas públicas (`/`, `/login`, `/register`, `/legal`), redirección de rutas protegidas (`/dashboard` → `/login`), ruta inexistente (`/ruta-inexistente-qa`), envíos vacíos y credenciales inválidas.
2. **Perfil 1 — Uso Cotidiano Primerizo (*"Lucía Fernández"*):**
   - Registro real por UI (`/register`), recorrido completo por los 7 pasos de `/onboarding` (bienvenida, edad, altura, peso actual, peso ideal, misiones opcionales y selección de plan `Medium`).
   - Revisión en móvil (`390×844` y `320×568`) de estados iniciales vacíos en `/dashboard`, `/nutrition`, `/fitness` (incluyendo sesión en vivo con `LiveWorkoutOverlay` y recarga de página en medio del entrenamiento confirmando recuperación), `/calendar` (`DayDetailsSheet`), `/settings` (cambio Oscuro ↔ Claro), `/profile` (solo lectura) y `/ruta-inexistente-qa`.
3. **Perfil 2 — Usuario Extremo y de Alta Frecuencia (*"Aleksandra Wiśniewska-Kowalczyk 🏋️‍♀️"*):**
   - Nombre largo con diacríticos + emoji, correo corporativo largo, plan `Custom` con **14 objetivos simultáneos** (`daily`, `weekly`, `monthly`), incluyendo:
     - Cadenas sin espacios de >80 caracteres (`Objetivo_extremo_sin_espacios_para_probar_break_word_en_contenedores_estrechos_de_320px`).
     - Inyección literal de HTML/XSS (`<img src=x onerror=alert(1)>`, `<script>bad</script>`) para verificar escape seguro en React.
     - Objetivos con meta `1` y unidades contables (`1 sesiones`, `1 págs`, `1 días`, `1 controles`) y decimales (`3.5 L`).
   - **15 comidas en un mismo día** (`1 kcal` hasta `9.999 kcal`, además de prueba explícita `0 kcal` → `400` controlado en API), **8 entrenamientos en un día** (`gym`, `outdoor`, `home`, duración `1–75 min`), y **4 misiones secundarias activas**.
   - Pruebas de estrés interactivo: spam-click en toggles, doble clic rápido en botones Submit (`LogMealModal`, `LogWorkoutModal`), decimales con coma (`12,5`), valores negativos/extremos, recargas intermedias y observación de `console.error`, `unhandledrejection` y errores HTTP `>= 400`.

### Matriz de vistas, viewports y temas auditados
| Ruta / Flujo | `320×568` (SE) | `390×844` (Móvil) | `1280×800` (Desktop) | Modos |
| :--- | :---: | :---: | :---: | :---: |
| `/`, `/login`, `/register`, `/legal` | ✓ | ✓ | ✓ | N/A (Auth/Público) |
| `/onboarding` (pasos 1–7) | ✓ | ✓ | — | Oscuro |
| `/dashboard` + modales (`Misiones`, `Compartir`) | ✓ | ✓ | ✓ | Oscuro y Claro |
| `/nutrition` + `LogMealModal` + `FoodPhotoGrid` | ✓ | ✓ | ✓ | Oscuro y Claro |
| `/fitness` + `LogWorkoutModal` + `LiveWorkoutOverlay` | ✓ | ✓ | ✓ | Oscuro y Claro |
| `/calendar` + `DayDetailsSheet` | ✓ | ✓ | ✓ | Oscuro y Claro |
| `/settings` (Oscuro ↔ Claro) | ✓ | ✓ | ✓ | Oscuro y Claro |
| `/ruta-inexistente-qa` (404 autenticado) | ✓ | ✓ | — | Oscuro |
| `/profile` *(observación solo lectura)* | ✓ | ✓ | — | Oscuro y Claro |

---

## 2. Hallazgos Confirmados, Soluciones y Re-verificación

| ID | Severidad | Área / Viewport | Problema detectado | Causa raíz | Solución aplicada | Estado |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **QA-01** | **Alta** | `/dashboard` (`320×568`, `390×844`, `1280×800`) | Títulos/descripciones con cadenas continuas largas rompían el layout horizontal (`sw: 1377` en `1280px` y zoom móvil a `vw: 783`). | Faltaba `min-w-0` en el contenedor `motion.div` de [`Layout.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/Layout.tsx#L351) y `[overflow-wrap:anywhere]` en títulos/descripciones de metas diarias/periódicas en [`dashboard/page.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/dashboard/page.tsx#L314-L322) y [`DayDetailsSheet.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/calendar/DayDetailsSheet.tsx#L342). | Se agregó `min-w-0` al wrapper de contenido y `[overflow-wrap:anywhere]` a metas y tareas en dashboard y calendario. | **Resuelto y re-verificado** (`vw: 320/390/1280`, `hOverflow: false`) |
| **QA-02** | **Alta** | `/nutrition` (`320×568`) | La tira de miniaturas [`FoodPhotoGrid`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/FoodPhotoGrid.tsx#L29-L81) desbordaba el borde derecho (`right: 375 > vw: 320`) al tener 5+ comidas + insignia `+10`. | 5 círculos fijos de `68px` + badge `+10` de `68px` sumaban ~338px sin wrap ni escalado bajo `375px`. | Responsive scaling bajo `375px` (`max-[374px]:!h-12 max-[374px]:!w-12` y badge `54px`) + `flex-wrap max-w-full gap-y-2`, manteniendo intacto el diseño en `375px+`. | **Resuelto y re-verificado** (`sw: 320`, `overflowEls: []`) |
| **QA-03** | **Alta** | `/ruta-inexistente-qa` (autenticado) | Al visitar una ruta inexistente con sesión iniciada se mostraba el 404 crudo en inglés de Next.js (`"404 This page could not be found."`) sin botón de retorno. | No existía `app/not-found.tsx` personalizado. | Creado [`apps/frontend/app/not-found.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/app/not-found.tsx) en español con diseño consistente y CTA `"Ir al inicio"` → `/dashboard`. | **Resuelto y re-verificado** en `320×568` y `390×844` (`hOverflow: false`) |
| **QA-04** | **Alta** | [`LogWorkoutModal.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/LogWorkoutModal.tsx#L183) | Doble clic rápido al guardar podía disparar múltiples `POST /api/workouts`; decimales con coma (`"5,5"`) fallaban silenciosamente (`Number("5,5") -> NaN`); negativos se ignoraban y `onSaved()` se ejecutaba antes del request. | Faltaba lock síncrono (`isSubmittingRef`), normalización de coma decimal y validación de rango antes de cerrar el modal. | Añadido `isSubmittingRef`, helper de parsing con soporte `,`→`.`, validación explícita (`caloriesBurned` `1..15.000`, `distanceKm` `0.1..500`), y `onSaved()` dentro de `.then()`. | **Resuelto y re-verificado** (`postCalls: 1` ante doble clic rápido) |
| **QA-05** | **Media** | [`LogMealModal.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/LogMealModal.tsx#L279-L324) y [`EditMealModal.tsx`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/components/EditMealModal.tsx#L183-L234) | `EditMealModal` carecía de guard contra doble envío en guardar/eliminar; ambos modales permitían enviar macros `> 2000g` o calorías `> 25000` cerrando en optimista antes del `400` del backend. | Faltaba `isSubmittingRef` en `EditMealModal`, atributos `max="2000"` y validación previa de cotas/comas. | Agregado `isSubmittingRef` en `EditMealModal`, soporte de coma decimal y validación/clamping `1..25.000 kcal` y `0..2.000 g`. | **Resuelto** + cubierto en tests y typecheck |
| **QA-06** | **Media** | [`useQuestStore.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/store/useQuestStore.ts#L729-L785) | Clics rápidos consecutivos sobre una tarea de SideQuest enviaban múltiples `PATCH` sin serializar, exponiendo a sobrescritura fuera de orden o rollback a snapshot obsoleto. | A diferencia de `useChallengeStore.goalSyncQueue`, `toggleTask` no coalescía peticiones por clave `${questId}:${taskId}:${targetDateStr}`. | Implementada cola de coalescencia `questTaskSyncQueue` (limpia también en `reset()`) para enviar siempre el último valor objetivo sin carreras ni rollbacks viejos. | **Resuelto + Test unitario Vitest** (`2/2` pasando) |
| **QA-07** | **Media** | [`goalInference.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/lib/utils/goalInference.ts#L403-L445) / `/dashboard` | Metas con objetivo `1` mostraban textos agramaticales como `"1 / 1 sesiones"`, `"1 / 1 días"`, `"1 / 1 págs"` y `"1 / 1 controles"`. | `formatMetricReadout` concatenaba `targetUnit` en crudo sin singularizar cuando `targetValue === 1`. | Exportado `formatMetricUnitForAmount` y aplicado en `formatMetricReadout` para singularizar unidades contables regulares en `1` manteniendo abreviaturas (`L`, `km`, `min`). | **Resuelto y re-verificado** (`"1 / 1 sesión"`, `"1 / 1 día"`, `"1 / 1 pág"`, `"1 / 1 control"`) |

### Comprobaciones adicionales verificadas sin errores
- **Escape seguro XSS:** El título `<img src=x onerror=alert(1)>` se renderizó como texto literal (`hasInjectedImg: 0`, `bodyHasLiteralText: true`).
- **Toast `StackedToaster` (`"Cerrar notificación"`):** El reporte inicial en `clippedEls` provenía del pseudo-elemento `before:-inset-2` usado como hitbox táctil expandido, no de recorte visual real.
- **Reproducción de regla en `/onboarding` (`overflowEls`):** Las marcas de la regla (`-70..`) viven dentro del contenedor con `overflow-hidden` de la regla interactiva (`sw === vw`, sin desbordamiento real de página).
- **Observación de solo lectura sobre `/profile`:** Auditado en `320×568` y `390×844` sin errores de consola ni `hOverflow` (`sw === vw`); no se modificó ningún archivo del módulo `/profile` por respetar los cambios previos en curso del usuario.

---

## 3. Verificación Automatizada Final

- **Suite unitaria y de regresión (`apps/frontend`):**
  - `npx vitest run --exclude tests/phase2-4-vercel-routes-integration.test.ts` → **35/35 archivos, 244/244 tests aprobados** (incluyendo el nuevo [`apps/frontend/tests/real-user-edge-cases.test.ts`](file:///home/facuud2/Proyectos/75-days-v2/apps/frontend/tests/real-user-edge-cases.test.ts)).
  - Nota de transparencia: en la ejecución paralela previa (`npx vitest run`), la suite de integración remota `tests/phase2-4-vercel-routes-integration.test.ts` aprobó 4/5 tests y falló el test #5 (`Health routes: Meals, Workouts, CustomFoods & /api/sync/[date]`) por timeout de `20000ms` debido a latencia de red hacia Neon Health DB (~10 consultas secuenciales); no se relajaron timeouts de suites preexistentes.
- **Verificación de tipos (`apps/frontend`):** `npx tsc --noEmit` → **exit `0`**.
- **Limpieza:** Todas las cuentas temporales QA fueron eliminadas (`DELETE /api/users/account` → `200`), los contextos incógnito CDP fueron cerrados y se envió feedback a `browser-use`.
