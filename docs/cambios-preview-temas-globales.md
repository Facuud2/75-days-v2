# Preview visual de temas globales

## Solicitud

Crear, antes de implementar la vista previa global dentro del flujo de cosméticos, un laboratorio visual de evaluación para revisar de forma pareja los cinco temas globales desbloqueables en contextos representativos de la aplicación.

## Alcance aprobado

- Temas globales: Track Sunset, Cyber Pulse, Aurora, Obsidian Gold y Prism Holo.
- Modos de apariencia: claro y oscuro.
- Viewports: showcase de escritorio y preview móvil.
- La evaluación debe ser visual y no debe equipar ni persistir ningún tema real del usuario.

## Registro incremental

### Archivo inicial — este documento

Se creó este documento para registrar cada modificación de la tarea inmediatamente después de realizarla, siguiendo la convención del proyecto.

### `apps/frontend/styles/global-themes-lab.css`

Se agregó una capa visual específica para que cada tema tenga una identidad material propia, además de sus colores:

- Atardecer de Pista: deriva de luz cálida y movimiento de atardecer.
- Ciber-Pulso: grilla técnica, pulso de luz y scanline sutil.
- Aurora Boreal: banda de luz ambiental tipo aurora.
- Obsidiana & Oro: reflejo metálico controlado sobre superficies.
- Prisma Holográfico: barrido iridiscente y bordes prismáticos.

Los efectos están aislados dentro del frame de evaluación, no modifican componentes productivos y tienen una variante explícita para `prefers-reduced-motion`.

### `apps/frontend/app/dev/global-themes-lab/page.tsx`

Se creó un laboratorio de desarrollo visual, accesible mediante la ruta `/dev/global-themes-lab`, que muestra los cinco temas globales reales sobre una composición representativa de la aplicación: navegación, resumen diario, métricas, actividad semanal y objetivo de entrenamiento. Incluye selección de tema, modo claro/oscuro y viewport escritorio/móvil.

La composición ahora identifica sus superficies con `data-theme-surface` y el frame activo con `data-global-theme`, permitiendo que los efectos visuales de cada tema se perciban en la navegación, encabezado, hero y tarjetas sin inventar otra pantalla de producto.

El laboratorio aplica temporalmente `data-palette` al documento únicamente durante la evaluación y restaura la paleta anterior al desmontarse. No usa `useThemeStore.setColorPalette`, no equipa cosméticos y no persiste cambios del tema.

## Verificación

- `npx eslint app/dev/global-themes-lab/page.tsx` pasó sin errores.
- Los efectos se mantienen dentro del laboratorio visual y no alteran la paleta persistida del usuario.
- `prefers-reduced-motion` desactiva los loops decorativos y conserva la lectura de estados y colores.

## Cierre de esta etapa

La documentación y el laboratorio son los únicos archivos modificados. El laboratorio consume el catálogo y los tokens globales existentes, por lo que permite evaluar los mismos cinco temas que luego usará la vista previa de cosméticos sin alterar el comportamiento de usuarios ni la configuración persistida. La implementación funcional de la preview global queda deliberadamente pendiente de aprobación visual.

## Implementación aprobada — inicio

El usuario confirmó que la preview debe persistir al cambiar de sector, incluir el calendario y modificar no solo colores sino también el lenguaje visual de cada superficie: decoraciones, patrones, puntos, bordes, profundidad y tratamiento contextual por sección. Se inicia la implementación con un estado temporal global separado del tema equipado y con atributos semánticos en el documento para que las vistas puedan aplicar diseño además de tokens cromáticos.

### `apps/frontend/store/useThemePreviewStore.ts`

Se creó un store Zustand efímero para guardar únicamente la paleta previsualizada. No usa `persist`, por lo que una recarga vuelve automáticamente al tema equipado real. Expone `startPreview` y `clearPreview` para que el catálogo y la capa global coordinen la preview sin mezclarla con la configuración persistida.

### `apps/frontend/components/Layout.tsx`

La capa persistente de layout ahora combina el tema equipado con el preview temporal (`previewPalette ?? equippedPalette`). Mantiene `data-palette` para los tokens existentes y agrega `data-global-theme` como contrato semántico para efectos de diseño globales, incluyendo calendario y futuras superficies decorativas. Al confirmar o cancelar, el mismo layout refleja el cambio sin depender de la ruta actual.

### `apps/frontend/components/profile/CustomizeProfileSheet.tsx`

Al seleccionar una tarjeta de categoría `globalTheme`, la hoja inicia inmediatamente el preview global sin comprar ni equipar. La selección sigue siendo local para conservar el detalle de la tarjeta. Las rutas de equipamiento, compra automática y restauración limpian explícitamente el preview antes de dejar persistido el nuevo tema, evitando que una preview antigua oculte el estado confirmado.

### `apps/frontend/components/profile/GlobalThemePreviewBar.tsx`

Se creó una barra global persistente durante la navegación. Identifica el tema activo y ofrece una salida directa, manteniendo el aviso por encima del contenido de la aplicación mientras el usuario recorre también el calendario. La barra no contiene datos ficticios ni modifica la lógica de compra: solo representa y finaliza el estado temporal.

### Integración global en `apps/frontend/components/Layout.tsx`

La barra se montó en el layout autenticado, no en `/profile`. Por eso la preview continúa visible al navegar entre sectores y en el calendario, sin duplicar el componente por página. La salida limpia únicamente el store efímero y permite que el layout restaure el tema equipado.

### `apps/frontend/app/globals.css`

Se añadió una capa de diseño global basada en `data-global-theme`, independiente de los tokens cromáticos. Los cinco temas incorporan tratamiento visual adicional para superficies marcadas: puntos y máscara para Track Sunset, grilla y profundidad para Cyber Pulse, bordes ambientales para Aurora, reflejo/profundidad para Obsidian Gold y bordes prismáticos para Prism Holo. La capa es no invasiva: conserva datos e interacción, y respeta `prefers-reduced-motion`.

## Cierre de implementación

Archivos modificados en esta etapa:

- `apps/frontend/store/useThemePreviewStore.ts`: estado temporal global, no persistido.
- `apps/frontend/components/Layout.tsx`: paleta efectiva, atributo semántico `data-global-theme` y barra global montada fuera de las páginas.
- `apps/frontend/components/profile/CustomizeProfileSheet.tsx`: inicio automático de preview al tocar un `globalTheme` y limpieza al equipar, comprar o restaurar.
- `apps/frontend/components/profile/GlobalThemePreviewBar.tsx`: salida visible y persistente durante la navegación.
- `apps/frontend/app/globals.css`: capa de diseño adicional para que los temas afecten superficies y composición, no solo colores.
- `docs/cambios-preview-temas-globales.md`: registro incremental de cada cambio.

La interacción entre estos archivos separa correctamente el tema equipado del temporal: la hoja inicia el preview, el store lo mantiene entre rutas, `Layout` proyecta la paleta efectiva sobre el documento y CSS aplica el lenguaje visual global. La barra vive en `Layout`, por lo que también acompaña al calendario. Confirmar una compra/equipamiento limpia el preview y actualiza el tema persistido; salir solo revierte al tema equipado. Se verificó con `npx tsc --noEmit --pretty false` y ESLint sobre los archivos TypeScript modificados.

## Corrección — el tema no se aplicaba en todas partes

### Síntoma reportado

Con Aurora equipado, la aplicación seguía mostrando superficies grises neutras: solo cambiaban acentos, textos y algunos bordes. El usuario lo reportó como “el tema no se aplica en todas partes”.

### Diagnóstico (causa raíz)

1. **La capa de diseño solo alcanzaba contenedores con un contrato que casi ningún componente usaba.** Los selectores eran `[data-theme-surface]` y `.surface-card`. En el código real casi ninguna card tiene esos ganchos: el dashboard usa utilidades inline (`bg-[var(--surface-card)]`, `border-[var(--border-subtle)]`), el calendario usa `calendar-page` + utilidades, etc. Resultado: los efectos de diseño (puntos, grilla, profundidad) no se aplicaban en ningún lado.
2. **Los tokens de superficie no estaban tematizados.** La paleta exclusiva solo redefinía `--color-rose-*`, `--accent-*` y `--app-accent`. `--surface-card`, `--surface-inset`, `--app-surface` y los bordes seguían siendo los grises base de la apariencia, así que la “identidad material” del tema nunca llegaba a las cards.
3. **El navegador podía ignorar `data-global-theme` cuando el tema no era exclusivo**, pero con un tema exclusivo sí se aplicaba: el problema era visual (alcance de los selectores), no de atributo.

### `apps/frontend/app/globals.css` (corrección)

Se reescribió la capa de diseño global con cuatro cambios:

1. **Tokens temáticos reales por tema.** Cada tema define `--theme-tint` / `--theme-tint-2` y `--theme-tint-strength`, y la capa mezcla esos colores con los valores base de la apariencia para redefinir `--surface-card`, `--surface-inset`, `--surface-raised`, `--app-surface*`, `--border-subtle`, `--app-border` y `--divider`. Ahora toda superficie neutral adopta el color del tema en claro y oscuro, sin tocar `--appearance`.
2. **Alcance de contenedores ampliado.** La capa aplica a `[data-theme-surface]`, `[data-theme-slot]`, `.surface-card`, `.pv2-card`, `.pv2-inset`, `.dashboard-card` y a las combinaciones de utilidades inline `bg-[var(--surface-card)]` / `bg-[var(--surface-inset)]`, que son las que realmente usa el producto. Los efectos de diseño por tema (puntos de Track Sunset, grilla y profundidad de Cyber Pulse, borde ambiental de Aurora, reflejo metálico de Obsidian Gold, brillo prismático de Prism Holo) ahora se ven en dashboard, nutrición, fitness, calendario y ajustes.
3. **Atmósfera de shell y chrome.** El fondo de `.app-shell`, el header y la barra inferior de móvil heredan el tema, para que la identidad no quede solo en las cards.
4. **Hoja de personalización neutral.** `.pv2-sheet` (y su contenido) pinnea los tokens base de la apariencia y se marca como zona neutral, de modo que la tienda no se recolorea con el preview y mantiene “Volver a la tienda”, “Cerrar” y los controles exactamente como estaban.

La capa respeta `prefers-reduced-motion` y no altera datos, estados ni interacciones: solo tokens y decoración con `pointer-events: none`.

### `apps/frontend/components/profile/GlobalThemePreviewBar.tsx`

La barra pasó a resolver su propia salida: limpia el store efímero y emite el evento `theme-preview:exit`. Antes la acción dependía de un callback del layout y no avisaba a la hoja de personalización, por lo que la tarjeta previsualizada quedaba seleccionada y volver a tocarla no reiniciaba el preview.

### `apps/frontend/components/Layout.tsx` (ajuste)

Se retiró la suscripción a `clearPreview` que solo existía para pasarla a la barra. El layout vuelve a leer únicamente `previewPalette` y deja la salida en manos del componente, sin lógica duplicada.

### `apps/frontend/components/profile/CustomizeProfileSheet.tsx` (ajuste)

La hoja escucha `theme-preview:exit` y limpia su `previewItem` local. Así el estado de selección de la tienda queda consistente con el preview global, sin cerrar la hoja ni cambiar sus controles.

### Verificación visual real (navegador autenticado)

Se registró una cuenta de prueba contra la API real y se inspeccionaron las superficies computadas en `/dashboard`, `/calendar`, `/nutrition` y `/fitness`, en claro y oscuro, para los cinco temas. Resultados:

- `data-palette` y `data-global-theme` se aplican en **todas** las rutas (antes `/calendar` aparecía sin paleta por un fallo del script de prueba, no de la app).
- Los tokens `--surface-card`, `--surface-inset`, `--app-surface`, `--border-subtle` y `--divider` adoptan el tinte del tema en cada ruta.
- La decoración (`::after`) se aplica a los contenedores reales: `.dashboard-card` muestra el patrón de puntos de Track Sunset (`radial-gradient(...)` con `opacity: .3`), la grilla de Cyber Pulse en el calendario, etc.
- En claro las cards pasan a tonos cálidos/fríos según el tema (Track Sunset = crema con puntos naranjas; Cyber Pulse = lavanda con grilla violeta), sin romper la legibilidad.

### `apps/frontend/components/Layout.tsx` (sincronización global del tema equipado)

**Problema:** el tema global equipado solo se sincronizaba a `useThemeStore` cuando se abría `/profile` (único lugar que llama `userService.getCosmetics()`). En un dispositivo nuevo o con storage limpio, abrir `/dashboard` mostraba la paleta por defecto aunque el usuario ya tuviera el tema equipado.

**Corrección:** se agregó un efecto en `Layout` que, una vez autenticado, consulta `getCosmetics()` y reconcilia `colorPalette`:

- Si hay un `globalTheme` exclusivo equipado y difiere del actual, lo aplica.
- Si no hay tema equipado pero el actual es exclusivo, lo degrada a `pink-neon` (la paleta base), sin tocar presets de apariencia elegidos en Ajustes.

Así equipar o comprar un tema afecta a todas las vistas y se recupera correctamente tras recargar o cambiar de dispositivo. Se verificó con `npx tsc --noEmit --pretty false` y ESLint sobre los archivos modificados.

## Cierre de implementación (tema global aplicado en toda la app)

### Resumen de archivos modificados en esta corrección

| Archivo | Rol en la tarea |
| --- | --- |
| `apps/frontend/app/globals.css` | Define los tokens de tinte por tema, tematiza las superficies neutrales, amplía el alcance de contenedores reales, aplica la atmósfera del shell y neutraliza la hoja de personalización. |
| `apps/frontend/components/Layout.tsx` | Proyecta la paleta efectiva (`data-palette` / `data-global-theme`), monta la barra de preview global y sincroniza el tema equipado desde el servidor en cualquier ruta. |
| `apps/frontend/components/profile/CustomizeProfileSheet.tsx` | Inicia el preview al tocar una tarjeta `globalTheme`, limpia el preview al equipar/comprar/restablecer y reacciona a la salida de la barra. |
| `apps/frontend/components/profile/GlobalThemePreviewBar.tsx` | Barra fija que acompaña la navegación y resuelve su propia salida (limpieza de store + evento). |
| `apps/frontend/store/useThemePreviewStore.ts` | Estado efímero del preview (solo memoria). |
| `docs/cambios-preview-temas-globales.md` | Bitácora incremental de todos los cambios. |

### Relación e interacción entre archivos

1. **Tienda → preview:** al tocar una tarjeta `globalTheme`, `CustomizeProfileSheet` llama `startGlobalThemePreview` en `useThemePreviewStore`. No equipa ni compra nada.
2. **Preview → documento:** `Layout` lee `previewPalette ?? equippedPalette`, y lo escribe en `<html>` como `data-palette` (acentos) y `data-global-theme` (identidad visual).
3. **Documento → CSS:** `globals.css` mezcla el tinte del tema con las superficies base de la apariencia, de modo que fondos, cards, insets, bordes y divisores cambian en **toda** la app, y agrega la decoración propia de cada tema.
4. **Navegación:** como el estado vive en un store global y los atributos viven en `<html>`, el preview sobrevive a `/dashboard`, `/calendar`, `/nutrition`, `/fitness`, etc. La barra (`GlobalThemePreviewBar`) se monta en `Layout`, así que acompaña al usuario y permite salir desde cualquier pantalla.
5. **Equipar/comprar:** la hoja limpia el preview explícitamente antes de persistir el tema y actualiza `useThemeStore`. En cualquier carga posterior, el efecto de sincronización de `Layout` reconcilia el tema equipado del servidor con la paleta local, garantizando que el cambio afecte todas las vistas y sobreviva a recargas o dispositivos nuevos.

### Motivo técnico y funcional

- **Técnico:** la paleta exclusiva solo recoloraba acentos; la identidad material (superficies, bordes, profundidad, patrones) no tenía tokens ni selectores que llegaran a los contenedores reales del producto. Se resolvió tematizando tokens neutrales y ampliando el alcance a los contenedores efectivamente usados, sin cambiar el JSX de cada pantalla.
- **Funcional:** el usuario espera que “equipar un tema” transforme la app entera, no una sola pantalla. La sincronización global del tema equipado cierra el último hueco (dispositivo nuevo / storage limpio) y hace que comprar o equipar se refleje de inmediato y de forma consistente en todas las secciones.
