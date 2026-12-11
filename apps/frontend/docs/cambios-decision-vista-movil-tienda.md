# Mesa de decisión — Vista móvil de Personalizar perfil y Tienda

## Solicitud
Evaluar alternativas para optimizar la vista móvil de `Personalizar perfil y Tienda`, con prioridad en eliminar el scroll horizontal de las categorías y conservar el acceso a las 7 secciones.

## Contexto observado
- La sheet actual presenta saldo, preview de perfil, navegación de categorías y catálogo en una sola columna.
- Las categorías se renderizan como chips en una fila con `overflow-x-auto`.
- En un viewport cercano a 390 px, la fila corta etiquetas como `Acabados` y obliga a desplazar horizontalmente.
- La navegación tiene siete categorías: Marcos, Temas, Colores, Acabados, Portadas, Títulos y Vitrina.
- La vista debe conservar el comportamiento existente de selección de categoría, preview, compra, equipamiento y scroll vertical del catálogo.

## Criterios de evaluación
| Criterio | Peso | Qué se evalúa |
| --- | ---: | --- |
| Comodidad móvil | 30% | Que no haya scroll X accidental y que los controles sean fáciles de tocar. |
| Orientación | 20% | Que la persona entienda dónde está y qué puede personalizar. |
| Acceso a categorías | 20% | Que las 7 categorías sigan siendo descubribles y alcanzables. |
| Espacio para catálogo | 15% | Cuánto contenido útil queda visible antes de desplazarse. |
| Compatibilidad con la implementación actual | 10% | Reutilización de estado, handlers y semántica existentes. |
| Escalabilidad | 5% | Cómo soporta etiquetas más largas, traducciones o nuevas categorías. |

## Alternativas evaluadas

### Opción A — Selector compacto de categoría (recomendada)
Reemplazar la fila de chips por un control de selección de ancho completo: icono de la categoría activa, nombre, contador opcional y chevron. Al tocarlo, se abre un menú/lista vertical con las 7 categorías; la opción activa queda marcada.

**Composición móvil:** saldo compacto → preview más bajo → selector de categoría → catálogo.

**Ventajas:** elimina completamente el scroll X; ocupa una sola línea; conserva la categoría activa siempre visible; escala bien a más categorías y etiquetas largas; libera espacio para productos.

**Riesgos:** las categorías no quedan todas visibles simultáneamente; requiere cuidar el menú para que no tape el contenido ni pierda foco.

**Puntuación:** comodidad 5/5 · orientación 4/5 · acceso 4/5 · catálogo 5/5 · compatibilidad 4/5 · escalabilidad 5/5.

### Opción B — Grilla de categorías 2 × 4
Mostrar las 7 categorías como botones en una grilla de dos columnas, con icono y etiqueta. La categoría activa usa el acento visual del producto.

**Ventajas:** elimina scroll X; hace visibles todas las categorías; muy fácil de descubrir; tolera etiquetas largas mejor que una fila.

**Riesgos:** suma aproximadamente 56–80 px de alto frente al selector; empuja el catálogo hacia abajo; la séptima categoría deja una celda irregular; puede sentirse como un segundo panel pesado dentro de la sheet.

**Puntuación:** comodidad 4/5 · orientación 5/5 · acceso 5/5 · catálogo 2/5 · compatibilidad 4/5 · escalabilidad 3/5.

### Opción C — Chips envueltos en dos líneas
Mantener el lenguaje actual, pero permitir `flex-wrap` y distribuir los chips en dos filas. El contenedor deja de tener `overflow-x-auto`.

**Ventajas:** cambio pequeño; todas las categorías quedan visibles; conserva la metáfora visual de chips y el código de interacción actual.

**Riesgos:** aumenta la altura de forma variable; el layout cambia según idioma y ancho; las etiquetas quedan visualmente densas; puede hacer que el catálogo empiece demasiado abajo; nuevas categorías rompen rápidamente el ritmo.

**Puntuación:** comodidad 3/5 · orientación 4/5 · acceso 5/5 · catálogo 3/5 · compatibilidad 5/5 · escalabilidad 2/5.

### Opción D — Navegación híbrida: 3 accesos + “Más”
Mostrar tres categorías prioritarias como botones compactos y agrupar las restantes dentro de un botón `Más`. La categoría activa siempre debe ocupar uno de los accesos visibles; si no, se muestra como activa en `Más`.

**Ventajas:** reduce altura; mantiene algunos accesos directos; evita scroll X; permite priorizar las categorías de uso más frecuente.

**Riesgos:** oculta parte de la arquitectura; exige definir prioridades; puede hacer que una categoría parezca menos importante; aumenta la lógica de navegación y el riesgo de confusión.

**Puntuación:** comodidad 4/5 · orientación 3/5 · acceso 3/5 · catálogo 5/5 · compatibilidad 3/5 · escalabilidad 4/5.

## Matriz ponderada
| Opción | Comodidad 30% | Orientación 20% | Acceso 20% | Catálogo 15% | Compatibilidad 10% | Escalabilidad 5% | Total / 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A — Selector compacto | 5 | 4 | 4 | 5 | 4 | 5 | **4.45** |
| B — Grilla 2 × 4 | 4 | 5 | 5 | 2 | 4 | 3 | **4.00** |
| C — Chips envueltos | 3 | 4 | 5 | 3 | 5 | 2 | **3.65** |
| D — Híbrida 3 + Más | 4 | 3 | 3 | 5 | 3 | 4 | **3.65** |

## Recomendación
Elegir **Opción A — Selector compacto de categoría**. Es la única que resuelve el problema raíz sin trasladar la incomodidad a una segunda fila ni sacrificar una porción importante del catálogo. La lista desplegada puede mostrar las 7 opciones con áreas táctiles amplias, iconos consistentes y una marca clara de selección.

Como ajuste complementario de la vista completa, conviene reducir ligeramente la altura del preview en móvil y convertir la barra de saldo en una composición más equilibrada: puntos como dato principal y nivel/plan como metadatos secundarios. No se recomienda rediseñar las cards de producto en esta ronda.

## Decisión pendiente
Confirmar una alternativa antes de implementar. Si se elige la recomendada, definir si el selector abre:
1. un popover anclado debajo del control, o
2. una mini hoja/modal con las categorías.

## Estado
- Mesa generada a partir de la captura proporcionada y de `components/profile/CustomizeProfileSheet.tsx`.
- Se eligió la Opción A: selector compacto de categoría.
- La implementación usará un menú desplegable anclado debajo del selector, evitando una segunda modal y manteniendo el foco dentro de la sheet principal.
- Se inició la modificación de producción en `components/profile/CustomizeProfileSheet.tsx` agregando el icono de expansión y el estado `categoryMenuOpen` para el nuevo control.
- Se reemplazó la fila horizontal de chips por un selector compacto de ancho completo con categoría activa, icono, chevron y menú desplegable en grilla de dos columnas.
- El menú conserva selección única, marca visual de la categoría activa, cierre al seleccionar y reinicio del scroll vertical del catálogo.
- Se actualizó `tests/cosmetics.spec.ts` para recorrer las 7 categorías mediante el selector compacto y mantener la aserción de ausencia de overflow horizontal.

## Cierre global

### Archivos modificados
- `components/profile/CustomizeProfileSheet.tsx`: sustituyó los chips con scroll horizontal por un selector compacto accesible y un menú de categorías en grilla; mantiene selección, preview y reset del listado.
- `tests/cosmetics.spec.ts`: adaptó la prueba móvil para abrir el selector, elegir cada categoría y verificar que la vista no genere overflow horizontal.
- `docs/cambios-decision-vista-movil-tienda.md`: registró la decisión, implementación, criterios y verificaciones de la tarea.

### Interacción entre archivos
La sheet controla la navegación visual y el estado de la categoría activa. La prueba E2E reproduce el flujo real sobre el diálogo, selecciona las opciones mediante roles accesibles y comprueba el comportamiento responsive. Este documento conserva la trazabilidad de la decisión y del cambio archivo por archivo.

### Verificación
- `npx tsc --noEmit`: correcto.
- `npx eslint components/profile/CustomizeProfileSheet.tsx tests/cosmetics.spec.ts`: correcto.
- `git diff --check`: correcto.
- Pendiente de validación visual en navegador a 360 × 740 y 390 × 844.
