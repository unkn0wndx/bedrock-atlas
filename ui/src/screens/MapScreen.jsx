// Pantalla del mapa (diseño: docs/design/canvas/Main.dc.html).
//
// Props: { world, settings, onNavigate, onSettingsChanged, onWorldsChanged, dataVersion } (ver ui/src/screens/README.md).
// - Con mapa real (ADR 0031) se dibuja lo que se leyó de una copia del mundo, encima de lo que se calcula con
//   la semilla. En un mundo hecho a mano, que no salió de su semilla, no se muestra nada calculado con ella
//   sin que se pida: ni debajo del mapa real, ni el spawn, ni las estructuras.
// - El mapa se calcula siempre con world.genVersion, nunca con la versión más nueva
//   del motor (AGENTS.md, regla 4).
// - Aquí se junta todo; cada parte está en screens/map/:
//     use-world-data.js   marcas (con vuelta atrás si algo no se guardó), marcadores y huérfanas
//     use-map-tool.js     la herramienta abierta ("Medir" y las del botón "Herramientas"); su
//                         panel es ToolPanel.jsx, y ahí dice cómo agregar otra
//     use-view-memory.js  dónde estabas en cada mundo (dimensión, centro, acercamiento)
//     use-here.js         "Tú": dónde dijiste que está tu personaje en cada mundo
//     use-legend.js       si la leyenda de abajo está desplegada
//     use-map-camera.js   mover el mapa contando lo que tapa el panel
//     use-real-map.js     el mapa real del mundo: si tiene y si sus datos están en este dispositivo
//     use-map-filters.js  qué se ve: estilo, tipos, estados, capas y los chunks de slimes (el estilo
//                         y los slimes son ajustes: cambiarlos aquí también los cambia en Ajustes,
//                         con onSettingsChanged)
//     use-filter-views.js las vistas guardadas: combinaciones de lo anterior con nombre
//     use-notices.js      avisos cortos (map-toast) y de lo que falló (MapAlerts.jsx)
//     layout.js           dónde va el detalle según la ventana (MapSheet.jsx; su título, sheet-head.jsx)
//     use-side-panel.js   esconder el panel de al lado, en una ventana grande
// - Una herramienta abierta pone su panel en lugar del detalle. Mientras espera un punto, un
//   clic lo da en vez de elegir. Elegir un pin con una abierta muestra su detalle con
//   "Volver a …".
// - Clic derecho (o mantener el dedo) en el mapa abre el menú de ese punto (MapContextMenu).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { screenAvailable, useCapabilities } from '../api/capabilities.js';
import { useBackHandler } from '../components/back-button.js';
import { Icon, MarkerShape, PixelIcon } from '../map/icons.jsx';
import { SAME_BLOCKS, addedItem, addedPatch, markFields, sameNearby, samePatch } from '../map/added-structures.mjs';
import { baseStart } from '../map/base-tool.mjs';
import { sheetAfterTool } from '../map/gestures.mjs';
import { deathDraft, findIntent, intentDim, intentNotice, intentStart, targetProblem } from '../map/map-intent.mjs';
import { drawnBiomes } from '../map/biomes.mjs';
import { DIALOG_ITEMS, ME_ID, addStops, netherStart, pointFromView, pointMenuItems, setDestination, setNetherPoint, slimeStart, toolDef } from '../map/map-tools.mjs';
import MapView, { SLIME_MAX_BPP } from '../map/MapView.jsx';
import { buildItems, coordsText, filterByStatus, filterHiddenMarkers, markKey, progressOf, toItem } from '../map/marks.mjs';
import { meShape } from '../map/here-tool.mjs';
import { planChange } from '../map/marker-list.mjs';
import { markerCopy, withMarkerId } from '../map/marker-undo.mjs';
import { nearestStart } from '../map/nearest-tool.mjs';
import { addPicks, pickedKeys, seenItems, seenRect, setDrag, togglePicks } from '../map/pick-tool.mjs';
import { stylesFor } from '../map/map-style.mjs';
import { portalsPartlySavedNotice, portalsRemovedNotice, portalsSavedNotice } from '../map/nether-tool.mjs';
import { PinImage } from '../map/PinImage.jsx';
import { LAYER_PIXEL_ICONS } from '../map/pixel-icons.mjs';
import { leftoverOf, pastedNotice, pastedUndoneNotice, rememberLeftover } from '../map/paste-list.mjs';
import { portalsOf } from '../map/portals-tool.mjs';
import { readRealTile } from '../map/real-index.js';
import { seedDoubt } from '../map/real-text.mjs';
import { realCorners, realIsAt } from '../map/real-tiles.mjs';
import { DIM_LABELS, isKnownType, isListedType, itemName, statusLabel, typeInfo } from '../map/structure-types.mjs';
import { forgetOrigin, forgetZone, rememberTool, toolChoice, unsavedZone } from '../map/tool-memory.mjs';
import { activeTypesFor, emptyViewHint, filterSections } from '../map/type-filter.mjs';
import { useEngineValue, useStructurePredictions } from '../map/use-structures.mjs';
import { isInSight } from '../map/zone-shapes.mjs';
import { ZONE_FIT, afterSave, editZone, lostZone, newZoneMarker, sameZone, suggestedColor, zoneCorners, zoneInDim, zonePatch } from '../map/zone-tool.mjs';
import { inRect } from '../map/view.mjs';
import { measureFrom } from '../map/zone-text.mjs';
import { copyText } from '../components/clipboard.js';
import RealMapDialog from './dialogs/RealMapDialog.jsx';
import ShareDialog from './dialogs/ShareDialog.jsx';
import { openFeature } from './guide/open-feature.js';
import BiomePicker, { BiomeChip } from './map/BiomePicker.jsx';
import DetailPanel from './map/DetailPanel.jsx';
import InsideSection from './map/InsideSection.jsx';
import { GoToDialog, MarkerDialog, StructureDialog } from './map/Dialogs.jsx';
import { PhotoViewer } from './map/MarkerPhotos.jsx';
import { axis } from './map/ItemButton.jsx';
import { isTouch } from './map/is-touch.js';
import { useMapLayout } from './map/layout.js';
import { useSidePanel } from './map/use-side-panel.js';
import MapAlerts from './map/MapAlerts.jsx';
import MapBanner from './map/MapBanner.jsx';
import MapContextMenu from './map/MapContextMenu.jsx';
import MapHeader from './map/MapHeader.jsx';
import MapSearch from './map/MapSearch.jsx';
import MapSheet, { SHEET_HALF_SHOWN } from './map/MapSheet.jsx';
import MapStylePicker from './map/MapStylePicker.jsx';
import MapToolsMenu from './map/MapToolsMenu.jsx';
import { markerHead, structureHead, toolHead, zoneHead } from './map/sheet-head.jsx';
import StructureFilter from './map/StructureFilter.jsx';
import PasteListDialog from './map/PasteListDialog.jsx';
import ToolPanel from './map/ToolPanel.jsx';
import ZoneDetail from './map/ZoneDetail.jsx';
import { useEngineClient } from './map/use-engine-client.js';
import { useHere } from './map/use-here.js';
import { useLegend } from './map/use-legend.js';
import { useMapCamera } from './map/use-map-camera.js';
import { useFilterViews } from './map/use-filter-views.js';
import { useMapLayers, useMapStyle, useSeedStructures, useSettingSwitch, useStatusFilter, useTypeChoices } from './map/use-map-filters.js';
import { useMapTool } from './map/use-map-tool.js';
import { useNotices } from './map/use-notices.js';
import { usePickMarks } from './map/use-pick-marks.js';
import { useRealMap } from './map/use-real-map.js';
import { useRoute } from './map/use-route.js';
import { useViewMemory } from './map/use-view-memory.js';
import { useWorldData } from './map/use-world-data.js';
import './map/map.css';
import './map/map-filters.css';
import './map/map-tools.css';
import './map/pick.css';
import { t, tn } from '../../../core/i18n/index.mjs';

const DEFAULT_BPP = 2;
/** Al ir a un lugar, el mapa se acerca al menos a esto (bloques por pixel). */
const PLACE_BPP = 2;
/** Lo que dura la animación de una zona recién guardada, y un poco más. */
const FRESH_ZONE_MS = 900;
const EMPTY_PROGRESS = { total: 0, checked: 0, counts: {}, pct: 0 };
/** Lo que se espera antes de decir que no hay estructuras: el motor puede estar calculando. */
const EMPTY_HINT_DELAY_MS = 900;
/** Lo de adentro de una estructura está a pocos bloques de su ícono: se ve de más cerca. */
const INSIDE_BPP = 0.5;
/** Con los marcadores apagados: siempre el mismo arreglo, para que el mapa no rehaga sus cálculos. */
const NO_MARKERS = [];
/** En un mundo hecho a mano, lo que se calcula con la semilla: nada. */
const NO_TYPES = new Set();

/** El punto de partida de cada dimensión. `dim` dice cómo se llama: en el End es su centro. */
function spawnForDim(spawn, dim) {
  if (dim === 'end') return { dim, x: 0, z: 0, aria: t('Centro del End') };
  if (!spawn) return null;
  if (dim === 'nether') {
    return { dim, x: Math.floor(spawn.x / 8), z: Math.floor(spawn.z / 8), aria: t('Spawn del mundo, en coordenadas del Nether') };
  }
  return { dim, x: spawn.x, z: spawn.z, aria: t('Spawn del mundo') };
}

/** true cuando `condition` lleva `ms` seguidos siendo cierta. */
function useSettled(condition, ms) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!condition) {
      setSettled(false);
      return undefined;
    }
    const timer = setTimeout(() => setSettled(true), ms);
    return () => clearTimeout(timer);
  }, [condition, ms]);
  return condition && settled;
}

function EmptyState({ onNavigate }) {
  const caps = useCapabilities();
  return (
    <div className="map-screen map-screen-empty">
      <div className="map-empty">
        <Icon name="world" size={40} />
        <h1>{t('Todavía no hay un mundo abierto')}</h1>
        <p>
          {caps.localWorlds
            ? t('Agrega un mundo de esta PC, o escribe la semilla de uno de consola o teléfono, para ver su mapa.')
            : t('Agrega un mundo escribiendo su semilla para ver su mapa.')}
        </p>
        <button type="button" className="map-btn-primary" onClick={() => onNavigate?.('worlds', { params: { open: 'add' } })}>
          {t('Agregar mundo')}
        </button>
      </div>
    </div>
  );
}

const worldKeyOf = (world) => `${world.id}|${world.genVersion}|${world.seed}`;

export default function MapScreen({ world, settings, onNavigate, onSettingsChanged, onWorldsChanged, dataVersion = 0, intent = null, onIntentDone, returnTo = null }) {
  const engine = useEngineClient(Boolean(world));
  if (!world) return <EmptyState onNavigate={onNavigate} />;
  return (
    <WorldMap
      key={worldKeyOf(world)}
      world={world}
      settings={settings}
      onNavigate={onNavigate}
      onSettingsChanged={onSettingsChanged}
      onWorldsChanged={onWorldsChanged}
      client={engine.client}
      tileStore={engine.tileStore}
      realStore={engine.realStore}
      structures={engine.structures}
      engineError={engine.error}
      dataVersion={dataVersion}
      intent={intent}
      onIntentDone={onIntentDone}
      returnTo={returnTo}
    />
  );
}

function WorldMap({ world: given, settings, onNavigate, onSettingsChanged, onWorldsChanged, client, tileStore, realStore, structures, engineError, dataVersion, intent: asked, onIntentDone: onAskedDone, returnTo }) {
  const caps = useCapabilities();
  // Al ligar un mapa real se usa el mundo nuevo desde ya, hasta que llega el de la lista.
  const [linked, setLinked] = useState(null);
  const world = linked?.from === given ? linked.world : given;
  const mapRef = useRef(null);
  const bodyRef = useRef(null);
  const worldArg = useMemo(() => ({ seed: world.seed, genVersion: world.genVersion }), [world.seed, world.genVersion]);

  /** Lo que hay que abrir: lo que pidió otra pantalla o la búsqueda de este mapa. */
  const [found, setFound] = useState(null);
  const intent = asked ?? found;
  const onIntentDone = () => {
    setFound(null);
    onAskedDone?.();
  };

  const memory = useViewMemory(world.id, worldKeyOf(world));
  const [dim, setDim] = useState(memory.dim);
  const [selection, setSelection] = useState(memory.selection);
  const [viewInfo, setViewInfo] = useState(null);
  const { notice, setNotice, undoNotice, alerts, closeAlert, fail, attempt } = useNotices();

  const typeChoices = useTypeChoices(settings);
  const statusFilter = useStatusFilter();
  const [layers, setLayer, setLayers] = useMapLayers();
  const [legendOpen, toggleLegend] = useLegend();
  /** Al reintentar, el aviso se quita; si vuelve a fallar, sale otra vez. */
  const failSetting = useCallback(
    (id, err, retry) =>
      fail(id, t('No se pudo cambiar el ajuste'), err, () => {
        closeAlert(id);
        return retry();
      }),
    [fail, closeAlert],
  );
  const onSlimeError = useCallback((err, retry) => failSetting('slimes', err, retry), [failSetting]);
  const onStyleError = useCallback((err, retry) => failSetting('style', err, retry), [failSetting]);
  const [slimes, toggleSlimes, showSlimes] = useSettingSwitch(settings, 'showSlimeChunks', onSettingsChanged, onSlimeError);

  const layout = useMapLayout();
  const [sheet, setSheet] = useState('peek');
  const camera = useMapCamera(mapRef, bodyRef, layout);

  /** Diálogos y menús abiertos (null: cerrado). */
  const [markerDialog, setMarkerDialog] = useState(null);
  /** Una foto en grande: { markerId, index } o { structure: su llave, index }. */
  const [photoView, setPhotoView] = useState(null);
  const [goTo, setGoTo] = useState(null);
  /** "Agregar estructura": { x, y, z } con lo que ya trae. */
  const [structureDialog, setStructureDialog] = useState(null);
  /** "Pegar una lista": { text } con lo que ya trae. */
  const [pasteList, setPasteList] = useState(null);
  /** Menú del punto: { x, z, sx, sy, markerId?, grouped?, biome? }. */
  const [pointMenu, setPointMenu] = useState(null);
  /** Menú del botón "Herramientas": { sx, sy } del botón. */
  const [toolsMenu, setToolsMenu] = useState(null);
  /** Lo que otra pantalla pidió abrir: los filtros (sube de uno en uno) y la búsqueda. */
  const [filterKey, setFilterKey] = useState(0);
  const [searchAsk, setSearchAsk] = useState(null);
  /** Lugar al que se llegó por coordenadas: se señala en el mapa hasta que se elige otra cosa. */
  const [foundPoint, setFoundPoint] = useState(null);
  const [sharing, setSharing] = useState(null); // el lugar que se comparte con un enlace

  // --- Mapa real y estilo ---------------------------------------------------------

  const custom = Boolean(world.isCustomMap);
  const real = useRealMap(world, dataVersion);
  /** Si el mapa real trae esta dimensión. Mientras se lee su índice, se cuenta con que trae la superficie. */
  const hasReal = real.status === 'loading' ? dim === 'overworld' : Boolean(real.index?.dims[dim]);
  const stylePlace = { dim, real: hasReal };
  const [style, setStyle, terrain, looks] = useMapStyle(settings, stylePlace, onSettingsChanged, onStyleError);
  const styles = stylesFor(stylePlace);
  const shownReal = style === 'real' && hasReal ? real.index : null;
  /** En un mundo hecho a mano, con el mapa real no va nada calculado debajo. */
  const showSeed = !(custom && style === 'real');
  /** Aquí la semilla no dice cómo es el mundo. El Nether y el End la siguen usando si no hay mapa real de ellos. */
  const seedLies = custom && (dim === 'overworld' || hasReal);
  const [seedStructures, toggleSeedStructures] = useSeedStructures(world.id);
  const onlyMarked = seedLies && !seedStructures;
  /** Donde existe el diálogo que lee una copia del mundo (RealMapDialog). */
  const canLink = caps.localWorlds && caps.fileDialogs;
  const [linking, setLinking] = useState(false);
  const justLinkedRef = useRef(false);
  const openLink = () => setLinking(true);
  const onLinked = (updated) => {
    setLinking(false);
    setLinked({ from: given, world: updated });
    justLinkedRef.current = Boolean(updated.realMap);
    if (updated.realMap && settings?.showRealMap === false) setStyle('real');
    onWorldsChanged?.();
  };

  /** El bioma que se resalta. Sale de la semilla: solo cuenta si se dibuja lo de ella. */
  const [highlightChoice, setHighlight] = useState(/** @type {string|null} */ (null));
  const highlight = showSeed && highlightChoice && drawnBiomes(dim, world.genVersion).includes(highlightChoice) ? highlightChoice : null;
  const filterViews = useFilterViews({
    settings,
    real: Boolean(world.realMap),
    typeChoices,
    statusFilter,
    layers,
    onLayers: setLayers,
    slimes: { on: slimes, show: showSlimes },
    style: looks,
    highlight: highlightChoice,
    onHighlight: setHighlight,
    onSettingsChanged,
    onError: onStyleError,
    onNotice: setNotice,
  });

  // --- Marcas y marcadores ----------------------------------------------------------

  const data = useWorldData(world, dim, { client, worldArg, dataVersion });
  const { marks, orphanKeys, markers, worldMarkers } = data;
  const slowMarks = useSettled(!data.ready, EMPTY_HINT_DELAY_MS);
  /** Por qué todavía no se puede editar en el detalle, si ya tardó o falló. */
  const marksWait = data.ready ? null : data.error ? t('No se pudieron leer tus marcas: {error}', { error: data.error }) : slowMarks ? t('Leyendo tus marcas…') : null;

  // --- Datos del motor ------------------------------------------------------------

  const spawnState = useEngineValue(() => (custom ? null : (client?.call('spawn', { world: worldArg }, { priority: -200 }) ?? null)), [client, worldArg, custom]);
  const spawnOverworld = spawnState.value;
  const spawn = useMemo(() => spawnForDim(spawnOverworld, dim), [spawnOverworld, dim]);

  const typesState = useEngineValue(
    // Con su dimensión: al cambiar de vista, por un momento siguen aquí los de la anterior.
    () => client?.call('typesHere', { world: worldArg, dim }, { priority: -150 }).then((types) => ({ dim, types })) ?? null,
    [client, worldArg, dim],
  );
  // Los que calcula el motor aquí y los que solo hay porque los marcaste: los de las estructuras que
  // agregaste (pueden ser de una versión más nueva) y los que el motor no calcula.
  const markedTypes = [...new Set([...marks.values()].filter((m) => m.added || !isListedType(m.type)).map((m) => m.type))].sort().join();
  const typesHere = useMemo(
    () => (typesState.value ? [...new Set([...typesState.value.types.filter(isListedType), ...markedTypes.split(',').filter(Boolean)])] : []),
    [typesState.value, markedTypes],
  );
  const sections = useMemo(() => filterSections(typesHere), [typesHere]);
  const enabled = useMemo(() => new Set(typesHere.filter((type) => typeChoices.isOn(type))), [typesHere, typeChoices]);

  // La primera vez que se abre un mundo, el mapa se centra en el spawn en cuanto se conoce.
  // Después, donde lo dejaste. Mientras no se sepa dónde empezar no se guarda la vista.
  const placedRef = useRef(Boolean(memory.view) && !custom);
  useEffect(() => {
    if (!spawnOverworld || placedRef.current) return;
    placedRef.current = true;
    if (dim === 'overworld') camera.centerOn(spawnOverworld.x, spawnOverworld.z);
  }, [spawnOverworld, dim, camera]);

  // Uno hecho a mano no tiene spawn: la primera vez que se ve con su mapa real se muestra todo; después se
  // abre donde lo dejaste, si ahí hay algo. Al acabar de ponerle uno a cualquier mundo, también todo.
  const realHere = real.index?.dims[dim] ? { index: real.index, dim } : null;
  const showWholeMap = () => camera.fit(realCorners(realHere), { padding: 24, ...(sheet === 'peek' && { coverBottom: 0 }) });
  /** Lo mismo, si en el centro de la vista no hay nada de él: puede asomarse apenas por una esquina. */
  const findRealMap = () => {
    const rect = mapRef.current?.getRect();
    if (rect && !realIsAt(realHere, { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 })) showWholeMap();
  };
  const measured = Boolean(viewInfo);
  const checkedMapRef = useRef(null);
  useEffect(() => {
    if (!measured || real.status === 'loading') return;
    if (custom) placedRef.current = true;
    if (!realHere || checkedMapRef.current === realHere.index.id) return;
    checkedMapRef.current = realHere.index.id;
    const firstTime = memory.seeReal();
    if (justLinkedRef.current || (custom && firstTime)) showWholeMap();
    else if (custom) findRealMap();
    justLinkedRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom, measured, real]);

  const goHome = () => {
    if (custom && realHere) showWholeMap();
    else if (spawn) camera.centerOn(spawn.x, spawn.z);
    else if (custom) camera.centerOn(0, 0);
  };
  const homeLabel = !custom ? undefined : realHere ? t('Centrar en el mapa') : t('Centrar en el origen');
  const onViewChange = (view) => {
    setViewInfo(view);
    if (placedRef.current) memory.remember(dim, view);
  };
  memory.lastRef.current = () => {
    const view = placedRef.current ? camera.getView() : null;
    return view && { dim, view };
  };
  const { rememberSelection } = memory;
  useEffect(() => rememberSelection(dim, selection), [rememberSelection, dim, selection]);

  // --- Lo que se dibuja ---------------------------------------------------------------

  const bpp = viewInfo?.bpp ?? DEFAULT_BPP;
  const active = useMemo(() => {
    const types = activeTypesFor(typesHere, enabled, bpp, layers.mine, typeChoices.kept);
    return onlyMarked ? { ...types, predicted: NO_TYPES, farTypes: NO_TYPES, tooFar: false } : types;
  }, [typesHere, enabled, bpp, layers.mine, typeChoices.kept, onlyMarked]);
  const onStructuresError = useCallback(
    (err, retry) =>
      fail('structures', t('No se pudieron calcular las estructuras de una parte del mapa'), err, () => {
        closeAlert('structures');
        retry();
      }),
    [fail, closeAlert],
  );
  const onTileError = useCallback(
    (err, layer) =>
      fail('tiles', layer === 'real' ? t('No se pudo dibujar una parte del mapa real') : t('No se pudo calcular una parte del mapa'), err, () => {
        closeAlert('tiles');
        mapRef.current?.retryTiles();
      }),
    [fail, closeAlert],
  );
  const predictions = useStructurePredictions(client, worldArg, dim, active.predicted, viewInfo?.rect ?? null, bpp, structures, onStructuresError);
  const items = useMemo(
    () =>
      viewInfo
        ? buildItems({ predictions, marks, orphanKeys, predictedTypes: active.predicted, markedTypes: active.marked, rect: viewInfo.rect })
        : [],
    [predictions, marks, orphanKeys, active, viewInfo],
  );
  const shownItems = useMemo(() => filterByStatus(items, statusFilter.hidden), [items, statusFilter.hidden]);
  const visibleMarkers = useMemo(() => filterHiddenMarkers(markers, statusFilter.hidden), [markers, statusFilter.hidden]);
  const shownMarkers = layers.markers ? visibleMarkers : NO_MARKERS;
  const shownOrphans = useMemo(() => filterByStatus(data.orphans, statusFilter.hidden), [data.orphans, statusFilter.hidden]);

  const viewRect = viewInfo?.viewRect ?? null;
  const zoneItems = useMemo(
    () => (viewRect ? shownItems.filter((it) => !it.orphan && inRect(viewRect, it.x, it.z)) : []),
    [shownItems, viewRect],
  );
  const zoneMarkers = useMemo(() => (viewRect ? shownMarkers.filter((m) => inRect(viewRect, m.x, m.z)) : []), [shownMarkers, viewRect]);
  // El progreso solo cuenta los tipos que se predicen a este acercamiento; si no,
  // al alejarse saldría "8 de 8" contando solo las que ya marcaste.
  const progress = useMemo(
    () => (viewRect ? progressOf(items.filter((it) => active.predicted.has(it.type)), viewRect) : EMPTY_PROGRESS),
    [items, viewRect, active],
  );
  const center = viewInfo?.center ?? null;
  const nothingInView = useSettled(
    Boolean(viewRect) && active.predicted.size > 0 && !items.some((it) => inRect(viewRect, it.x, it.z)),
    EMPTY_HINT_DELAY_MS,
  );

  const selectedItem = useMemo(() => {
    if (selection?.kind !== 'structure') return null;
    const base = selection.item;
    const predicted = predictions.find((p) => p.type === base.type && p.x === base.predX && p.z === base.predZ);
    const mob = predicted?.mob ?? base.mob; // al alejarse ya no está entre las del mapa
    return { ...toItem(base.type, base.predX, base.predZ, marks.get(selection.key), orphanKeys.has(selection.key)), ...(mob && { mob }), dim: base.dim, predicted: Boolean(predicted) };
  }, [selection, marks, orphanKeys, predictions]);
  const selectedMarker = selection?.kind === 'marker' ? markers.find((m) => m.id === selection.id) ?? null : null;

  // --- Elegir -------------------------------------------------------------------------

  const select = useCallback(
    (sel) => {
      setFoundPoint(null);
      if (sel?.kind === 'structure') setSelection({ kind: 'structure', key: sel.key, item: { ...sel.item, dim } });
      else setSelection(sel);
    },
    [dim],
  );
  const closeMenus = useCallback(() => {
    setPointMenu(null);
    setToolsMenu(null);
  }, []);

  const focusItem = useCallback(
    (item) => {
      select({ kind: 'structure', key: item.key, item });
      if (viewRect && inRect(viewRect, item.x, item.z)) return;
      camera.centerOn(item.x, item.z, Math.min(bpp, PLACE_BPP));
    },
    [select, viewRect, bpp, camera],
  );

  const goToPoint = (x, z, zoom = bpp, label = undefined) => {
    select(null);
    camera.centerOn(x, z, zoom);
    setFoundPoint({ dim, x, z, label });
  };
  /** Señala algo de adentro de la estructura elegida, que sigue elegida. */
  const showInside = ({ x, z, label }) => {
    setFoundPoint({ dim, x, z, label });
    camera.centerOn(x, z, Math.min(bpp, INSIDE_BPP));
    showMap();
    camera.reveal(x, z);
  };

  // --- Herramientas -------------------------------------------------------------------

  const centerOfView = () => {
    const { x = 0, z = 0 } = mapRef.current?.getCenter() ?? {};
    return { x, z };
  };
  /** Con el panel completo no se ve el mapa: baja a media pantalla. */
  const showMap = () => setSheet((s) => (s === 'full' ? 'half' : s));

  // Con el teclado: al elegir un ícono el foco pasa al panel, y con Esc regresa al ícono.
  const [takeFocus, setTakeFocus] = useState(false);
  const selectOnMap = useCallback(
    (sel, info) => {
      select(sel);
      if (!sel || !info?.keyboard) return;
      setTakeFocus(true);
      setSheet((s) => (s === 'peek' ? 'half' : s));
    },
    [select],
  );
  const backToMap = () => {
    showMap();
    mapRef.current?.focusSelected();
  };

  /** Lo que las herramientas necesitan para calcular (ctx en tool-views.mjs). */
  const toolWorld = useMemo(
    () => ({ world: worldArg, worldMarkers, portals: portalsOf(worldMarkers), marks, orphanKeys }),
    [worldArg, worldMarkers, marks, orphanKeys],
  );
  const [here, rememberHere, onHereElsewhere] = useHere(world.id);
  /** Desde dónde se miden las distancias de "En esta zona" y de la búsqueda. */
  const from = measureFrom(here.me, dim, center);
  const latestRef = useRef(null);
  latestRef.current = { here, dim };
  /** Qué estructura se ve justo en un punto (al tocar su pin, el punto es el suyo). */
  const shownItemsRef = useRef(shownItems);
  shownItemsRef.current = shownItems;
  const placeInfo = useCallback((p) => {
    const it = shownItemsRef.current.find((s) => s.x === p.x && s.z === p.z);
    return it ? { type: it.type, status: it.status } : {};
  }, []);
  const { routeOf, keepRoute } = useRoute(worldKeyOf(world));
  /** Con qué forma se dibujó la última zona. */
  const zoneChoiceRef = useRef({});
  /** Los bloques que caben en el lado más corto de lo que se ve. */
  const seenBlocks = () => {
    const rect = mapRef.current?.getRect();
    return rect ? Math.min(rect.x1 - rect.x0, (rect.z1 - rect.z0) * (layout === 'sheet' ? 1 - SHEET_HALF_SHOWN : 1)) : 0;
  };
  const toolSession = useMapTool({
    dim,
    client,
    world: toolWorld,
    saved: () => ({
      nearest: { ...nearestStart(here.me, dim, centerOfView()), ...toolChoice(worldKeyOf(world), 'nearest', dim) },
      base: { ...baseStart(here.me, spawnOverworld, centerOfView()), ...toolChoice(worldKeyOf(world), 'base', dim) },
      here,
      markers: { sort: here.me ? 'me' : 'center' },
      nether: netherStart(here.me),
      pick: { dim },
      route: { ...nearestStart(here.me, dim, centerOfView()), ...routeOf(dim) },
      slime: slimeStart(here.me),
      zone: { ...zoneChoiceRef.current, dim, color: suggestedColor(markers), seen: seenBlocks(), draft: unsavedZone(worldKeyOf(world)) },
    }),
    camera,
    viewRect,
    covered: layout === 'sheet',
    placeInfo,
    detailOpen: Boolean(selection),
    onCloseDetail: useCallback(() => setSelection(null), []),
    onBegin: useCallback(() => {
      closeMenus();
      select(null);
    }, [closeMenus, select]),
  });
  // La ventana compañera también cambia «Tú» y el destino: la herramienta abierta los toma.
  onHereElsewhere.current = ({ me, dest }) => toolSession.setTool((prev) => (prev?.id === 'here' ? { ...prev, me, dest } : prev));
  const { tool, begin: beginTool } = toolSession;
  // "Marcar varias": lo elegido va en la herramienta; aquí, lo que el mapa necesita para dibujarlo y cambiarlo.
  const pickTool = tool?.id === 'pick' ? tool : null;
  const picks = pickTool?.picked;
  const drag = pickTool?.drag;
  const { setTool } = toolSession;
  const picking = useMemo(
    () =>
      picks
        ? {
            keys: pickedKeys({ id: 'pick', picked: picks }),
            drag,
            onToggle: (list) => {
              setSelection(null); // si encima se veía el detalle de un marcador, se vuelve a lo que llevas
              setTool((prev) => togglePicks(prev, list));
            },
            onDrag: (next) => setTool((prev) => setDrag(prev, next)),
          }
        : null,
    [picks, drag, setTool],
  );
  /** Un recuadro con Mayús también abre la herramienta, con lo que encerró. */
  const onBox = (list) => {
    if (pickTool) {
      setSelection(null);
      setTool((prev) => togglePicks(prev, list, center));
    } else beginTool('pick', (open) => addPicks(open, list, center));
  };
  const { mark: markPicked, alert: pickAlert } = usePickMarks({ ...data, worldId: world.id, setTool, setNotice, hiddenOff: statusFilter.hidden.has('hidden') });
  const worldKey = worldKeyOf(world);
  const openToolRef = useRef({ tool: null, dim });
  useEffect(() => {
    const before = openToolRef.current;
    openToolRef.current = { tool, dim };
    rememberTool(worldKey, tool, dim);
    // Se cerró sin cambiar de dimensión: la cerraste tú (al salir del mapa esto ya no corre).
    if (before.tool && before.tool.id !== tool?.id && before.dim === dim) forgetOrigin(worldKey, before.tool.id, dim);
    if (before.tool?.id === 'zone' && tool?.id !== 'zone') forgetZone(worldKey);
    const lost = lostZone(before.tool, tool);
    if (lost) setNotice(t('Se cerró sin guardar la zona'), () => beginTool('zone', () => zoneInDim(lost, openToolRef.current.dim)));
  }, [worldKey, tool, dim, setNotice, beginTool]);
  const zoneTool = tool?.id === 'zone' ? tool : null;
  const zoneMode = zoneTool && !zoneTool.editing ? zoneTool.mode : null;
  const zoneSource = zoneTool?.source;
  const zoneSnap = zoneTool?.chunks;
  useEffect(() => {
    if (zoneMode) zoneChoiceRef.current = { source: zoneSource, mode: zoneMode, chunks: zoneSnap };
  }, [zoneMode, zoneSource, zoneSnap]);
  /** La que se está cambiando se ve como la dibuja la herramienta, no como está guardada. */
  const reshapingId = zoneTool?.editing?.id ?? null;
  const mapMarkers = useMemo(() => (reshapingId ? shownMarkers.filter((m) => m.id !== reshapingId) : shownMarkers), [shownMarkers, reshapingId]);
  // La ruta también: dura varios días de juego.
  const routeTool = tool?.id === 'route' ? tool : null;
  const routeStops = routeTool?.stops;
  const routeBack = routeTool?.back;
  useEffect(() => {
    if (routeStops) keepRoute(openToolRef.current.dim, { stops: routeStops, back: routeBack });
  }, [routeStops, routeBack, keepRoute]);
  // "Tú" y el destino se recuerdan al cambiarlos, aunque después se cierre la herramienta.
  const hereTool = tool?.id === 'here' ? tool : null;
  useEffect(() => {
    if (hereTool && (hereTool.me !== here.me || hereTool.dest !== here.dest)) rememberHere(hereTool);
  }, [hereTool, here, rememberHere]);
  const openHere = useCallback(() => {
    beginTool('here');
    setSheet((s) => (s === 'peek' ? 'half' : s));
  }, [beginTool]);
  /** "Cómo llegar": el camino hasta un lugar de esta dimensión, desde "Tú" o desde donde digas que estás. */
  const goThere = (point, info) => {
    beginTool('here', (current) => setDestination(current, point, dim, info));
    setSheet((s) => (s === 'peek' ? 'half' : s));
  };
  const overlay = useMemo(() => {
    const point = foundPoint?.dim === dim ? foundPoint : null;
    const me = meShape(here.me, dim);
    if (!point && !me) return toolSession.shapes;
    const shape = point && { kind: 'point', id: 'found', x: point.x, z: point.z, variant: 'target', label: point.label ?? `${axis('X', point.x)} · ${axis('Z', point.z)}` };
    return [...(me ? [{ ...me, onTap: openHere }] : []), ...(toolSession.shapes ?? []), ...(shape ? [shape] : [])];
  }, [toolSession.shapes, foundPoint, dim, here.me, openHere]);

  const copyToClipboard = useCallback(
    async (text, done) => setNotice((await copyText(text)) ? done : t('No se pudieron copiar las coordenadas')),
    [setNotice],
  );
  const copyCoords = (x, y, z) => {
    const text = coordsText(x, y, z);
    copyToClipboard(text, t('Coordenadas copiadas: {text}', { text }));
  };

  /** `before`: los que ya se habían guardado, si es un reintento. "Deshacer" los quita todos. */
  async function savePortals(list, before = []) {
    const { created, error } = await data.createMarkers(list);
    const all = [...before, ...created];
    if (created.length) setLayer('markers', true);
    if (!error) {
      closeAlert('portals');
      setNotice(portalsSavedNotice(all.length), all.length ? () => removePortals(all) : null);
      return;
    }
    const what = created.length ? portalsPartlySavedNotice(created.length) : t('No se pudieron guardar los portales');
    fail('portals', what, error, () => savePortals(list.slice(created.length), all));
  }

  function removePortals(list) {
    const left = [...list];
    return attempt('portals', t('No se pudieron quitar los portales'), async () => {
      while (left.length) {
        await data.removeMarker(left[0].id);
        const { id } = left.shift();
        setSelection((s) => (s?.kind === 'marker' && s.id === id ? null : s));
      }
      setNotice(portalsRemovedNotice(list.length));
    });
  }

  /** Guarda un marcador sin pasar por el diálogo ("Morí aquí"). Da null si no se pudo. `undo`: el aviso lo puede quitar. */
  async function createMarker(marker, undo = false) {
    const { created, error } = await data.createMarkers([marker]);
    if (error) {
      fail('new-marker', t('No se pudo guardar el marcador “{name}”', { name: marker.name }), error, () => createMarker(marker, undo));
      return null;
    }
    closeAlert('new-marker');
    setLayer('markers', true);
    setNotice(t('Marcador “{name}” guardado', { name: marker.name }), undo ? () => removeMarker(created[0]) : null);
    return created[0];
  }

  // --- Panel del detalle en una ventana chica (layout.js) --------------------------------

  // Elegir algo abre el panel; quitar la selección lo cierra (salvo que vuelva al resultado
  // de una herramienta).
  const selectionKey = selection ? `${selection.kind}|${selection.key ?? selection.id}` : null;
  const panel = useSidePanel(layout, selectionKey ?? tool?.id ?? null);
  // Si se escondió con el foco adentro, el foco pasa al mapa.
  useEffect(() => {
    if (panel.open) return undefined;
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active.closest('.map-panel')) mapRef.current?.focusSelected();
    });
    return () => cancelAnimationFrame(frame);
  }, [panel.open]);
  const toolStage = toolSession.stage;
  const toolStageRef = useRef(toolStage);
  toolStageRef.current = toolStage;
  useEffect(() => {
    setSheet((s) => (selectionKey ? (s === 'peek' ? 'half' : s) : toolStageRef.current === 'ready' ? s : 'peek'));
  }, [selectionKey]);
  // Mientras la herramienta espera un punto el panel queda cerrado (se ve el mapa); con el
  // resultado se abre.
  useEffect(() => {
    if (toolStage === 'wait') setSheet('peek');
    else if (toolStage === 'ready') setSheet((s) => (s === 'peek' ? 'half' : s));
  }, [toolStage, tool?.id]);
  // Al elegir varios marcadores, a media pantalla los botones de abajo taparían la lista: se abre completo.
  const pickingMarkers = tool?.id === 'markers' && Boolean(tool.picked);
  useEffect(() => {
    if (pickingMarkers) setSheet('full');
    else setSheet((s) => (s === 'full' ? 'half' : s));
  }, [pickingMarkers]);
  // Al cerrarla, el panel vuelve a como estaba.
  const beforeToolRef = useRef({ sheet, selected: Boolean(selection) });
  const hadToolRef = useRef(false);
  useEffect(() => {
    if (tool) hadToolRef.current = true;
    else if (hadToolRef.current) {
      hadToolRef.current = false;
      if (!selection) setSheet(sheetAfterTool(beforeToolRef.current));
    } else beforeToolRef.current = { sheet, selected: Boolean(selection) };
  }, [tool, sheet, selection]);

  // Si al abrirse el panel lo elegido queda tapado o fuera, el mapa se mueve para que se vea.
  const selectedPoint = selectedItem ?? selectedMarker;
  const panelOpen = layout === 'wide' ? panel.passing : layout === 'drawer' ? sheet !== 'peek' : sheet === 'half';
  const revealKey = panelOpen && selectedPoint ? selectionKey : null;
  useEffect(() => {
    if (!revealKey) return;
    if (selectedMarker?.area) {
      const rect = mapRef.current?.getRect();
      // Se tocó adentro de la zona: el mapa no se va a buscar su marcador.
      if (rect && isInSight(selectedMarker, layout === 'sheet' ? { ...rect, z1: rect.z0 + (rect.z1 - rect.z0) * (1 - SHEET_HALF_SHOWN) } : rect)) return;
    }
    camera.reveal(selectedPoint.x, selectedPoint.z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  useBackHandler(layout !== 'wide' && (Boolean(selection) || sheet !== 'peek'), () => {
    if (selection) setSelection(null);
    else setSheet('peek');
  });

  /** El título del panel, en una ventana chica. */
  const unselect = () => select(null);
  const sheetHead =
    tool && !selection
      ? toolHead(tool.id, toolSession.summary, toolSession.end)
      : selectedItem
        ? structureHead(selectedItem, spawn, unselect)
        : selectedMarker
          ? markerHead(selectedMarker, spawn, unselect)
          : zoneHead({ items: zoneItems, markers: zoneMarkers, farTypes: active.farTypes, filtered: statusFilter.filtered, onlyMarked, progress });

  // --- Guardar ------------------------------------------------------------------------

  // Un cambio que no se guardó: el mapa vuelve a lo guardado, y el aviso se queda hasta que se
  // reintenta o se cierra. Lo escrito no se pierde: sigue en los campos de su estructura.
  const [closedFailures, setClosedFailures] = useState(() => new Set());
  const openFailures = data.failures.filter((f) => !closedFailures.has(f));
  const markAlert = openFailures.length
    ? {
        id: 'marks',
        text: markFailureText(openFailures),
        onRetry: () => Promise.all(openFailures.map((f) => data.retryMark(f.id))),
        onClose: () => setClosedFailures(new Set(data.failures)),
      }
    : null;
  const failedEdit = selectedItem ? data.failures.find((f) => f.item.dim === selectedItem.dim && f.item.key === selectedItem.key) ?? null : null;

  /** Quita la posición corregida; el aviso la puede devolver. */
  const uncorrect = async (item) => {
    const { realX, realY, realZ } = item.mark;
    if (!(await data.saveMark(item, { realX: null, realY: null, realZ: null }))) return;
    setNotice(t('Regresó a donde dice el mapa'), () => data.saveMark(item, { realX, realY, realZ }));
  };

  /** Qué hay en el punto del menú: la estructura, si es una sola, o el marcador. */
  const menuItem = pointMenu && !pointMenu.markerId && !pointMenu.grouped ? shownItems.find((it) => it.x === pointMenu.x && it.z === pointMenu.z) ?? null : null;
  const menuMarker = pointMenu?.markerId ? worldMarkers.find((m) => m.id === pointMenu.markerId) ?? null : null;
  /** Cambia el estado con un aviso que lo puede deshacer: desde el menú del punto y al ocultar. */
  const setStatus = async (item, status) => {
    if (status === item.status) return;
    if (!(await data.saveMark(item, { status }))) return;
    const structure = itemName(item);
    const gone = status === 'hidden' && statusFilter.hidden.has('hidden');
    setNotice(gone ? t('{structure}: ya no se ve en el mapa. Para verla, prende «Oculto» en Filtros.', { structure }) : t('{structure}: {status}', { structure, status: statusLabel(status) }), () =>
      item.mark ? data.saveMark(item, { status: item.status }) : data.clearMark(item),
    );
  };
  const markFromMenu = (shown, status) =>
    setStatus({ ...shown, dim, predicted: predictions.some((p) => p.type === shown.type && p.x === shown.predX && p.z === shown.predZ) }, status);
  /** Lo que se edita en el detalle. Al ocultarla deja de verse: se avisa dónde encontrarla. */
  const saveFromPanel = (item, patch) => (patch.status === 'hidden' ? setStatus(item, 'hidden') : data.saveMark(item, patch));

  /** Las fotos de una estructura. before: las que tenía; quitar una se puede deshacer. */
  const savePhotos = async (item, photos, before) => {
    const ok = await data.saveMark(item, { photos });
    if (ok && photos.length < before.length) setNotice(t('Foto quitada'), () => data.saveMark(item, { photos: before }));
    return ok;
  };

  // --- Estructuras que el mapa no trae (added-structures.mjs) ---------------------------

  const knownRef = useRef(null);
  knownRef.current = { marks, orphanKeys };
  /** La del mismo tipo que el mapa ya tiene cerca de un punto. En un mundo hecho a mano lo que calcula el motor no cuenta. */
  const findSame = async ({ type, x, z }) => {
    const rect = { x0: x - SAME_BLOCKS, z0: z - SAME_BLOCKS, x1: x + SAME_BLOCKS, z1: z + SAME_BLOCKS };
    const found = seedLies ? null : await client?.call('structures', { world: worldArg, dim, types: [type], rect }).catch(() => null);
    return sameNearby({ type, x, z }, { predicted: found?.[type] ?? [], ...knownRef.current });
  };
  /** Deja una estructura como estaba: con su marca de antes, o sin ninguna. */
  const putBack = async (item, before) => {
    if (!before) setSelection((s) => (s?.kind === 'structure' && s.key === item.key ? null : s));
    if (!(await data.clearMark(item)) || !before) return;
    await data.saveMark({ ...item, mark: null }, markFields(before));
  };
  /** marked: ya tiene tu marca. */
  const showStructure = (item, status, marked = true) => {
    (marked ? showMine : showType)(item.type);
    statusFilter.onShow(status);
    focusItem(item);
  };
  const saveStructure = async (values) => {
    const item = { ...addedItem(values, knownRef.current), dim };
    const ok = await data.saveMark(item, addedPatch(values));
    setStructureDialog(null);
    if (!ok) return; // el aviso de arriba deja reintentar, con lo que se escribió
    showStructure({ ...item, x: values.x, z: values.z }, values.status);
    setNotice(t('Estructura agregada: {structure}', { structure: typeInfo(item.type).label }), () => putBack(item, item.mark));
  };
  /** "¿Es la misma?" Sí: lo que se escribió pasa a la que ya estaba. */
  const keepSame = async (same, values) => {
    const item = { ...same, dim };
    const patch = samePatch(item, values);
    const ok = !Object.keys(patch).length || (await data.saveMark(item, patch));
    setStructureDialog(null);
    if (!ok) return;
    const status = patch.status ?? item.status;
    showStructure(item, status, Boolean(item.mark) || Object.keys(patch).length > 0);
    setNotice(t('{structure}: {status}', { structure: itemName(item), status: statusLabel(status) }), Object.keys(patch).length ? () => putBack(item, item.mark) : null);
  };
  const removeStructure = async (item) => {
    const ok = await data.clearMark(item);
    if (ok) {
      setSelection(null);
      setNotice(t('Estructura quitada: {structure}', { structure: typeInfo(item.type).label }), () => data.saveMark({ ...item, mark: null }, markFields(item.mark)));
    }
    return ok;
  };

  const clearMark = async (item) => {
    const ok = await data.clearMark(item);
    if (ok) {
      setSelection(null);
      setNotice(t('Marca borrada'));
    }
    return ok;
  };

  /** Si se quitó mientras se veía (la sincronización, por ejemplo), se cierra. */
  const photoMarker = photoView?.markerId && data.markers.find((m) => m.id === photoView.markerId);
  const photoMark = photoView?.structure && marks.get(photoView.structure);
  const shownPhotos = photoMarker ? { name: photoMarker.name, photos: photoMarker.photos ?? [] } : photoMark ? { name: typeInfo(photoMark.type).label, photos: photoMark.photos ?? [] } : null;

  // Los errores de MarkerDialog se ven en el diálogo, que se queda abierto con lo escrito.
  const saveMarker = async (values, id) => {
    let m;
    if (id) m = await data.updateMarker(id, values);
    else {
      const { created, error } = await data.createMarkers([{ dim, ...values }]);
      if (error) throw error;
      m = created[0];
      setLayer('markers', true);
    }
    setMarkerDialog(null);
    select({ kind: 'marker', id: m.id });
    setNotice(id ? t('Marcador “{name}” actualizado', { name: m.name }) : t('Marcador “{name}” guardado', { name: m.name }));
  };

  // --- Zonas (zone-tool.mjs) ---------------------------------------------------------------

  /** La recién guardada, mientras dura su animación (zones.css). */
  const [freshZone, setFreshZone] = useState(/** @type {string|null} */ (null));
  useEffect(() => {
    if (!freshZone) return undefined;
    const timer = setTimeout(() => setFreshZone(null), FRESH_ZONE_MS);
    return () => clearTimeout(timer);
  }, [freshZone]);

  /**
   * Cierra "Zonas" si lo abierto es eso que se acaba de guardar. "Deshacer" y "Reintentar" pueden llegar
   * cuando ya dibujas otra: esa se queda como va. Da false si hay otra cosa abierta.
   */
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const closeZoneTool = (isIt) => {
    const open = toolRef.current;
    if (!open) return true;
    if (open.id !== 'zone' || !isIt(open)) return false;
    openToolRef.current = { ...openToolRef.current, tool: null }; // ya se guardó: no se perdió nada
    forgetZone(worldKey);
    setTool(afterSave(open));
    return true;
  };

  /** Guarda la zona dibujada o, si se estaba cambiando una, su forma nueva. Da false si no se pudo. */
  const saveZone = async (drawn, name) => {
    if (drawn.editing) return reshapeZone(worldMarkers.find((m) => m.id === drawn.editing.id) ?? { ...drawn.editing, ...drawn.editing.zone }, zonePatch(drawn));
    const { created, error } = await data.createMarkers([newZoneMarker(drawn, name)]);
    if (error) {
      fail('new-zone', t('No se pudo guardar la zona “{name}”', { name }), error, () => saveZone(drawn, name));
      return false;
    }
    const [m] = created;
    closeAlert('new-zone');
    setLayer('markers', true);
    setFreshZone(m.id);
    if (closeZoneTool((open) => !open.editing && sameZone(open.zone, drawn.zone))) {
      select({ kind: 'marker', id: m.id });
      setTakeFocus(true); // el botón o la esquina que tenía el foco ya no existe
    }
    setNotice(t('Zona “{name}” guardada', { name: m.name }), () => removeMarker(m));
    return true;
  };

  /** Le cambia la forma o el lugar a una zona; con `area: null` queda solo su marcador. El aviso la regresa. */
  const reshapeZone = (marker, patch) =>
    attempt(`marker-${marker.id}`, t('No se pudo cambiar la zona “{name}”', { name: marker.name }), async () => {
      await data.updateMarker(marker.id, patch);
      if (closeZoneTool((open) => open.editing?.id === marker.id)) {
        select({ kind: 'marker', id: marker.id });
        setTakeFocus(true);
      }
      setNotice(patch.area ? t('Zona “{name}” actualizada', { name: patch.name ?? marker.name }) : t('“{name}” quedó como un marcador', { name: marker.name }), () =>
        reshapeZone({ ...marker, ...patch }, { x: marker.x, z: marker.z, area: marker.area, ...(patch.name && { name: marker.name }) }),
      );
    });

  const startReshape = (marker) => beginTool('zone', () => editZone(marker));
  const showWholeZone = (marker) => {
    camera.fit(zoneCorners(marker), ZONE_FIT);
    showMap();
  };

  // "Pegar una lista": todos o ninguno, y un solo "Deshacer". El error se ve en el diálogo.
  const savePasted = async (list, leftover) => {
    const created = await data.createMarkerBatch(list);
    rememberLeftover(world.id, leftover.text);
    setPasteList(null);
    setLayer('markers', true);
    const here = created.filter((m) => m.dim === dim);
    const shown = here.length ? here : created.filter((m) => m.dim === created[0].dim);
    select(null);
    toolData.onShowPoints(shown[0].dim, shown);
    setNotice(pastedNotice(created.length, leftover.lines), () => removePasted(created));
  };
  const removePasted = (list) =>
    attempt('paste-list', t('No se pudieron quitar los marcadores de la lista'), async () => {
      const ids = list.map((m) => m.id);
      await data.removeMarkerBatch(ids);
      setSelection((s) => (s?.kind === 'marker' && ids.includes(s.id) ? null : s));
      setNotice(pastedUndoneNotice(ids.length));
    });

  // "Morí aquí" desde Inicio o la guía: el marcador queda como destino de "Estoy aquí".
  const saveDeath = async (values) => {
    const { created, error } = await data.createMarkers([values]);
    if (error) throw error;
    const [m] = created;
    setLayer('markers', true);
    setMarkerDialog(null);
    beginTool('here', (current) => setDestination(current, m, m.dim, { markerId: m.id, death: true }));
    switchDim(m.dim, { cx: m.x + 0.5, cz: m.z + 0.5, bpp: Math.min(bpp, PLACE_BPP) });
    setSheet((s) => (s === 'peek' ? 'half' : s));
    setNotice(t('Marcador “{name}” guardado', { name: m.name }));
  };

  // Cambio rápido desde el panel del marcador (por ahora, el color).
  const restyleMarker = (marker, patch) =>
    attempt(`marker-${marker.id}`, t('No se pudo cambiar el marcador “{name}”', { name: marker.name }), () => data.updateMarker(marker.id, patch));

  /** Ocultar un marcador, o volver a mostrarlo. */
  const hideMarker = (marker, hidden) =>
    attempt(`marker-${marker.id}`, t('No se pudo cambiar el marcador “{name}”', { name: marker.name }), async () => {
      await data.updateMarker(marker.id, { hidden });
      const gone = hidden && statusFilter.hidden.has('hidden');
      setNotice(
        gone
          ? t('El marcador “{name}” ya no se ve en el mapa. Para verlo, prende «Oculto» en Filtros.', { name: marker.name })
          : hidden
            ? t('Marcador “{name}” oculto', { name: marker.name })
            : t('El marcador “{name}” se ve otra vez', { name: marker.name }),
        () => hideMarker(marker, !hidden),
      );
    });

  const removeMarker = (marker) =>
    attempt(`marker-${marker.id}`, t('No se pudo borrar el marcador “{name}”', { name: marker.name }), async () => {
      await data.removeMarker(marker.id);
      setSelection((s) => (s?.kind === 'marker' && s.id === marker.id ? null : s));
      setNotice(t('Marcador “{name}” borrado', { name: marker.name }), () => restoreMarker(marker));
    });

  /** "Deshacer" un borrado (marker-undo.mjs). */
  const restoreMarker = (marker) =>
    attempt(`marker-${marker.id}`, t('No se pudo recuperar el marcador “{name}”', { name: marker.name }), async () => {
      const { created, error } = await data.createMarkers([markerCopy(marker)]);
      if (error) throw error;
      const [m] = created;
      const now = latestRef.current; // pueden haber pasado segundos desde que se borró
      if (now.here.dest?.markerId === marker.id) rememberHere(withMarkerId(now.here, marker.id, m.id));
      toolSession.setTool((prev) => withMarkerId(prev, marker.id, m.id));
      if (m.dim === now.dim) select({ kind: 'marker', id: m.id });
      setNotice(t('Marcador “{name}” recuperado', { name: marker.name }));
    });

  /** Cambia la categoría o el color de varios (la lista de marcadores); el aviso lo regresa. */
  const changeMarkers = (list, patch) => {
    const { ids, undo } = planChange(list, patch);
    if (!ids.length) return undefined;
    return attempt('marker-list', t('No se pudieron cambiar los marcadores'), async () => {
      await data.updateMarkerBatch(ids, patch);
      setNotice(tn(ids.length, '{n} marcador cambiado', '{n} marcadores cambiados'), () =>
        attempt('marker-list', t('No se pudieron regresar los marcadores a como estaban'), async () => {
          for (const step of undo) await data.updateMarkerBatch(step.ids, step.patch);
          setNotice(tn(ids.length, '{n} marcador quedó como estaba', '{n} marcadores quedaron como estaban'));
        }),
      );
    });
  };

  const removeMarkers = (list) =>
    attempt('marker-list', t('No se pudieron borrar los marcadores'), async () => {
      const ids = list.map((m) => m.id);
      await data.removeMarkerBatch(ids);
      setSelection((s) => (s?.kind === 'marker' && ids.includes(s.id) ? null : s));
      setNotice(tn(ids.length, '{n} marcador borrado', '{n} marcadores borrados'), () => restoreMarkers(list));
    });

  const restoreMarkers = (list) =>
    attempt('marker-list', t('No se pudieron recuperar los marcadores'), async () => {
      const created = await data.createMarkerBatch(list.map(markerCopy));
      const { here: now } = latestRef.current;
      const i = list.findIndex((m) => m.id === now.dest?.markerId);
      if (i >= 0) rememberHere(withMarkerId(now, list[i].id, created[i].id));
      setNotice(tn(created.length, '{n} marcador recuperado', '{n} marcadores recuperados'));
    });

  // Las fotos se ven en Respaldos: donde no existe esa pantalla, no hay botón.
  const canSnapshot = screenAvailable('backups', caps) && Boolean(atlas.snapshots?.save);
  const saveSnapshot = () =>
    attempt('snapshot', t('No se pudo guardar la foto'), async () => {
      const shot = await mapRef.current.snapshot();
      await atlas.snapshots.save(world.id, { dim, genVersion: world.genVersion, ...shot.rect, scale: shot.bpp, png: shot.png });
      setNotice(t('Foto del mapa guardada. La ves en Respaldos, en “Fotos del mapa”.'));
    });

  // --- Cambiar de dimensión y buscar -----------------------------------------------------

  const { changeDim: changeToolDim } = toolSession;
  const switchDim = useCallback(
    (next, target) => {
      if (next === dim && !target) return;
      const cur = camera.getView();
      if (cur && placedRef.current) memory.remember(dim, cur);
      let v = target ?? memory.viewOf(next);
      if (!v && cur) {
        if (dim === 'overworld' && next === 'nether') v = { cx: cur.cx / 8, cz: cur.cz / 8, bpp: cur.bpp };
        else if (dim === 'nether' && next === 'overworld') v = { cx: cur.cx * 8, cz: cur.cz * 8, bpp: cur.bpp };
        else {
          const s = spawnForDim(spawnOverworld, next);
          v = { cx: (s?.x ?? 0) + 0.5, cz: (s?.z ?? 0) + 0.5, bpp: cur.bpp };
        }
        // La primera vez en una dimensión de un mundo hecho a mano: el centro de lo que hay.
        const saved = custom ? real.index?.dims[next] : null;
        if (saved) v = { cx: (saved.x0 + saved.x1) / 2, cz: (saved.z0 + saved.z1) / 2, bpp: cur.bpp };
      }
      if (v) camera.setView(v);
      if (next !== dim) {
        select(null);
        closeMenus();
        changeToolDim(next);
        setDim(next);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dim, spawnOverworld, custom, real.index, camera, select, closeMenus, changeToolDim],
  );

  const showType = (type) => {
    if (!typeChoices.isOn(type)) typeChoices.set(type, true);
  };
  /** Para ver una que ya tiene tu marca no se prende su tipo, que traería todas las calculadas. */
  const showMine = (type) => {
    if (!typeChoices.isOn(type)) setLayer('mine', true);
  };

  // Un marcador o una nota de la búsqueda puede estar en otra dimensión: se elige cuando llegan
  // sus datos. Si su tipo o su estado estaba oculto en los filtros, se vuelve a mostrar.
  const [pendingPick, setPendingPick] = useState(null);
  useEffect(() => {
    if (!pendingPick || pendingPick.dim !== dim || !data.ready) return;
    setPendingPick(null);
    if (pendingPick.kind === 'marker') {
      setLayer('markers', true);
      if (markers.find((m) => m.id === pendingPick.markerId)?.hidden) statusFilter.onShow('hidden');
      if (pendingPick.markerId) select({ kind: 'marker', id: pendingPick.markerId });
      return;
    }
    const { x, z, type } = pendingPick;
    const m = [...marks.values()].find((k) => (type == null || k.type === type) && ((k.predX === x && k.predZ === z) || (k.realX === x && k.realZ === z)));
    if (!m) return;
    const key = markKey(m.type, m.predX, m.predZ);
    showMine(m.type);
    statusFilter.onShow(m.status);
    select({ kind: 'structure', key, item: toItem(m.type, m.predX, m.predZ, m, orphanKeys.has(key)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPick, dim, data.ready, marks]);

  const onSearchPick = (r) => {
    if (r.kind === 'coords') {
      goToPoint(r.x, r.z, Math.min(bpp, PLACE_BPP));
      return;
    }
    if (r.kind === 'structure') {
      focusItem(r.item);
      return;
    }
    const v = { cx: r.x + 0.5, cz: r.z + 0.5, bpp: Math.min(bpp, PLACE_BPP) };
    if (r.dim && r.dim !== dim) switchDim(r.dim, v);
    else camera.setView(v);
    const zone = r.kind === 'marker' ? worldMarkers.find((m) => m.id === r.markerId && m.area) : null;
    if (zone) camera.fit(zoneCorners(zone), ZONE_FIT);
    setPendingPick({ ...r, dim: r.dim ?? dim });
  };

  // Lo que pidió otra pantalla al abrir el mapa, o la búsqueda (map-intent.mjs). Se hace una vez, cuando ya se
  // sabe dónde está la vista y, para buscar una estructura, cuáles calcula el motor aquí.
  const placed = measured && (custom ? real.status !== 'loading' : Boolean(memory.view || spawnOverworld || spawnState.error));
  const typesReady = typesState.value?.dim === dim;
  // Con el motor o la base caídos no se puede: se suelta. Si se quedara esperando, regresaría a
  // su dimensión a cada rato o se haría solo mucho después.
  const engineDown = Boolean(engineError || typesState.error);
  const intentStuck = Boolean(intent) && ((Boolean(data.error) && !data.ready) || (engineDown && (!placed || Boolean(intent.target))));
  useEffect(() => {
    if (!intentStuck) return;
    onIntentDone?.();
    setNotice(t('El mapa no abrió bien y no se pudo hacer lo que pediste. Inténtalo otra vez.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intentStuck]);
  useEffect(() => {
    if (!intent || intentStuck || !placed || !data.ready) return;
    const next = intentDim(intent, dim);
    if (next !== dim) {
      switchDim(next);
      return;
    }
    if (intent.type === 'tool' && intent.target) {
      if (!typesReady) return;
      const problem = targetProblem(intent.target, { dim, genVersion: world.genVersion, types: typesHere });
      if (problem) {
        onIntentDone?.();
        setNotice(problem);
        return;
      }
    }
    onIntentDone?.();
    if (intent.type === 'layer' && intent.layer === 'real' && !hasReal) {
      askForReal();
      return;
    }
    runIntent(intent);
    const said = intentNotice(intent, world.genVersion);
    if (said) setNotice(said);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent, intentStuck, placed, data.ready, dim, typesReady]);

  /** Se pidió ver el mapa real y este mundo no tiene, o no está en este dispositivo. */
  function askForReal() {
    if (canLink) openLink();
    else if (world.realMap) setNotice(t('El mapa real de este mundo todavía no está en este dispositivo.'));
    else if (caps.sync) setNotice(t('El mapa real se agrega con la app de la PC y llega aquí solo, con la sincronización.'));
    else setNotice(t('El mapa real no se puede ver en la versión web, solo en la app de la PC y en la de Android.'));
  }

  /** Una estructura para compartir. Si la corregiste o la agregaste, va tu posición: a los demás el mapa no se la marca ahí. */
  const structurePlace = (item) =>
    item.moved || item.orphan || item.added ? { dim, x: item.x, z: item.z, name: itemName(item) } : { dim, x: item.predX, z: item.predZ, type: item.type };

  function runIntent(asked) {
    switch (asked.type) {
      case 'tool':
        if (asked.target) forgetOrigin(worldKey, asked.tool, dim);
        beginTool(asked.tool, intentStart(asked, world.genVersion));
        break;
      case 'pick':
        onSearchPick(asked.pick);
        break;
      case 'place': {
        const { x, z, type, name } = asked.place;
        const zoom = Math.min(bpp, PLACE_BPP);
        if (type && isKnownType(type)) {
          const mark = marks.get(markKey(type, x, z)) ?? null;
          if (mark) {
            showMine(type);
            statusFilter.onShow(mark.status);
          } else showType(type);
          const item = toItem(type, x, z, mark);
          select({ kind: 'structure', key: item.key, item });
          camera.centerOn(item.x, item.z, zoom);
        } else goToPoint(x, z, zoom, name ?? undefined);
        break;
      }
      case 'marker':
        setMarkerDialog({ ...centerOfView(), y: null, atCenter: asked.initial?.x == null, ...asked.initial });
        break;
      case 'structure':
        setStructureDialog({ ...centerOfView(), y: null, atCenter: true });
        break;
      case 'companion':
        openCompanion();
        break;
      case 'paste-list':
        openPasteList(asked.text);
        break;
      case 'death':
        setMarkerDialog(deathDraft(here.me, dim, new Date()));
        break;
      case 'goto':
        setGoTo(centerOfView());
        break;
      case 'spawn':
        goHome();
        break;
      case 'search':
        setSearchAsk({ text: asked.text ?? '', key: Date.now() });
        break;
      case 'filters':
        setFilterKey((n) => n + 1);
        break;
      case 'layer':
        if (asked.layer === 'terrain' || asked.layer === 'real') {
          if (style !== asked.layer) setStyle(asked.layer);
          if (asked.layer === 'real' && realHere) findRealMap();
        } else if (asked.layer !== 'slimes') setLayer(asked.layer, true);
        else {
          if (!slimes) toggleSlimes();
          const v = camera.getView();
          if (v && v.bpp > SLIME_MAX_BPP) camera.setView({ ...v, bpp: SLIME_MAX_BPP });
        }
        break;
      case 'zone':
        select(null);
        setSheet((s) => (s === 'peek' ? 'half' : s));
        panel.show();
        break;
      case 'point-menu':
        setPointMenu(mapRef.current.getCenter());
        break;
      default:
    }
  }

  /** La ventana compañera (ADR 0039). Sale en una orilla de la pantalla: el aviso dice que ya está. */
  async function openCompanion() {
    const opened = await attempt('companion', t('No se pudo abrir la ventana compañera'), () => atlas.companion.open());
    if (opened) setNotice(t('La ventana compañera ya está abierta, siempre encima. Arrástrala a donde no estorbe.'));
  }

  /** Lo que explica una ficha: aquí mismo si es del mapa; si solo se lee, su página. */
  function openCard(feature) {
    const { screen, page, intent: does } = feature.open;
    const returnTo = { screen: 'map', label: t('Mapa') };
    if (screen === 'map' && does) setFound(does);
    else if (feature.category === 'guides' || page) onNavigate('guide', { page: page ?? feature.id, returnTo });
    else openFeature(feature, { world, onNavigate, returnTo });
  }

  /** Sin texto, sigue con lo que quedó sin entender la vez pasada. */
  function openPasteList(text = leftoverOf(world.id)) {
    setMarkerDialog(null);
    setPasteList({ text });
  }

  /** Centra otra dimensión en un punto (o esta, si ya es la que se ve). */
  const viewAt = (p) => ({ cx: p.x + 0.5, cz: p.z + 0.5, bpp: Math.min(bpp, PLACE_BPP) });

  const canReadPlayer = caps.localWorlds && Boolean(world.sourceFolder);
  const readPlayer = useMemo(() => (canReadPlayer ? () => atlas.worlds.player(world.id) : null), [canReadPlayer, world.id]);

  /** Con qué se cuenta lo que hay dentro de una zona (use-zone-contents.js). */
  const zoneContents = { client, world: worldArg, dim, typesHere, enabled, mine: layers.mine, kept: typeChoices.kept, onlyMarked, marks, orphanKeys, hidden: statusFilter.hidden, markers: visibleMarkers };

  /** Lo que tapa el panel de abajo. */
  const covered = layout === 'sheet' && sheet !== 'peek' ? SHEET_HALF_SHOWN : 0;
  const seen = useMemo(() => ({ items: seenItems(shownItems, viewRect, covered), rect: seenRect(viewRect, covered) }), [shownItems, viewRect, covered]);

  /** Lo que los paneles de las herramientas necesitan (ver ToolPanel.jsx). */
  const toolData = {
    dim,
    seen,
    farTypes: active.farTypes,
    marksReady: data.ready,
    routeStops: () => routeOf(dim)?.stops ?? [],
    onMarkPicked: markPicked,
    onAddToRoute: (stops, said) => {
      beginTool('route', (open) => addStops(open, stops));
      if (said) setNotice(said);
    },
    genVersion: world.genVersion,
    client,
    typesHere,
    enabled,
    worldMarkers,
    me: here.me,
    readPlayer,
    spawn: spawnOverworld,
    doubt: seedLies ? seedDoubt() : null,
    center,
    centerOfView,
    onDim: (next, p) => switchDim(next, p && viewAt(p)),
    onShowPoints: (next, points) => {
      if (next !== dim) switchDim(next);
      // Dos portales que se estorban suelen estar a pocos bloques en el mapa.
      if (points.length > 1) camera.fit(points, { minBpp: 0.2 });
      else camera.fit([points[0]], { minBpp: 1 });
      showMap();
    },
    onShowMap: showMap,
    onOpenStructure: (item) => {
      select({ kind: 'structure', key: item.key, item });
      setTakeFocus(true); // el botón que se tocó ya no existe
    },
    onNewMarker: (initial, markerDim) => {
      if (markerDim !== dim) switchDim(markerDim, viewAt(initial));
      setMarkerDialog(initial);
    },
    onCreateMarker: (marker) => createMarker(marker),
    onSaveSpot: (marker) => createMarker(marker, true),
    onShowMarker: (m) => {
      onSearchPick({ kind: 'marker', markerId: m.id, dim: m.dim, x: m.x, z: m.z });
      setTakeFocus(true);
      showMap();
    },
    zoneItems,
    onGo: goThere,
    onChangeMarkers: changeMarkers,
    onRemoveMarkers: removeMarkers,
    onPasteList: () => openPasteList(),
    onSavePortals: savePortals,
    onSaveZone: saveZone,
    zoneContents,
    touch: isTouch(),
    onNether: (from, to, info) =>
      beginTool('nether', (current) =>
        setNetherPoint(setNetherPoint(current, 'from', pointFromView(from, from.dim), { markerId: ME_ID }), 'to', pointFromView(to, to.dim), info),
      ),
    onCopy: copyToClipboard,
  };

  const closeMarkerDialog = useCallback(() => setMarkerDialog(null), []);
  const closePasteList = useCallback(() => setPasteList(null), []);
  const closeGoTo = useCallback(() => setGoTo(null), []);
  const closeStructureDialog = useCallback(() => setStructureDialog(null), []);
  const closeLink = useCallback(() => setLinking(false), []);
  const closePointMenu = useCallback(() => setPointMenu(null), []);
  const closeToolsMenu = useCallback(() => setToolsMenu(null), []);

  // Capas que no son estructuras, en el mismo panel de filtros.
  const filterExtras = [
    { key: 'markers', label: t('Mis marcadores'), on: layers.markers, icon: <MarkerShape width={22} height={26} />, hint: markers.some((m) => m.area) ? t('Con tus zonas') : null, onToggle: () => setLayer('markers') },
    { key: 'mine', label: t('Mis estructuras'), on: layers.mine, icon: <PinImage look={{ type: 'village', status: 'found' }} size={32} />, hint: t('Aunque su tipo esté apagado'), title: t('Las que marcaste o agregaste se ven aunque apagues su tipo'), onToggle: () => setLayer('mine') },
    ...(custom && dim !== 'end'
      ? []
      : [{ key: 'spawn', label: dim === 'end' ? t('Centro del End') : t('Spawn'), on: layers.spawn, icon: <Icon name="spawn" size={24} />, onToggle: () => setLayer('spawn') }]),
    ...(dim === 'overworld'
      ? [
          {
            key: 'slimes',
            label: t('Chunks de slimes'),
            on: slimes,
            icon: <PixelIcon rows={LAYER_PIXEL_ICONS.slime_chunks} size={32} />,
            hint: slimes && bpp > SLIME_MAX_BPP ? t('Acércate para verlos') : null,
            onToggle: toggleSlimes,
          },
        ]
      : []),
    { key: 'grid', label: t('Cuadrícula'), on: layers.grid, icon: <Icon name="grid" size={24} />, hint: t('Con coordenadas'), onToggle: () => setLayer('grid') },
  ];
  const zoneTypeFilter = useMemo(
    () => ({ types: typesHere, enabled, farTypes: active.farTypes, onlyMarked, onToggle: typeChoices.toggle }),
    [typesHere, enabled, active.farTypes, onlyMarked, typeChoices.toggle],
  );

  // Con el panel de abajo va fuera del mapa: adentro, el panel lo taparía (map.css).
  const toast = (
    <div className="map-toast" role="status" aria-live="polite" data-map-overlay data-empty={notice ? undefined : 'true'}>
      <span>{notice?.text}</span>
      {notice?.undo && (
        <button type="button" className="map-toast-undo" onClick={undoNotice}>
          {t('Deshacer')}
        </button>
      )}
    </div>
  );

  return (
    <div className="map-screen">
      <MapHeader
        world={world}
        spawn={spawnOverworld}
        dim={dim}
        onDim={(d) => {
          onIntentDone?.(); // quien cambia de dimensión a mano ya decidió a dónde va
          switchDim(d);
        }}
        search={
          <MapSearch
            worldId={world.id}
            genVersion={world.genVersion}
            gameVersion={world.gameVersion}
            dim={dim}
            scope={{ types: typesHere, enabled, farTypes: active.farTypes, items: zoneItems, center: from, fromMe: Boolean(from?.me), onlyMarked }}
            onPick={onSearchPick}
            onShowType={showType}
            onDo={setFound}
            onPasteList={openPasteList}
            onGuide={(to) => onNavigate('guide', { ...to, returnTo: { screen: 'map', label: t('Mapa') } })}
            onFeature={openCard}
            ask={searchAsk}
          />
        }
        onAddMarker={() => setMarkerDialog({ ...centerOfView(), y: null, atCenter: true })}
      />
      <MapBanner custom={custom} real={real} on={settings?.showRealMap !== false} canLink={canLink} onLink={openLink} />
      <MapAlerts alerts={[markAlert, pickAlert, ...alerts.map((a) => ({ ...a, onClose: () => closeAlert(a.id) }))].filter(Boolean)} />
      {returnTo && (
        <button type="button" className="map-return" onClick={returnTo.onReturn}>
          <Icon name="back" size={18} />
          {t('Volver a «{label}»', { label: returnTo.label })}
        </button>
      )}
      <div className="map-body" data-sheet={sheet} data-panel={panel.open ? undefined : 'closed'} ref={bodyRef}>
        {tileStore && (
          <MapView
            ref={mapRef}
            client={client}
            world={worldArg}
            dim={dim}
            tileStore={tileStore}
            realStore={realStore}
            realMap={shownReal}
            readRealTile={readRealTile}
            showSeed={showSeed}
            initialView={memory.view ?? { cx: 0.5, cz: 0.5, bpp: DEFAULT_BPP }}
            items={shownItems}
            markers={mapMarkers}
            zoneDraft={toolSession.draw}
            freshZone={freshZone}
            statusFilter={statusFilter}
            legendOpen={legendOpen}
            onToggleLegend={toggleLegend}
            steady={layout === 'wide'}
            spawn={spawn && layers.spawn ? { x: spawn.x, z: spawn.z, label: spawn.aria } : null}
            selection={selection}
            onSelect={selectOnMap}
            showChunkGrid={Boolean(settings?.showChunkGrid)}
            showGridLines={layers.grid}
            showSlimeChunks={slimes && dim === 'overworld'}
            showTerrain={terrain}
            highlight={highlight}
            onViewChange={onViewChange}
            onTileError={onTileError}
            onCenterSpawn={goHome}
            homeLabel={homeLabel}
            onGoTo={() => setGoTo(centerOfView())}
            onSnapshot={canSnapshot ? saveSnapshot : undefined}
            measure={toolSession.measure}
            pick={toolSession.pick}
            onCancelTool={tool ? toolSession.cancel : undefined}
            overlay={overlay}
            covered={covered}
            picking={picking}
            onBox={!tool || pickTool ? onBox : undefined}
            onToggleMeasure={() => (tool?.id === 'measure' ? toolSession.end() : toolSession.begin('measure'))}
            onOpenTools={(anchor) => {
              setPointMenu(null);
              setToolsMenu((m) => (m ? null : anchor));
            }}
            toolsOpen={Boolean(toolsMenu)}
            onPointMenu={(p) => {
              setToolsMenu(null);
              setPointMenu(p);
            }}
            menuPoint={pointMenu}
            touch={isTouch()}
            label={shownReal ? t('Mapa real · {dimension}', { dimension: DIM_LABELS()[dim] }) : t('Mapa de la semilla · {dimension}', { dimension: DIM_LABELS()[dim] })}
          >
            <StructureFilter
              views={filterViews}
              here={{ dim, types: typesHere, settings }}
              sections={sections}
              enabled={enabled}
              farTypes={active.farTypes}
              onToggleType={typeChoices.toggle}
              onShowAll={typeChoices.showAll}
              onHideAll={typeChoices.hideAll}
              statuses={statusFilter}
              extras={filterExtras}
              gridOn={layers.grid}
              stylePicker={
                styles.length > 1 && (
                  <MapStylePicker styles={styles} value={style} onChange={setStyle} readAt={hasReal ? world.realMap.readAt : null} onUpdate={canLink ? openLink : undefined} />
                )
              }
              biomePicker={showSeed && <BiomePicker client={client} dim={dim} genVersion={world.genVersion} value={highlight} onChange={setHighlight} />}
              chip={highlight && <BiomeChip biome={highlight} onClear={() => setHighlight(null)} />}
              seed={seedLies ? { on: seedStructures, onToggle: toggleSeedStructures } : null}
              openKey={filterKey}
              emptyHint={nothingInView && center ? emptyViewHint({ dim, bpp, center }) : null}
              onFind={(type) => setFound(findIntent({ kind: 'structure', id: type, dim }))}
            />
            {layout === 'wide' && (
              <button
                type="button"
                className="map-panel-toggle"
                data-map-overlay
                data-spot="map-panel"
                data-grid={layers.grid ? 'true' : undefined}
                aria-expanded={panel.open}
                aria-label={panel.open ? t('Esconder el panel') : t('Mostrar el panel')}
                title={panel.open ? t('Esconder el panel') : t('Mostrar el panel')}
                onClick={panel.toggle}
              >
                <Icon name="panel" size={18} />
              </button>
            )}
            {(engineError || data.error) && (
              <div className="map-error" role="alert" data-map-overlay>
                <Icon name="warning" size={18} />
                <span>
                  {engineError
                    ? t('No se pudo cargar el motor del mapa. {message}', { message: engineError.message ?? '' })
                    : t('No se pudieron leer tus marcas: {error}', { error: data.error })}
                </span>
              </div>
            )}
            {layout !== 'sheet' && toast}
            {pointMenu && (
              <MapContextMenu
                point={pointMenu}
                item={menuItem}
                marker={menuMarker}
                items={pointMenuItems(dim, tool, { biome: showSeed ? pointMenu.biome : null, highlight, share: !world.isCustomMap, taken: Boolean(menuItem), marker: menuMarker })}
                onMark={data.ready ? (status) => {
                  setPointMenu(null);
                  markFromMenu(menuItem, status);
                } : undefined}
                onAction={(id, p) => {
                  setPointMenu(null);
                  if (id === 'highlight') {
                    setHighlight(pointMenu.biome === highlight ? null : pointMenu.biome);
                    return;
                  }
                  if (id === 'marker') setMarkerDialog({ x: p.x, y: null, z: p.z });
                  else if (id === 'structure') setStructureDialog({ x: p.x, y: null, z: p.z });
                  else if (id === 'hide') hideMarker(menuMarker, !menuMarker.hidden);
                  else if (id === 'death') setMarkerDialog(deathDraft(here.me, dim, new Date(), p));
                  else if (id === 'copy') copyCoords(p.x, null, p.z);
                  else if (id === 'share') setSharing(menuItem ? structurePlace(menuItem) : { dim, x: p.x, z: p.z, name: menuMarker?.name ?? null });
                  else if (id === 'pick') beginTool('pick', (open) => (menuItem ? addPicks(open, [menuItem]) : open));
                  else toolSession.fromMenu(id, p);
                }}
                onClose={closePointMenu}
              />
            )}
            {toolsMenu && (
              <MapToolsMenu
                anchor={toolsMenu}
                dim={dim}
                active={tool?.id ?? null}
                onStart={(id) => {
                  setToolsMenu(null);
                  if (DIALOG_ITEMS.includes(id)) runIntent({ type: id });
                  else if (tool?.id !== id) toolSession.begin(id);
                }}
                onClose={closeToolsMenu}
              />
            )}
          </MapView>
        )}
        <MapSheet layout={layout} state={sheet} onChange={setSheet} head={sheetHead}>
          {tool && !selection ? (
            <ToolPanel session={toolSession} data={toolData} />
          ) : (
            <DetailPanel
              before={
                tool ? (
                  <button type="button" className="map-tool-back" onClick={() => setSelection(null)}>
                    <Icon name="back" size={18} />
                    {t('Volver a «{label}»', { label: toolDef(tool.id).label })}
                  </button>
                ) : null
              }
              item={selectedItem}
              inside={
                selectedItem && (
                  <InsideSection client={client} world={worldArg} dim={dim} item={selectedItem} onShow={showInside} onCopy={copyCoords} />
                )
              }
              zonePart={
                selectedMarker?.area && (
                  <ZoneDetail
                    marker={selectedMarker}
                    contents={zoneContents}
                    onReshape={startReshape}
                    onShowWhole={showWholeZone}
                    onRemoveArea={(m) => reshapeZone(m, { x: m.x, z: m.z, area: null })}
                    onPickItem={(item) => {
                      focusItem(item);
                      setTakeFocus(true); // el botón que se tocó ya no existe
                    }}
                    onPickMarker={(m) => {
                      select({ kind: 'marker', id: m.id });
                      setTakeFocus(true);
                    }}
                  />
                )
              }
              marker={selectedMarker}
              unsaved={failedEdit && !failedEdit.clear ? failedEdit.patch : null}
              ready={data.ready}
              wait={marksWait}
              takeFocus={takeFocus}
              onFocusTaken={() => setTakeFocus(false)}
              onBackToMap={tool ? undefined : backToMap}
              genVersion={world.genVersion}
              spawn={spawn}
              from={from}
              compact={layout !== 'wide'}
              progress={progress}
              zoneItems={zoneItems}
              zoneMarkers={zoneMarkers}
              onAllMarkers={worldMarkers.length ? () => beginTool('markers') : undefined}
              onPickMany={pickTool ? undefined : () => beginTool('pick')}
              orphans={shownOrphans}
              hiddenByZoom={active.tooFar}
              statusFiltered={statusFilter.filtered}
              typeFilter={zoneTypeFilter}
              selection={selection}
              onSave={saveFromPanel}
              onSavePhotos={savePhotos}
              onRetrySave={() => failedEdit && data.retryMark(failedEdit.id)}
              onUncorrect={uncorrect}
              onClearMark={clearMark}
              onAddStructure={data.ready ? () => runIntent({ type: 'structure' }) : undefined}
              onRemoveStructure={removeStructure}
              onHideMarker={hideMarker}
              onCopy={copyCoords}
              onGo={goThere}
              onShare={world.isCustomMap ? undefined : (what) => setSharing(what.key ? structurePlace(what) : { dim: what.dim, x: what.x, z: what.z, name: what.name })}
              onMarkerHere={(p) => setMarkerDialog(p)}
              onEditMarker={(m) => setMarkerDialog({ ...m })}
              onRemoveMarker={removeMarker}
              onRestyleMarker={restyleMarker}
              onOpenPhoto={(what, index) => setPhotoView(what.key ? { structure: what.key, index } : { markerId: what.id, index })}
              onSelect={select}
              onFocusItem={focusItem}
            />
          )}
        </MapSheet>
        {layout === 'sheet' && toast}
      </div>
      {markerDialog && (
        <MarkerDialog initial={markerDialog} dimLabel={DIM_LABELS()[dim]} onSubmit={(values) => (markerDialog.death ? saveDeath(values) : saveMarker(values, markerDialog.id))} onPasteList={() => openPasteList()} onClose={closeMarkerDialog} />
      )}
      {structureDialog && data.ready && (
        <StructureDialog
          initial={structureDialog}
          dim={dim}
          dimLabel={DIM_LABELS()[dim]}
          findSame={findSame}
          onSubmit={saveStructure}
          onUseSame={keepSame}
          onClose={closeStructureDialog}
        />
      )}
      {goTo && (
        <GoToDialog
          initial={goTo}
          dimLabel={DIM_LABELS()[dim]}
          onGo={(x, z) => {
            setGoTo(null);
            goToPoint(x, z);
          }}
          onClose={closeGoTo}
        />
      )}
      {shownPhotos?.photos[photoView.index] && <PhotoViewer {...shownPhotos} index={photoView.index} onIndex={(index) => setPhotoView({ ...photoView, index })} onClose={() => setPhotoView(null)} />}
      <RealMapDialog world={linking ? world : null} onClose={closeLink} onLinked={onLinked} />
      <ShareDialog share={sharing && { world, place: sharing }} onClose={() => setSharing(null)} />
      {pasteList && <PasteListDialog text={pasteList.text} dim={dim} markers={worldMarkers} onSave={savePasted} onClose={closePasteList} />}
    </div>
  );
}

/** @param {import('../map/mark-saver.mjs').MarkFailure[]} failures */
function markFailureText(failures) {
  const [f] = failures;
  if (failures.length > 1) return t('No se guardaron los cambios de {count} estructuras: {error}', { count: failures.length, error: f.error });
  const place = `${itemName(f.item)} (${axis('X', f.item.predX)}, ${axis('Z', f.item.predZ)})`;
  return f.clear ? t('No se pudo borrar la marca de {place}: {error}', { place, error: f.error }) : t('No se guardó el cambio en {place}: {error}', { place, error: f.error });
}
