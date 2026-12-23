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
- `onNavigate(screen, params?)` cambia de pantalla: `'map' | 'worlds' | 'tools' | 'backups' | 'settings'`. La pantalla de destino recibe `params`; `params.worldId` cambia el mundo actual.
- Los datos se piden con `window.atlas` (ver el contrato). El motor y `core/tools` se importan directo.
- Lo que puede hacer la plataforma se lee con `useCapabilities()` (`ui/src/api/capabilities.js`): en el teléfono no hay respaldos, mundos de la PC, archivos ni actualizaciones, y la pantalla de Respaldos no se abre. Una pantalla que use algo de eso lo esconde si la capacidad es `false`.
- En el teléfono (`usePhoneLayout()`, `ui/src/components/phone.js`) la navegación va abajo y el mapa usa un panel que sube desde abajo. Un diálogo o panel abierto se cierra con el botón Atrás de Android usando `useBackHandler(abierto, cerrar)` (`ui/src/components/back-button.js`). `Modal` y los diálogos del mapa ya lo hacen.

## Partes del mapa

`MapScreen.jsx` arma el mapa con piezas de `ui/src/map/` y `ui/src/screens/map/`. Las que tienen props que conviene conocer:

- `MapView` (`ui/src/map/MapView.jsx`): además de lo de siempre, `measure` (`{ points, onAdd, onMove, onEnd }` o `null`: con "Medir" prendido, los clics agregan puntos en vez de elegir), `onToggleMeasure` (muestra el botón de la regla), `onPointMenu(punto | null)` (clic derecho o mantener presionado: `{ x, z, sx, sy }`, bloque y pixel dentro del mapa) y `menuPoint` (dónde dibujar la mira mientras el menú está abierto).
- `MapContextMenu` (`map/MapContextMenu.jsx`): `{ point, measuring, onAddMarker, onMeasure, onCopy, onClose }`. Cada acción recibe el punto.
- `MeasurePanel` (`map/MeasurePanel.jsx`): `{ points, dim, onRemoveLast, onClear, onEnd }`. Va en lugar del panel de detalle mientras se mide.
- `MarkerDialog` (`map/Dialogs.jsx`): `initial` puede traer `color` e `icon`. Al crear manda los dos (`null` = Automático); al editar, solo los que cambiaron.
- `DetailPanel` (`map/DetailPanel.jsx`): `onRestyleMarker(marker, { color })` es opcional; sin él no sale el selector de color en el panel del marcador.
- Para dibujar un marcador: `MarkerPinShape` (pin) y `MarkerChip` (ficha redonda) de `ui/src/map/MarkerBadge.jsx`. Reciben el marcador tal cual y caen en lo de la categoría si el color o el ícono no se conocen.
