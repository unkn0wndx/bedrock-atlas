# Pantallas

El armazón (`App.jsx`) dibuja la barra lateral y envuelve cada pantalla en `<main>`. Una pantalla no dibuja otro `<main>`: su raíz ocupa todo el alto disponible (`height: 100%`) y maneja su propio scroll.

Props que recibe cada pantalla:

| Pantalla | Archivo | Props |
|---|---|---|
| Inicio | `HomeScreen.jsx` | `{ world, worlds, settings, backupStatus, dataVersion, onNavigate, onOpenWorld, onWorldsChanged }` |
| Mapa | `MapScreen.jsx` | `{ world, settings, onNavigate, onSettingsChanged, dataVersion, intent, onIntentDone, returnTo }` |
| Mis mundos | `WorldsScreen.jsx` | `{ worlds, currentWorldId, onOpenWorld, onNavigate, onWorldsChanged }` |
| Respaldos | `BackupsScreen.jsx` | `{ world, settings, onNavigate, onBackupsChanged, onDataRestored, dataVersion }` |
| Guía | `GuideScreen.jsx` | `{ world, page, params, onNavigate, dataVersion }` |
| Ajustes | `SettingsScreen.jsx` | `{ settings, onSettingsChanged, onNavigate }` |

- `world` es un `World` de `core/api/contract.mjs` (o `null` si todavía no hay mundos).
- `dataVersion` es un número que sube cuando una sincronización con otros dispositivos trajo cambios (ADR 0009): la pantalla vuelve a pedir sus datos sin vaciarse. Es opcional.
- `onSettingsChanged(settings)` (Mapa y Ajustes): avisa al armazón que un ajuste cambió. El mapa lo usa para "Chunks de slimes", que se puede prender desde sus filtros. Es opcional.
- Los diálogos de Mis mundos están en `dialogs/`: agregar y editar comparten los campos (`WorldFields.jsx`) y la revisión (`world-form.js`, sin DOM). Un botón que abre un menú corto se hace con `MenuButton` (`ui/src/components/MenuButton.jsx`): `{ label, text, icon, items: [{ id, label, icon, danger?, onSelect }] }`.
- En los textos se dice "semilla", como en el juego.
- `onNavigate(screen, to?)` cambia de pantalla: `'home' | 'map' | 'worlds' | 'backups' | 'guide' | 'settings'`. `to` es opcional:
  - `page` y `params`: qué se abre dentro de la Guía (`{ page: 'potions', params: { effect: 'fire_resistance' } }`).
  - `intent`: qué hace el mapa al abrir (`ui/src/map/map-intent.mjs`): una herramienta, un lugar o el diálogo de un marcador. Se hace una sola vez.
  - `returnTo` (`{ screen, page?, params?, label }`): a dónde regresa el botón "Volver a …" del mapa y el botón Atrás del teléfono.
- Los datos se piden con `atlas` de `ui/src/api/atlas.js`, que es `window.atlas` o, en un navegador sin Electron (`npm run dev:ui`), la API en memoria. No uses `window.atlas` directo: ahí no existe. El motor y `core/tools` se importan directo.
- Lo que puede hacer la plataforma se lee con `useCapabilities()` (`ui/src/api/capabilities.js`): en el teléfono no hay respaldos, mundos de la PC, archivos ni actualizaciones, y la pantalla de Respaldos no se abre. Una pantalla que use algo de eso lo esconde si la capacidad es `false`.
- En el teléfono (`usePhoneLayout()`, `ui/src/components/phone.js`) la navegación va abajo. Dónde va el detalle del mapa depende del tamaño de la ventana (`useMapLayout()`, abajo). Un diálogo o panel abierto se cierra con el botón Atrás de Android usando `useBackHandler(abierto, cerrar)` (`ui/src/components/back-button.js`). `Modal` y los diálogos del mapa ya lo hacen.

## Guías del juego

Pociones, aventuras, encantamientos, minar y aldeanos. Cada una tiene sus datos y sus cuentas en `core/guides/<id>/` (puro, con pruebas) y su pantalla en `ui/src/screens/guides/<id>/`. La lista está en `core/guides/registry.mjs` y la pantalla de cada una se conecta en `guides/registry.js`, donde también están sus props (`GuideProps`).

Lo común está en `guides/kit/` y `core/guides/`:

- `GuideFrame`: el marco (volver, ícono, título) y `useGuideVersion(world, milestones)`, la versión del juego con la que se calcula: la del mundo, u otra que se elija.
- `version.mjs`: `availability(dato, version)` da `'yes'`, `'experiment'` o `'no'` según `since`, `until` y `experiment`.
- `Slot`, `CheckList`, `FindOnMap` y las clases de `guides.css` (`guide-card`, `guide-columns`, `slot-grid`, `step-list`).
- `useGuideMemory(worldId, guideId, clean)`: lo que llevas anotado, por mundo y en este equipo.

Los nombres de estructuras y biomas son los del motor (`"fortress"`, `"cherry_grove"`), con su dimensión, para que "Buscar en mi mapa" abra "Lo más cercano" con eso ya elegido.

## Partes del mapa

`MapScreen.jsx` junta todo; el trabajo está en hooks de `ui/src/screens/map/` y en funciones puras de `ui/src/map/` (con pruebas):

| Hook | Qué lleva |
|---|---|
| `use-world-data.js` | Marcas, marcadores y huérfanas del mundo. Un cambio que no se guarda vuelve a lo último guardado y queda en `failures` para reintentarlo (`mark-saver.mjs`). |
| `use-map-tool.js` | La herramienta abierta: cómo cambia con cada clic, lo que calcula y lo que mueve el mapa. |
| `use-tool-search.js` | La búsqueda por partes de una herramienta: pide un anillo a la vez al worker y se para al cancelar, al cambiar lo que se busca o al cerrar. |
| `use-here.js` | "Tú" y a dónde vas, por mundo y en este equipo (`localStorage`, `atlas.map.here`; `here-memory.mjs`). |
| `use-view-memory.js` | Dónde estabas en cada mundo: dimensión, centro y acercamiento (`localStorage`, `atlas.map.views`; `view-memory.mjs`) y, mientras la app está abierta, lo elegido. |
| `use-map-camera.js` | `centerOn`, `fit` y `reveal`, contando lo que tapa el panel. |
| `use-map-filters.js` | Tipos, estados y capas que se ven. |
| `use-notices.js` | Avisos cortos y los de algo que falló, que se quedan hasta cerrarlos o reintentar (`MapAlerts.jsx`). |
| `layout.js` | Dónde va el detalle: `wide` (al lado), `sheet` (sube desde abajo: teléfono parado o ventana angosta y alta) o `drawer` (se abre al lado con una barra abajo: ventana chica y teléfono acostado). Las condiciones están también en `map.css`. |

**Agregar una herramienta al mapa:** su definición y cómo cambia con cada clic en `ui/src/map/map-tools.mjs` (`MAP_TOOLS`, `startTool`, `pickPoint`, `toolAfterMenu`); lo que calcula, dibuja y resume en `ui/src/map/tool-views.mjs` (`TOOL_VIEWS`); su panel en `PANELS` de `map/ToolPanel.jsx`, con `ToolPanelHead` de encabezado. Si le pregunta al motor por partes, agrega `search` en `TOOL_VIEWS` y su panel recibe `finder`. `MapView` no cambia; `MapScreen`, solo si el panel necesita algo del mundo que no esté en `data`.

**Agregar algo a la búsqueda:** `typeSections` de `ui/src/map/map-search.mjs` arma la sección de cada tipo (`results` y un botón `action`); `map/MapSearch.jsx` la dibuja y `onPick` recibe el resultado según su `kind`.

Las partes con props que conviene conocer:

- `MapView` (`ui/src/map/MapView.jsx`): además de lo de siempre:
  - `pick` (`{ onPick(punto, { markerId? }) }` o `null`): una herramienta espera un punto. Un clic o toque en el mapa (o en un pin, con su lugar exacto) lo da en vez de elegir; Enter da el centro de la vista. La sección lleva `data-picking` (cursor de mira).
  - `onCancelTool`: Esc sobre el mapa la cierra (si no hay, Esc quita la selección).
  - `overlay`: las figuras que dibuja la herramienta abierta, y "Tú" (ver `ui/src/map/ToolLayer.jsx`). Un punto con `onTap` responde a un clic o toque si ahí no hay un pin.
  - `measure` (`{ points, onMove }` o `null`): la ruta de "Medir", con sus puntos que se arrastran.
  - `onToggleMeasure` (botón de la regla), `onOpenTools(anchor)` y `toolsOpen` (botón "Herramientas"; `anchor` es el botón en pixeles del mapa).
  - `onPointMenu(punto | null)` (clic derecho o mantener presionado: `{ x, z, sx, sy, markerId? }`, bloque y pixel dentro del mapa; `markerId` si fue sobre un marcador) y `menuPoint` (dónde dibujar la mira mientras el menú está abierto).
  - El ref tiene además `fit(puntos, { coverBottom, minBpp, maxBpp })`: muestra esos bloques; `coverBottom` son los pixeles que tapa el panel de abajo.
- `MapContextMenu` (`map/MapContextMenu.jsx`): `{ point, items, onAction(id, punto), onClose }`. `items` sale de `pointMenuItems(dim, herramienta)` en `ui/src/map/map-tools.mjs`.
- `MapToolsMenu` (`map/MapToolsMenu.jsx`): `{ anchor, dim, active, onStart(id), onClose }`. Los dos menús usan `MapMenu.jsx`.
- `MeasurePanel` (`map/MeasurePanel.jsx`): `{ points, dim, onRemoveLast, onClear, onEnd }`. Va en lugar del panel de detalle mientras se mide.
- `NetherToolPanel` (`map/NetherToolPanel.jsx`): `{ tool, result, places, markerOf, fromName, toName, toSave, saving, onSetPoint(key, marker), onTypePoint(key, punto | null), onWait(key), onSavePortals, onCopy, onClose }`. `fromName` y `toName` son el marcador o la estructura de cada punto. `result` es `netherToolPlan(...)` y `toSave` `portalMarkersToSave(...)` (`ui/src/map/nether-tool.mjs`). El resultado lo dibujan `ShortcutStats` (bloques y tiempo) y `ShortcutSteps` (pasos y avisos), de `tools/ShortcutResult.jsx`.
- `SlimeToolPanel` (`map/SlimeToolPanel.jsx`): `{ tool, result, onTypePoint(punto | null), onWait, onFocus, onCopy, onClose }`. `result` es `slimeResult(origen)` (`ui/src/map/slime-tool.mjs`).
- `NearestToolPanel` (`map/NearestToolPanel.jsx`): `{ tool, result, finder, options, colors, dim, places, onTarget, onOnlyUnchecked, onStep(±1), onPlace(id), onTypePoint, onWait, onFocus, onDetail, onSaveMarker, onCopy, onClose }`. `result` es `nearestResult(...)` y `options` `nearestOptions(...)` (`ui/src/map/nearest-tool.mjs`); `finder` es `{ running, stopped, error, stop, resume }`. Lo que se busca se elige en `TargetPicker` (`map/TargetPicker.jsx`): `{ options, colors, dim, onPick, onCancel }`.
- `HereToolPanel` (`map/HereToolPanel.jsx`): `{ tool, result, dim, markers, saving, onHere(punto, dim), onClear, onDest(marker | null), onWait, onFocus, onSaveMarker, onDied, onClose }`. `result` es `hereResult(...)` (`ui/src/map/here-tool.mjs`). Los campos son de la dimensión que se ve y se aplican con Enter o "Actualizar", no al dejar de escribir.
- `PortalsToolPanel` (`map/PortalsToolPanel.jsx`): `{ result, savingId, onShow(renglón), onSaveFix(renglón), onAddPortal, onClose }`. `result` es `portalsResult(...)` (`ui/src/map/portals-tool.mjs`), o `null` si no hay portales marcados.
- `ToolPointFields` (`map/ToolPointFields.jsx`): `{ point, onType(punto | null), describedBy }`. Los campos X y Z de un punto, en bloques de la superficie (en "Lo más cercano", de la dimensión que se ve); avisa al dejar de escribir, con Enter o al salir del campo.
- `MapSheet` (`map/MapSheet.jsx`): `{ layout, … }`. El envoltorio del panel en `sheet` y `drawer`. En el teléfono, al enfocar un campo de texto sube completo.
- `ZoneSummary` (`map/ZoneSummary.jsx`): "En esta zona". Cada tipo se despliega con sus estructuras (de la más cercana al centro a la más lejana) y tiene aparte un ojo que lo oculta o lo muestra.
- Para preguntar antes de borrar: `useConfirm()` (`map/use-confirm.js`) lleva el foco a Cancelar y lo devuelve. Si el botón que se tocó desaparece, `rescueFocus()` (`map/rescue-focus.js`) lo pasa al título del panel. `focusToType(buscar)`, del mismo archivo, deja listo para escribir un campo del panel que se acaba de abrir (con el dedo no hace nada).
- `DetailPanel`: `before` (opcional) va arriba de todo; el mapa pone ahí "Volver a …" cuando eliges un pin con una herramienta abierta.
- Para cerrar algo de encima del mapa tocando afuera sin que el toque llegue al mapa: `pressIsOnMap` y `dismissPress` de `map/outside-press.js` (los usan los filtros y el menú "Herramientas").
- `MarkerDialog` (`map/Dialogs.jsx`): `initial` puede traer `color` e `icon`. Al crear manda los dos (`null` = Automático); al editar, solo los que cambiaron.
- `DetailPanel` (`map/DetailPanel.jsx`): `onRestyleMarker(marker, { color })` es opcional; sin él no sale el selector de color en el panel del marcador.
- Para dibujar un marcador: `MarkerPinShape` (pin) y `MarkerChip` (ficha redonda) de `ui/src/map/MarkerBadge.jsx`. Reciben el marcador tal cual y caen en lo de la categoría si el color o el ícono no se conocen.
