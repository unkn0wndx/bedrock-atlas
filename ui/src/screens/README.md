# Pantallas

El armazón (`App.jsx`) dibuja la barra lateral y envuelve cada pantalla en `<main>`. Una pantalla no dibuja otro `<main>`: su raíz ocupa todo el alto disponible (`height: 100%`) y maneja su propio scroll.

Props que recibe cada pantalla:

| Pantalla | Archivo | Props |
|---|---|---|
| Mapa | `MapScreen.jsx` | `{ world, settings, params, onNavigate, onSettingsChanged, dataVersion }` |
| Herramientas | `ToolsScreen.jsx` | `{ world, params, onNavigate, dataVersion }` |
| Mis mundos | `WorldsScreen.jsx` | `{ worlds, currentWorldId, onOpenWorld, onNavigate, onWorldsChanged }` |
| Respaldos | `BackupsScreen.jsx` | `{ world, settings, onNavigate, onBackupsChanged, onDataRestored, dataVersion }` |
| Ajustes | `SettingsScreen.jsx` | `{ settings, onSettingsChanged, onNavigate }` |

- `world` es un `World` de `core/api/contract.mjs` (o `null` si todavía no hay mundos).
- `dataVersion` es un número que sube cuando una sincronización con otros dispositivos trajo cambios (ADR 0009): la pantalla vuelve a pedir sus datos sin vaciarse. Es opcional.
- `onSettingsChanged(settings)` (Mapa y Ajustes): avisa al armazón que un ajuste cambió. El mapa lo usa para "Chunks de slimes", que se puede prender desde sus filtros. Es opcional.
- `onNavigate(screen, params?)` cambia de pantalla: `'map' | 'worlds' | 'tools' | 'backups' | 'settings'`. La pantalla de destino recibe `params`; `params.worldId` cambia el mundo actual. El mapa entiende además `params.tool` ("Ver en el mapa" de Herramientas): `{ id: 'nether', from, to, fromId, toId }` o `{ id: 'slime', origin }`, puntos de la superficie (o `null` si falta uno). Se arman con `netherHandoff` y `slimeHandoff` de `ui/src/map/tool-handoff.mjs`, y cada `params` abre su herramienta una sola vez.
- Los datos se piden con `window.atlas` (ver el contrato). El motor y `core/tools` se importan directo.
- Lo que puede hacer la plataforma se lee con `useCapabilities()` (`ui/src/api/capabilities.js`): en el teléfono no hay respaldos, mundos de la PC, archivos ni actualizaciones, y la pantalla de Respaldos no se abre. Una pantalla que use algo de eso lo esconde si la capacidad es `false`.
- En el teléfono (`usePhoneLayout()`, `ui/src/components/phone.js`) la navegación va abajo y el mapa usa un panel que sube desde abajo. Un diálogo o panel abierto se cierra con el botón Atrás de Android usando `useBackHandler(abierto, cerrar)` (`ui/src/components/back-button.js`). `Modal` y los diálogos del mapa ya lo hacen.

## Partes del mapa

`MapScreen.jsx` arma el mapa con piezas de `ui/src/map/` y `ui/src/screens/map/`. Las que tienen props que conviene conocer:

- `MapView` (`ui/src/map/MapView.jsx`): además de lo de siempre:
  - `pick` (`{ onPick(punto, { markerId? }) }` o `null`): una herramienta espera un punto. Un clic o toque en el mapa (o en un pin, con su lugar exacto) lo da en vez de elegir; Enter da el centro de la vista. La sección lleva `data-picking` (cursor de mira).
  - `onCancelTool`: Esc sobre el mapa la cierra (si no hay, Esc quita la selección).
  - `overlay`: las figuras que dibuja la herramienta abierta (ver `ui/src/map/ToolLayer.jsx`).
  - `measure` (`{ points, onMove }` o `null`): la ruta de "Medir", con sus puntos que se arrastran.
  - `onToggleMeasure` (botón de la regla), `onOpenTools(anchor)` y `toolsOpen` (botón "Herramientas"; `anchor` es el botón en pixeles del mapa).
  - `onPointMenu(punto | null)` (clic derecho o mantener presionado: `{ x, z, sx, sy, markerId? }`, bloque y pixel dentro del mapa; `markerId` si fue sobre un marcador) y `menuPoint` (dónde dibujar la mira mientras el menú está abierto).
  - El ref tiene además `fit(puntos, { coverBottom, minBpp, maxBpp })`: muestra esos bloques; `coverBottom` son los pixeles que tapa el panel de abajo.
- `MapContextMenu` (`map/MapContextMenu.jsx`): `{ point, items, onAction(id, punto), onClose }`. `items` sale de `pointMenuItems(dim, herramienta)` en `ui/src/map/map-tools.mjs`.
- `MapToolsMenu` (`map/MapToolsMenu.jsx`): `{ anchor, dim, active, onStart(id), onClose }`. Los dos menús usan `MapMenu.jsx`.
- `MeasurePanel` (`map/MeasurePanel.jsx`): `{ points, dim, onRemoveLast, onClear, onEnd }`. Va en lugar del panel de detalle mientras se mide.
- `NetherToolPanel` (`map/NetherToolPanel.jsx`): `{ tool, result, places, markerOf, toSave, saving, onSetPoint(key, marker), onWait(key), onSavePortals, onCopy, onClose }`. `result` es `netherToolPlan(...)` y `toSave` `portalMarkersToSave(...)` (`ui/src/map/nether-tool.mjs`). El resultado lo dibuja `ShortcutResult` (`tools/ShortcutResult.jsx`), el mismo de la tarjeta.
- `SlimeToolPanel` (`map/SlimeToolPanel.jsx`): `{ tool, result, onWait, onFocus, onCopy, onClose }`. `result` es `slimeResult(origen)` (`ui/src/map/slime-tool.mjs`).
- `DetailPanel`: `before` (opcional) va arriba de todo; el mapa pone ahí "Volver a …" cuando eliges un pin con una herramienta abierta.
- Para cerrar algo de encima del mapa tocando afuera sin que el toque llegue al mapa: `pressIsOnMap` y `dismissPress` de `map/outside-press.js` (los usan los filtros y el menú "Herramientas").
- `MarkerDialog` (`map/Dialogs.jsx`): `initial` puede traer `color` e `icon`. Al crear manda los dos (`null` = Automático); al editar, solo los que cambiaron.
- `DetailPanel` (`map/DetailPanel.jsx`): `onRestyleMarker(marker, { color })` es opcional; sin él no sale el selector de color en el panel del marcador.
- Para dibujar un marcador: `MarkerPinShape` (pin) y `MarkerChip` (ficha redonda) de `ui/src/map/MarkerBadge.jsx`. Reciben el marcador tal cual y caen en lo de la categoría si el color o el ícono no se conocen.
