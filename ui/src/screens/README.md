# Pantallas

El armazón (`App.jsx`) dibuja la barra lateral y envuelve cada pantalla en `<main>`. Una pantalla no dibuja otro `<main>`: su raíz ocupa todo el alto disponible (`height: 100%`) y maneja su propio scroll.

Props que recibe cada pantalla:

| Pantalla | Archivo | Props |
|---|---|---|
| Inicio | `HomeScreen.jsx` | `{ world, params, worlds, settings, backupStatus, dataVersion, onNavigate, onOpenWorld, onSwitchWorld, onWorldsChanged }` |
| Mapa | `MapScreen.jsx` | `{ world, settings, onNavigate, onSettingsChanged, onWorldsChanged, dataVersion, intent, onIntentDone, returnTo }` |
| Mis mundos | `WorldsScreen.jsx` | `{ worlds, currentWorldId, params, onOpenWorld, onNavigate, onWorldsChanged }` |
| Buscar una semilla | `seeds/SeedFinder.jsx` | `{ worlds, gameVersion, onOpenWorld, onWorldsChanged }`. Es Mis mundos con `params: { open: 'seeds' }`: se llega con `navigate('worlds', FIND_SEED())` (`seeds/find-seed.js`) |
| Respaldos | `BackupsScreen.jsx` | `{ world, settings, onNavigate, onBackupsChanged, onDataRestored, dataVersion }` |
| Guía | `GuideScreen.jsx` | `{ world, page, params, returnTo, onNavigate, dataVersion }` |
| Ajustes | `SettingsScreen.jsx` | `{ settings, worlds, onSettingsChanged, onBackupsChanged, onNavigate }` |

- `world` es un `World` de `core/api/contract.mjs` (o `null` si todavía no hay mundos).
- `dataVersion` es un número que sube cuando una sincronización con otros dispositivos trajo cambios (ADR 0009): la pantalla vuelve a pedir sus datos sin vaciarse. Es opcional.
- `onSettingsChanged(settings)` (Mapa y Ajustes): avisa al armazón que un ajuste cambió. El mapa lo usa para "Chunks de slimes" y el "Estilo del mapa" (`showTerrain` y `showRealMap`), que se eligen en sus filtros. Es opcional.
- `onSwitchWorld(id)` (Inicio y la barra lateral): cambia de mundo sin salir de la pantalla. Lo pide `WorldSwitch` (`ui/src/components/WorldSwitch.jsx`).
- `onWorldsChanged()` (Inicio, Mapa y Mis mundos): los mundos cambiaron y hay que volver a pedir la lista. El mapa lo llama al ponerle un mapa real a un mundo.
- Los diálogos de Mis mundos están en `dialogs/`: agregar y editar comparten los campos (`WorldFields.jsx`) y la revisión (`world-form.js`, sin DOM). Un botón que abre un menú corto se hace con `MenuButton` (`ui/src/components/MenuButton.jsx`): `{ label, text, icon, items: [{ id, label, icon, danger?, onSelect }] }`. Un menú con otra forma usa `useMenu()` (`ui/src/components/use-menu.js`), que pone el lugar, el foco y el teclado.
- `dialogs/ShareDialog.jsx` arma el enlace de un mundo o de un lugar, y `dialogs/SharedWorldDialog.jsx` pregunta qué hacer con uno que llegó; lo abre `App.jsx` (`ui/src/components/shared-link.js`). El mismo diálogo agrega la semilla que se encontró con "Buscar una semilla" (`found`). Con `?ejemplo=web` se prueba en el navegador.
- El mapa real (ADR 0031) se elige en `dialogs/RealMapDialog.jsx`: la lista de copias de la PC (`real-map-copies.mjs`), la vista previa (`real-map-preview.mjs`) y ligarlo a un mundo. Lo abren Mis mundos, "Editar mundo" y el mapa, solo donde hay `localWorlds` y `fileDialogs`. A qué mundos se les ofrece, en `real-map-offer.mjs`.
- En los textos se dice "semilla", como en el juego. Todos pasan por `t()`, `tn()` o, si llevan negritas o enlaces adentro, `tRich()` (`ui/src/components/rich-text.js`), en frases completas (ADR 0021). Al cambiar de idioma, `App.jsx` vuelve a montar la pantalla, salvo Ajustes y Respaldos.
- `onNavigate(screen, to?)` cambia de pantalla: `'home' | 'map' | 'worlds' | 'backups' | 'guide' | 'settings'`. `to` es opcional:
  - `page` y `params`: qué se abre dentro de la Guía (`{ page: 'potions', params: { effect: 'fire_resistance' } }`). En Mis mundos, `params: { open: 'add' }` abre "Agregar mundo", y `{ open: 'generation', worldId }`, "Revisar el cambio" de la generación de ese mundo.
  - `intent`: qué hace el mapa al abrir (`INTENT_TYPES` de `ui/src/map/map-intent.mjs`): una herramienta, un lugar, un diálogo, los filtros, una capa… Se hace una sola vez, en `runIntent` de `MapScreen.jsx`; si el motor o la base fallan, o se cambia de dimensión antes, se suelta.
  - `spot`: qué parte de la pantalla señalar. Busca un `data-spot` con ese nombre, baja hasta él, le da el foco y lo marca un momento (`ui/src/components/spotlight.js`). Los ajustes usan su llave (`data-spot="theme"`).
  - `returnTo` (`{ screen, page?, params?, label }`): a dónde regresa el botón "Volver a …" y el botón Atrás del teléfono. El mapa y la Guía dibujan el suyo; en las demás pantallas lo pone `App.jsx`. El regreso de donde estabas queda debajo (`components/route.mjs`): el camino se deshace paso a paso. Sin `returnTo` se empieza de cero. Lo buscado en Inicio y en la lista de la Guía va en los `params` del regreso, para que siga ahí al volver.
- Los datos se piden con `atlas` de `ui/src/api/atlas.js`, que es `window.atlas` o, en un navegador sin Electron (`npm run dev:ui`), la API en memoria. Con `?ejemplo=sin-carpeta` o `?ejemplo=telefono` en la dirección se ven esos casos (`SAMPLE_CASES` de `mock.js`). La app publicada no la trae: sin `window.atlas` solo muestra un error. No uses `window.atlas` directo. El motor y `core/tools` se importan directo.
- Lo que puede hacer la plataforma se lee con `useCapabilities()` (`ui/src/api/capabilities.js`): en el teléfono no hay respaldos, mundos de la PC, archivos ni actualizaciones, y la pantalla de Respaldos no se abre. Una pantalla que use algo de eso lo esconde si la capacidad es `false`. Lo que no es una capacidad, como decir dónde viven los datos, se decide con `usePlatform()`.
- En el teléfono (`usePhoneLayout()`, `ui/src/components/phone.js`) la navegación va abajo. Dónde va el detalle del mapa depende del tamaño de la ventana (`useMapLayout()`, abajo). Un diálogo o panel abierto se cierra con el botón Atrás de Android usando `useBackHandler(abierto, cerrar)` (`ui/src/components/back-button.js`). `Modal` y los diálogos del mapa ya lo hacen.
- Una lista para elegir se hace con `Select` (`ui/src/components/Select.jsx`): `{ options: [{ value, label, icon?, lang? }], value, onChange(value), placeholder? }`; `onChange` recibe el valor con su tipo, no el evento. Las opciones que se repiten en el mapa (dimensiones, categorías y lugares, con su dibujo) están en `map/select-options.jsx`.
- La raíz de una página es `.page` y ocupa todo el ancho; sus partes pasan a columnas en pantallas grandes (`.page-group`, `docs/design/README.md`).
- Un botón que desaparece al tocarlo ("Quitar todo") llama a `keepFocus(e)` (`ui/src/components/keep-focus.js`), para que quien usa teclado o lector de pantalla no pierda su lugar.

## Inicio

`HomeScreen.jsx` acomoda las partes de `home/`; en el teléfono, primero "Seguir" y la barra. Sin mundos muestra `FirstWorld.jsx`: los mundos encontrados en la PC o, si no hay, el mismo formulario de "Agregar mundo" (`AddWorldForm`).

- `home-data.mjs`: "Lo último que hiciste" y "Te falta completar", solo con las fechas de marcas y marcadores. No hay un historial aparte.
- `home-search.mjs`: qué encuentra el buscador (coordenadas, funciones y situaciones, temas de las guías con `guides/topics.mjs`, estructuras y biomas); los marcadores y notas salen de `atlas.search.query`. Lo dibuja `HomeSearch.jsx`.
- `QuickBar.jsx`: `QUICK_IDS`, los nueve espacios de la barra (ids de fichas) y las teclas 1 a 9, que no hacen nada mientras se escribe o hay un diálogo o un menú abierto.
- `ContinueCard.jsx`: el pedazo de mapa donde te quedaste (`mapPreview` de `ui/src/components/map-image.js`, con el mapa real si se ve en el mapa), con `useLastPlace` y `useWorldNotes` de `use-world-notes.js`.

## La Guía

La portada (`guide/GuideList.jsx`), la página de una función (`guide/FeaturePage.jsx`) y la hoja de teclas y gestos (`guide/KeyboardPage.jsx`) se dibujan con `core/guide/`. Los textos no van en la pantalla.

- **Portada:** el buscador con situaciones para tocar (`guide/situations.mjs`), las guías del juego y los temas de la app en pestañas. Los temas y sus secciones son `THEMES`, en `core/guide/features.mjs`.
- **Color:** cada tema y cada guía del juego tiene el suyo en `guide/guide.css` (`data-plate`). Lo llevan la pestaña, la placa del ícono y los números de los pasos.
- **Ficha:** al final se pasa a la de antes o a la que sigue en su tema (`guide/StepNav.jsx`), en el orden de `FEATURES`. Es una navegación con `sameReturn`: el regreso sigue siendo la portada.

**Agregar o cambiar una función de la app:** su ficha en `core/guide/features.mjs`, en el mismo cambio.

1. En `category` va su sección (una de `THEMES`), y ponla junto a las que se leen antes y después.
2. Escribe los pasos con los nombres exactos de los botones, entre «»: una prueba revisa que existan.
3. En `covers` va lo que explica: `tool:` (`MAP_TOOLS`), `screen:` (`NAV_ITEMS`), `menu:` (`pointMenuItems`), `setting:`, `cap:` (`CAPABILITY_KEYS`) o `guide:` (`GAME_GUIDES`).
4. En `open`, a dónde lleva "Probar": pantalla y, si hace falta, `intent`, `params` o `spot` (con su `data-spot` en la pantalla). `guide/open-feature.js` lo abre, también desde Inicio.
5. Si necesita un ícono nuevo, 16×16 en `guide/icons.mjs`. También sirven los del mapa: `structure:village`, `marker:chest`.
6. `node --test "core/guide/*.test.mjs" "ui/src/screens/guide/*.test.mjs"` dice qué falta y dónde.

Una función que el teléfono no tiene lleva `requires`: ahí la ficha lo dice y no ofrece "Probar".

## Guías del juego

Pociones, aventuras, encantamientos, minar y aldeanos. Cada una tiene sus datos y sus cuentas en `core/guides/<id>/` (puro, con pruebas) y su pantalla en `ui/src/screens/guides/<id>/`. La lista está en `core/guides/registry.mjs` y la pantalla de cada una se conecta en `guides/registry.js`, donde también están sus props (`GuideProps`).

Lo común está en `guides/kit/` y `core/guides/`:

- `GuideFrame`: el marco (volver, ícono, título) y `useGuideVersion(world, milestones)`, la versión del juego con la que se calcula: la del mundo, u otra que se elija.
- `version.mjs`: `availability(dato, version)` da `'yes'`, `'experiment'` o `'no'` según `since`, `until` y `experiment`.
- `Slot`, `CheckList`, `FindOnMap` y las clases de `guides.css` (`guide-card`, `guide-columns`, `slot-grid`, `step-list`).
- `useGuideMemory(worldId, guideId, clean, params, openWith)`: lo que llevas anotado, por mundo y en este equipo. `openWith` aplica los `params` con los que se abrió, una sola vez: al volver manda lo que quedó elegido (`opened-with.mjs`).

Los nombres de estructuras y biomas son los del motor (`"fortress"`, `"cherry_grove"`), con su dimensión, para que "Buscar en mi mapa" abra "Lo más cercano" con eso ya elegido. Un lugar puede llevar `want`, lo que tiene que haber adentro (`WANTS` en `ui/src/map/inside.mjs`).

## Partes del mapa

`MapScreen.jsx` junta todo; el trabajo está en hooks de `ui/src/screens/map/` y en funciones puras de `ui/src/map/` (con pruebas):

| Hook | Qué lleva |
|---|---|
| `use-world-data.js` | Marcas, marcadores y huérfanas del mundo. Un cambio que no se guarda vuelve a lo último guardado y queda en `failures` para reintentarlo (`mark-saver.mjs`). |
| `use-map-tool.js` | La herramienta abierta: cómo cambia con cada clic, lo que calcula y lo que mueve el mapa. |
| `use-tool-search.js` | La búsqueda por partes de una herramienta: pide un anillo a la vez al worker y se para al cancelar, al cambiar lo que se busca o al cerrar. |
| `use-here.js` | "Tú" y a dónde vas, por mundo y en este equipo (`localStorage`, `atlas.map.here`; `here-memory.mjs`). |
| `use-route.js` | La ruta de exploración, por mundo y dimensión y en este equipo (`localStorage`, `atlas.map.route`; `route-memory.mjs`). |
| `use-view-memory.js` | Dónde estabas en cada mundo: dimensión, centro, acercamiento y si ya se vio con su mapa real (`localStorage`, `atlas.map.views`; `view-memory.mjs`) y, mientras la app está abierta, lo elegido. |
| `use-map-camera.js` | `centerOn`, `fit` y `reveal`, contando lo que tapa el panel. `fit` acepta `padding`. |
| `use-real-map.js` | El mapa real del mundo: `none`, `loading`, `missing` (sus datos no están en este dispositivo), `ready` con su índice o `error`. |
| `use-map-filters.js` | Estilo del mapa, tipos, estados y capas que se ven. |
| `use-filter-views.js` | Las vistas guardadas: filtros con nombre (`localStorage`, `atlas.map.filterViews`; ADR 0040). |
| `use-legend.js` | Si la leyenda de abajo está desplegada (`localStorage`, `atlas.map.legend`). |
| `use-side-panel.js` | Si el panel de la derecha está a la vista, cuando va al lado (`wide`): se esconde con su botón, vuelve solo mientras hay algo elegido o una herramienta abierta, y se recuerda (`localStorage`, `atlas.map.panel`). |
| `use-pick-marks.js` | Ponerles un estado a las de "Marcar varias": el aviso con **Deshacer** y, si falla a la mitad, **Reintentar** con las que faltan. |
| `use-notices.js` | Avisos cortos (con **Deshacer** por unos segundos si se pasa `undo` a `setNotice`) y los de algo que falló, que se quedan hasta cerrarlos o reintentar (`MapAlerts.jsx`). |
| `layout.js` | Dónde va el detalle: `wide` (al lado), `sheet` (sube desde abajo: teléfono parado o ventana angosta y alta) o `drawer` (se abre al lado con una barra abajo: ventana chica y teléfono acostado). Las condiciones están también en `map.css`. |

**Agregar una herramienta al mapa:** su definición y cómo cambia con cada clic en `ui/src/map/map-tools.mjs` (`MAP_TOOLS`, `startTool`, `pickPoint`, `toolAfterMenu`); lo que calcula, dibuja y resume en `ui/src/map/tool-views.mjs` (`TOOL_VIEWS`); su panel en `PANELS` de `map/ToolPanel.jsx`, con `ToolPanelHead` de encabezado. Si le pregunta al motor por partes, agrega `search` en `TOOL_VIEWS` (con `run`: `key`, `start` y `advance` de su búsqueda) y su panel recibe `finder`. Una figura con `step` se puede tocar: llama al `step` de su vista. `MapView` no cambia; `MapScreen`, solo si el panel necesita algo del mundo que no esté en `data`.

**Agregar algo a la búsqueda:** `typeSections` de `ui/src/map/map-search.mjs` arma la sección de cada tipo (`results` y un botón `action`), `map-finds.mjs` encuentra biomas, spawn y herramientas, y `map/guide-finds.mjs`, temas de las guías; `map/MapSearch.jsx` la dibuja y `onPick` recibe el resultado según su `kind`.

Las partes con props que conviene conocer:

- `MapView` (`ui/src/map/MapView.jsx`): además de lo de siempre:
  - `pick` (`{ onPick(punto, { markerId? }) }` o `null`): una herramienta espera un punto. Un clic o toque en el mapa (o en un pin, con su lugar exacto) lo da en vez de elegir; Enter da el centro de la vista. La sección lleva `data-picking` (cursor de mira).
  - `onCancelTool`: Esc sobre el mapa la cierra (si no hay, Esc quita la selección).
  - `overlay`: las figuras que dibuja la herramienta abierta, y "Tú" (ver `ui/src/map/ToolLayer.jsx`). Un punto con `onTap` responde a un clic o toque si ahí no hay un pin.
  - `measure` (`{ points, onMove }` o `null`): la ruta de "Medir", con sus puntos que se arrastran.
  - `zoneDraft` (`{ tool, onChange(fn) }` o `null`): la zona que se está dibujando. Mientras no es `null`, arrastrar dibuja en vez de mover el mapa. `freshZone` es el id de la que se acaba de guardar, para su destello. Las guardadas salen de `markers` (los que tienen `area`) y las dibuja `ui/src/map/ZoneLayer.jsx`.
  - `picking` (`{ keys, drag, onToggle(estructuras), onDrag(modo) }` o `null`): "Marcar varias" abierta. Tocar un pin lo elige o lo suelta en vez de abrirlo, y `drag` dice si arrastrar mueve el mapa (`'move'`) o encierra estructuras (`'box'`). `onBox(estructuras)`: se encerraron con el recuadro (`ui/src/map/PickBox.jsx`); sin él, Mayús y arrastrar mueve el mapa. No se da con otra herramienta abierta, para que no se cruce con el trazo de una zona.
  - `onToggleMeasure` (botón de la regla), `onOpenTools(anchor)` y `toolsOpen` (botón "Herramientas"; `anchor` es el botón en pixeles del mapa).
  - `legendOpen` y `onToggleLegend` (`map/use-legend.js`): si los estados de la leyenda están desplegados. `statusFilter` (`use-map-filters.js`) es lo que muestra y apaga.
  - `onPointMenu(punto | null)` (clic derecho o mantener presionado: `{ x, z, sx, sy, markerId? }`, bloque y pixel dentro del mapa; `markerId` si fue sobre un marcador) y `menuPoint` (dónde dibujar la mira mientras el menú está abierto).
  - El ref tiene además `fit(puntos, { coverBottom, minBpp, maxBpp })`: muestra esos bloques; `coverBottom` son los pixeles que tapa el panel de abajo.
- `MapContextMenu` (`map/MapContextMenu.jsx`): `{ point, items, onAction(id, punto), onClose }`. `items` sale de `pointMenuItems(dim, herramienta, { biome, highlight, share })` en `ui/src/map/map-tools.mjs`. Sobre una estructura lleva también "Marcar como". Cada opción trae su `group` (`note`, `move`, `see`, `share`): el título sale de `MENU_GROUPS` y el orden, de la lista.
- `MapToolsMenu` (`map/MapToolsMenu.jsx`): `{ anchor, dim, active, onStart(id), onClose }`. Sus opciones salen de `toolMenuItems(dim)`, con `group` (`find`, `note`, `move`). Los dos menús usan `MapMenu.jsx`, que dibuja los grupos y el teclado.
- `MeasurePanel` (`map/MeasurePanel.jsx`): `{ points, dim, onRemoveLast, onClear, onEnd }`. Va en lugar del panel de detalle mientras se mide.
- `NetherToolPanel` (`map/NetherToolPanel.jsx`): `{ tool, result, places, markerOf, fromName, toName, toSave, saving, onSetPoint(key, marker), onTypePoint(key, punto | null), onWait(key), onSavePortals, onCopy, onClose }`. `fromName` y `toName` son el marcador o la estructura de cada punto. `result` es `netherToolPlan(...)` y `toSave` `portalMarkersToSave(...)` (`ui/src/map/nether-tool.mjs`). El resultado lo dibujan `ShortcutStats` (bloques y tiempo) y `ShortcutSteps` (pasos y avisos), de `tools/ShortcutResult.jsx`.
- `SlimeToolPanel` (`map/SlimeToolPanel.jsx`): `{ tool, result, onTypePoint(punto | null), onWait, onFocus, onCopy, onClose }`. `result` es `slimeResult(origen)` (`ui/src/map/slime-tool.mjs`).
- `NearestToolPanel` (`map/NearestToolPanel.jsx`): `{ tool, result, finder, options, colors, dim, places, onTarget, onOnlyUnchecked, onStep(±1), onPlace(id), onTypePoint, onWait, onFocus, onDetail, onSaveMarker, onCopy, onClose }`. `result` es `nearestResult(...)` y `options` `nearestOptions(...)` (`ui/src/map/nearest-tool.mjs`); `finder` es `{ running, stopped, error, stop, resume }`. Lo que se busca se elige en `TargetPicker` (`map/TargetPicker.jsx`): `{ options, colors, dim, onPick, onCancel, label, takeFocus, hint }`, y el punto de partida en `ToolOrigin` (`map/ToolOrigin.jsx`).
- `BaseToolPanel` (`map/BaseToolPanel.jsx`): `{ tool, result, finder, options, ideas, colors, places, saved, onIdea, onAdd, onRemove, onNear, onShow, onPlace, onTypePoint, onWait, onFocus, onDetail, onSave, onCopy, onClose }`. `result` es `baseResult(...)`, y `options` e `ideas`, `baseOptions(...)` y `baseIdeas(...)` (`ui/src/map/base-tool.mjs`).
- `HereToolPanel` (`map/HereToolPanel.jsx`): `{ tool, result, dim, markers, saving, onHere(punto, dim), onClear, onDest(marker | null), onWait, onFocus, onSaveMarker, onDied, onClose }`. `result` es `hereResult(...)` (`ui/src/map/here-tool.mjs`). Los campos son de la dimensión que se ve y se aplican con Enter o "Actualizar", no al dejar de escribir.
- `HereFromGame` (`map/HereFromGame.jsx`): lo que «Estoy aquí» lee de un mundo de esta PC (ADR 0033). Solo sale donde hay `localWorlds` y el mundo tiene su carpeta.
- `MarkersToolPanel` (`map/MarkersToolPanel.jsx`): "Mis marcadores". La lista la arma `ui/src/map/marker-list.mjs`.
- `ZoneToolPanel` (`map/ZoneToolPanel.jsx`): `{ tool, touch, inside, suggested, saving, centerOfView, onChange(fn), onSave, onClose }`. "Zonas". Lo que pasa con cada cambio está en `ui/src/map/zone-tool.mjs`; `inside` es `useZoneContents(...)` (`map/use-zone-contents.js`), lo que hay adentro según los filtros.
- `ZoneDetail` (`map/ZoneDetail.jsx`): lo de una zona en el detalle de su marcador. Va en `zone` de `DetailPanel`. Las medidas y la lista de lo que hay adentro son de `map/ZoneFacts.jsx`, que también usa el panel.
- `PickToolPanel` (`map/PickToolPanel.jsx`): "Marcar varias". Lo conecta `map/PickTool.jsx`, que también atiende Ctrl+A. Qué se elige y qué cambia con cada estado está en `ui/src/map/pick-tool.mjs`, y cómo se ve un pin elegido, en `pick-mark.mjs`. `pick.css` se importa después de `map-tools.css`.
- `RouteToolPanel` (`map/RouteToolPanel.jsx`): "Ruta de exploración". `result` es `routeResult(...)` (`ui/src/map/route-tool.mjs`), o `null` sin lugares.
- `PortalsToolPanel` (`map/PortalsToolPanel.jsx`): `{ result, savingId, onShow(renglón), onSaveFix(renglón), onAddPortal, onClose }`. `result` es `portalsResult(...)` (`ui/src/map/portals-tool.mjs`), o `null` si no hay portales marcados.
- `ToolPointFields` (`map/ToolPointFields.jsx`): `{ point, onType(punto | null), describedBy }`. Los campos X y Z de un punto, en bloques de la superficie (en "Lo más cercano", de la dimensión que se ve); avisa al dejar de escribir, con Enter o al salir del campo.
- `MapSheet` (`map/MapSheet.jsx`): `{ layout, state, onChange, head, children }`. El envoltorio del panel en `sheet` y `drawer`. `head` (`map/sheet-head.jsx`: `structureHead`, `markerHead`, `toolHead`, `zoneHead`) es lo que dice la manija, que es el título del panel: adentro no se repite. Lo que tapa el panel y lo que se ha arrastrado están en `--map-cover` (`map.css`): lo que flota abajo del mapa se pone con `bottom: calc(var(--map-cover, 0px) + …)` y sube con él. En el teléfono, al enfocar un campo de texto sube completo.
- `ZoneSummary` (`map/ZoneSummary.jsx`): "En esta zona". Cada tipo se despliega con sus estructuras, de la más cercana a la más lejana de `from`, y tiene aparte un ojo que lo oculta o lo muestra. `from` es `measureFrom(tú, dimensión, centro)` (`ui/src/map/zone-text.mjs`): "Tú" si está en esa dimensión, o el centro del mapa. `titled={false}` deja su título solo para el lector de pantalla. `onPickMany` pone **Elegir varias**, si hay más de una.
- Para preguntar antes de borrar: `useConfirm()` (`map/use-confirm.js`) lleva el foco a Cancelar y lo devuelve. Si el botón que se tocó desaparece, `rescueFocus()` (`map/rescue-focus.js`) lo pasa al título del panel. `focusToType(buscar)`, del mismo archivo, deja listo para escribir un campo del panel que se acaba de abrir (con el dedo no hace nada).
- `DetailPanel`: `compact` es en una ventana chica, con el título en la manija: sin nada elegido, la lista va primero. `from` es el de `ZoneSummary`. `before` (opcional) va arriba de todo; el mapa pone ahí "Volver a …" cuando eliges un pin con una herramienta abierta. `inside` (opcional) va antes del estado: es `InsideSection` (`map/InsideSection.jsx`), que le pide los detalles al worker solo de la estructura elegida.
- Para cerrar algo de encima del mapa tocando afuera sin que el toque llegue al mapa: `pressIsOnMap` y `dismissPress` de `map/outside-press.js` (los usan los filtros y el menú "Herramientas").
- `StructureFilter` abre sus filtros cuando cambia `openKey`, y `MapSearch` escribe y enfoca con `ask` (`{ text, key }`): así los abre la Guía. `StructureFilter` recibe además `views` (`use-filter-views.js`) y `here` (dimensión, tipos y ajustes, para los dibujos de `FilterViews.jsx`). Tocar afuera solo lo cierra si tapa el 60 % del mapa o más.
- `MarkerDialog` (`map/Dialogs.jsx`): con `initial.death` es el de "Morí aquí": pide la dimensión, empieza en X y `onSubmit` recibe también `dim`. `initial` puede traer `color` e `icon`, y `atCenter` si X y Z son el centro del mapa (el diálogo lo dice; también en `StructureDialog`). El color y el ícono van plegados en `StyleToggle` y `StyleOptions` (`map/MarkerStylePicker.jsx`). Al crear manda los dos (`null` = Automático); al editar, solo los que cambiaron.
- `StructureDialog` (`map/Dialogs.jsx`): "Agregar estructura". Qué tipos se ofrecen, si ya hay una igual cerca y qué se guarda está en `ui/src/map/added-structures.mjs` (ADR 0037).
- `DetailPanel` (`map/DetailPanel.jsx`): `onRestyleMarker(marker, { color })` es opcional; sin él no sale el selector de color en el panel del marcador.
- Para dibujar un marcador: `MarkerPinShape` (pin) y `MarkerChip` (el mismo marco, sin la punta) de `ui/src/map/MarkerBadge.jsx`. Reciben el marcador tal cual y caen en lo de la categoría si el color o el ícono no se conocen.
