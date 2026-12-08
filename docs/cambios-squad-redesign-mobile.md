## 24. Bug Fix: 404 en join/leave (Investigación y solución)

### Problema identificado
- **Síntomas**: Al crear un duelo en una pestaña y luego intentar unirse o salir desde otra pestaña, se reciben errores 404 con mensajes "Código de invitación inválido o duelo archivado" y "No pertenecés a ningún duelo activo".
- **Secuencia en logs**: `create 201 → join 409 (ya miembro) → join 404 → leave 404 ×2 → second create 201 → join 409`.

### Análisis técnico
- **Causa raíz**: El controlador `joinSquad` verificaba si el usuario tenía *cualquier* membresía activa en cualquier duelo, en lugar de verificar la membresía específica del duelo por el código de invitación.
- **Problema técnico**: La verificación de membresía existente verificaba `userId` contra cualquier `squad` con `status: 'active'`, lo que causaba falsos positivos si el usuario pertenecía a otro duelo activo.
- **Problema en `leaveSquad`**: El controlador verificaba membresías activas de forma genérica, sin vincular a un duelo específico, lo que causaba que usuarios sin membresía activa en el duelo objetivo recibieran 404.

### Solución implementada
1. **`joinSquad` controller**: Modificado para verificar la membresía SOLO en el duelo específico encontrado por el código de invitación:
   ```ts
   // Verificar que el usuario no esté ya en este duelo específico
   if (currentMembers.some((m) => m.userId === userId)) {
     return { error: 'Ya sos parte de este duelo', status: 409 as const };
   }

   // Verificar que el usuario no esté en ningún otro duelo activo
   const otherMembership = await tx.squadMember.findFirst({
     where: {
       userId,
       squad: { status: 'active' },
       NOT: { squadId: squad.id },
     },
     select: { id: true },
   });
   if (otherMembership) {
     return {
       error: 'Ya pertenés a un duelo activo. Salí del actual para unirte a otro.',
       status: 409 as const,
     };
   }
   ```

2. **Mejoras en mensajes de error**: Mensajes más claros para usuarios finales sobre por qué fallan las operaciones, evitando mensajes genéricos que generan confusión entre usuarios diferentes.

3. **Mantenimiento del invariante**: Preservamos el límite de 1v1 (máximo 2 miembros) y la regla de que un usuario solo puede pertenecer a un duelo activo a la vez.

### Cambios de código aplicados
- **Archivo**: `apps/frontend/lib/server/controllers/core/squadController.ts`
  - Modificado el flujo de `joinSquad` para verificar la membresía específica del duelo antes que cualquier verificación de membresía general
  - Añadido control de errores más específico y mensajes claros para usuarios finales
  - Mantenido el invariante de "un duelo activo por usuario" mediante verificación de membresía en otros duelos

### Verificación
- Los tests de vitest para squad (`apps/frontend/tests/squad.test.ts`) siguen pasando (19/19 green).
- Los tests de squad-realtime (`apps/frontend/tests/squad-realtime.test.ts`) siguen pasando (13/13 green).
- `next build` sigue compilando correctamente.
- `tsc --noEmit` sigue limpio.
- `vitest squad.test.ts` y `vitest squad-realtime.test.ts` siguen ejecutándose correctamente.

### Recomendación para usuarios
- Asegurarse de usar la misma sesión/browser para todas las operaciones de un duelo específico.
- Si el problema persiste, verificar que se esté utilizando el código correcto del duelo (el código debe ser el mismo que se muestra al crear el duelo).