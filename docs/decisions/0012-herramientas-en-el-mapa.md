# 0012. Herramientas en el mapa

Fecha: 2026-12-22. Estado: aceptada. La pantalla Herramientas y "Ver en el mapa" se quitaron después (ADR [0013](0013-sin-pantalla-herramientas.md)).

## Contexto

El atajo por el Nether y los chunks de slimes vivían solo en la pantalla Herramientas: había que escribir coordenadas o elegir un marcador, y el resultado era texto. En el mapa ya están los puntos (tus marcadores, las estructuras, cualquier bloque), así que lo natural es usarlas ahí: clic derecho en un punto, ver la ruta dibujada y guardar los portales.

El mapa ya tenía una herramienta, "Medir", con su propio estado (`measurePoints`), sus props en `MapView` (`measure.onAdd`, `onEnd`) y su opción en el menú del punto. Copiar ese camino para cada herramienta nueva llenaba `MapView` y `MapScreen` de casos sueltos. También había reglas que no se podían romper:

- Un clic normal elige; solo agrega un punto cuando una herramienta espera uno.
- Clic derecho o mantener el dedo abren el menú del punto. Esc y cerrar el panel cancelan la herramienta.
- Tocar el mapa para cerrar los filtros no quita la selección (`pressIsOnMap` y `dismissPress`).
- El teléfono usa el panel de abajo y nada depende de pasar el mouse por encima.
- La pantalla Herramientas se queda: en Xbox no hay otra forma que escribir las coordenadas.

Opciones:

1. **Un sistema de complementos** (registro, ciclo de vida, cada herramienta con sus propios eventos). Demasiado para tres herramientas.
2. **Un caso más por herramienta en `MapView` y `MapScreen`**, como "Medir". Rápido, pero cada herramienta nueva toca todo.
3. **Una lista fija de herramientas con un estado común** y funciones puras que dicen cómo cambia con cada clic, más una capa de dibujo genérica.

## Decisión

Opción 3.

- **`ui/src/map/map-tools.mjs`** tiene `MAP_TOOLS`: por herramienta, `id`, `label`, `icon`, `dims` (dónde sirve), `keepOnDimChange`, `points` (lo que pide) y `menu` (lo que agrega al menú del punto). Las funciones `startTool`, `pickPoint`, `toolAfterMenu`, `waitFor` y `toolAfterDimChange` devuelven el estado nuevo; tienen pruebas.
- **Una herramienta abierta a la vez**, un solo estado `tool` en `MapScreen`. Su campo `waiting` dice si espera un punto. `MapView` no sabe de herramientas: recibe `pick` (dar un punto en vez de elegir), `onCancelTool` (Esc) y `overlay` (figuras que dibujar).
- **"Medir" pasa al mismo patrón** sin cambiar cómo se usa: sus puntos viven en `tool.points`, el clic llega por `pick` y Esc por `onCancelTool`. Sigue dibujándose con `MeasureLayer` porque sus puntos se arrastran, y la foto del mapa trae su ruta como antes.
- **Lo que se dibuja son datos**: líneas, puntos y áreas en bloques de la dimensión que se ve, calculados por funciones puras (`netherShapes`, `slimeShapes`) y pintados por `ToolLayer.jsx`, que no recibe clics.
- **Cada herramienta tiene su panel** (`NetherToolPanel`, `SlimeToolPanel`, `MeasurePanel`), en el lugar del detalle, dentro de `MapSheet` en el teléfono. Elegir un pin con una herramienta abierta muestra su detalle con "Volver a «…»".
- **El atajo guarda sus puntos en bloques de la superficie.** Un punto elegido en la vista del Nether se convierte a `× 8 + 4`, que vuelve al mismo bloque con `toNether`.
- **Un portal conocido a 16 bloques o menos de uno del plan es ese mismo portal** (`planShortcut` en `nether-tool.mjs`, ver `docs/tools.md`). Así "Guardar portales como marcadores" no los duplica y el plan no avisa de un portal que es el del propio viaje. La tarjeta de Herramientas usa lo mismo: el mapa y la tarjeta dicen lo mismo, con el mismo `ShortcutResult.jsx`. El cálculo de `core/tools` no cambia.
- **"Ver en el mapa"** desde las tarjetas manda `params.tool` con `onNavigate` (`tool-handoff.mjs`). No hay router: el mapa abre esa herramienta una vez por cada `params`.
- **El botón "Herramientas"** abre un menú con el mismo componente que el menú del punto (`MapMenu.jsx`). Tocar el mapa lo cierra con `pressIsOnMap` y `dismissPress`, que pasaron sin cambios de `StructureFilter.jsx` a `screens/map/outside-press.js`.

## Consecuencias

- Agregar una herramienta es: una entrada en `MAP_TOOLS`, su caso en `startTool`, `pickPoint` y `toolAfterMenu`, sus figuras (función pura) y su panel. `MapView` no cambia.
- `MapContextMenu` ya no tiene una prop por acción: recibe `items` (`pointMenuItems`) y un `onAction(id, punto)`.
- La foto del mapa no incluye lo que dibujan el atajo y el chunk de slimes (sí la ruta de "Medir", como antes).
- Con varios portales tuyos juntos el dibujo puede encimarse con tus pines: lo de la herramienta va debajo de los pines para que se sigan tocando, y las etiquetas que chocan se esconden.
- Guardar los portales hace una llamada a `atlas.markers.create` por portal, en orden. Si una falla, las anteriores quedan guardadas y el aviso lo dice.
- Un portal tuyo que es tu portal de salida o donde apareces sigue pudiendo avisar si queda cerca de donde construyes o de por donde sales: es lo que calcula `core/tools` y puede pasar en el juego. **Cambió el 2026-12-23:** los portales del propio viaje ya no avisan, porque después de guardarlos el panel advertía de los que él mismo había propuesto (ver `docs/tools.md`).
- **2026-12-23:** lo que cada herramienta calcula, dibuja y resume pasó a `ui/src/map/tool-views.mjs`, su estado a `screens/map/use-map-tool.js` y sus paneles a `screens/map/ToolPanel.jsx`. Agregar una ya no cambia `MapScreen`: los pasos están en `ui/src/screens/README.md`.
