// Pantalla del mapa (diseño: docs/design/canvas/Main.dc.html).
//
// Props: { world, settings, onNavigate, onSettingsChanged, params, dataVersion } (ver ui/src/screens/README.md).
// - Cuando sube dataVersion (una sincronización trajo cambios) se vuelven a leer las marcas
//   y los marcadores sin vaciar el mapa.
// - El mapa se calcula siempre con world.genVersion, nunca con la versión más nueva
//   del motor (AGENTS.md, regla 4).
// - Las marcas del usuario se leen y guardan con window.atlas.marks; las que ya no
//   coinciden con ninguna predicción se muestran como huérfanas (regla 5).
// - Qué se ve lo deciden los filtros (StructureFilter sobre el mapa y los tipos de "En esta
//   zona"): cada tipo de estructura por separado, mis marcadores, spawn, chunks de slimes
//   y cuadrícula. Los chunks de slimes son un ajuste: cambiarlos aquí también los cambia en
//   Ajustes (onSettingsChanged).
// - En el teléfono el mapa ocupa toda la pantalla y el detalle es un panel que sube
//   desde abajo (MapSheet); "atrás" quita la selección o baja el panel.
// - Clic derecho (o mantener el dedo) en el mapa abre el menú de ese punto
//   (MapContextMenu): agregar un marcador ahí, medir desde ahí, lo de cada herramienta y
//   copiar las coordenadas.
// - Herramientas del mapa (map-tools.mjs): "Medir" (su botón) y las del botón
//   "Herramientas": atajo por el Nether y chunk de slimes más cercano. Hay una abierta a la
//   vez (`tool`); su panel va en lugar del detalle y lo que dibuja, sobre el mapa. Mientras
//   espera un punto, un clic lo da en vez de elegir. Esc, Atrás o cerrar su panel la cierran.
//   Elegir un pin con una herramienta abierta muestra su detalle con "Volver a …".
// - Desde Herramientas, "Ver en el mapa" llega como params (tool-handoff.mjs): abre esa
//   herramienta una vez y muestra sus puntos.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCapabilities } from '../api/capabilities.js';
import { useBackHandler } from '../components/back-button.js';
import { usePhoneLayout } from '../components/phone.js';
import { createEngineClient } from '../map/engine-client.mjs';
import { Icon, MarkerShape, PixelIcon } from '../map/icons.jsx';
import { pickPoint, pointFromView, pointMenuItems, setNetherPoint, startTool, toolAfterDimChange, toolAfterMenu, toolDef, waitFor } from '../map/map-tools.mjs';
import { netherCopyText, netherShapes, netherSummary, netherToolPlan, portalMarkersToSave, portalsSavedNotice } from '../map/nether-tool.mjs';
import { slimeCopyText, slimeResult, slimeShapes, slimeSummary } from '../map/slime-tool.mjs';
import { handoffFocus, toolFromHandoff } from '../map/tool-handoff.mjs';
import MapView, { SLIME_MAX_BPP, createTileStore } from '../map/MapView.jsx';
import {
  buildItems,
  coordsText,
  filterByStatus,
  indexMarks,
  markKey,
  markPayload,
  onlyUnchecked,
  orphanMarks,
  parseHiddenStatuses,
  progressOf,
  toItem,
  toggleStatus,
} from '../map/marks.mjs';
import { LAYER_PIXEL_ICONS } from '../map/pixel-icons.mjs';
import { DIM_LABELS, statusLabel, typeInfo } from '../map/structure-types.mjs';
import { activeTypesFor, filterSections } from '../map/type-filter.mjs';
import { useEngineValue, useStructurePredictions } from '../map/use-structures.mjs';
import { inRect } from '../map/view.mjs';
import { measureSummary, movePoint, removeLastPoint } from '../map/measure.mjs';
import { markerName } from './tools/text.js';
import { useWorldMarkers } from './tools/useWorldMarkers.js';
import DetailPanel from './map/DetailPanel.jsx';
import { GoToDialog, MarkerDialog } from './map/Dialogs.jsx';
import MapContextMenu from './map/MapContextMenu.jsx';
import MapHeader from './map/MapHeader.jsx';
import MapSheet, { SHEET_HALF_SHOWN } from './map/MapSheet.jsx';
import MapToolsMenu from './map/MapToolsMenu.jsx';
import MeasurePanel from './map/MeasurePanel.jsx';
import NetherToolPanel from './map/NetherToolPanel.jsx';
import SlimeToolPanel from './map/SlimeToolPanel.jsx';
import StructureFilter from './map/StructureFilter.jsx';
import { useMapLayers, useSettingSwitch, useTypeChoices } from './map/use-map-filters.js';
import './map/map.css';
import './map/map-filters.css';
import './map/map-tools.css';

const DEFAULT_BPP = 2;
const FOCUS_BPP = 1;
/** Acercamiento al mostrar el chunk de slimes: de 4 pixeles por bloque (el chunk mide 64) a 2 bloques por pixel. */
const SLIME_FOCUS_MIN_BPP = 0.25;
const SLIME_FOCUS_MAX_BPP = 2;
const EMPTY_PROGRESS = { total: 0, checked: 0, counts: {}, pct: 0 };
const STORAGE_HIDDEN = 'atlas.map.hiddenStatuses';
/** Params de "Ver en el mapa" ya usados: cada uno abre su herramienta una sola vez. */
const usedHandoffs = new WeakSet();

/** Estados ocultos en el mapa; se recuerdan entre sesiones en este equipo. */
function useHiddenStatuses() {
  const [hidden, setHidden] = useState(() => {
    try {
      return parseHiddenStatuses(localStorage.getItem(STORAGE_HIDDEN));
    } catch {
      return new Set();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HIDDEN, JSON.stringify([...hidden]));
    } catch {
      // Sin almacenamiento local el filtro dura solo mientras la app está abierta.
    }
  }, [hidden]);
  return [hidden, setHidden];
}

/** Motor en workers y caché de cuadros, compartidos entre mundos mientras la pantalla esté abierta. */
function useEngineClient(enabled) {
  const [state, setState] = useState({ client: null, tileStore: null, error: null });
  useEffect(() => {
    if (!enabled) return undefined;
    const client = createEngineClient();
    const tileStore = createTileStore();
    setState({ client, tileStore, error: null });
    const off = client.onFailure((error) => setState((s) => (s.client === client ? { ...s, error } : s)));
    client
      .call('info', {}, { priority: -1000 })
      .catch((error) => setState((s) => (s.client === client ? { ...s, error } : s)));
    return () => {
      off();
      client.dispose();
      tileStore.clear();
    };
  }, [enabled]);
  return state;
}

function spawnForDim(spawn, dim) {
  if (dim === 'end') return { x: 0, z: 0, label: 'del centro del End', aria: 'Centro del End' };
  if (!spawn) return null;
  if (dim === 'nether') {
    return { x: Math.floor(spawn.x / 8), z: Math.floor(spawn.z / 8), label: 'del spawn', aria: 'Spawn del mundo, en coordenadas del Nether' };
  }
  return { x: spawn.x, z: spawn.z, label: 'del spawn', aria: 'Spawn del mundo' };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Respaldo para cuando el portapapeles moderno no está disponible.
    const back = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    back?.focus?.();
    return ok;
  }
}

function EmptyState({ onNavigate }) {
  const caps = useCapabilities();
  return (
    <div className="map-screen map-screen-empty">
      <div className="map-empty">
        <Icon name="world" size={40} strokeWidth={1.6} />
        <h1>Todavía no hay un mundo abierto</h1>
        <p>
          {caps.localWorlds
            ? 'Agrega un mundo de tu PC, o escribe la seed de uno de Xbox, para ver su mapa.'
            : 'Agrega un mundo escribiendo su seed para ver su mapa.'}
        </p>
        <button type="button" className="map-btn-primary" onClick={() => onNavigate?.('worlds')}>
          Ir a Mis mundos
        </button>
      </div>
    </div>
  );
}

export default function MapScreen({ world, settings, onNavigate, onSettingsChanged, params = null, dataVersion = 0 }) {
  const engine = useEngineClient(Boolean(world));
  if (!world) return <EmptyState onNavigate={onNavigate} />;
  return (
    <WorldMap
      key={`${world.id}|${world.genVersion}|${world.seed}`}
      world={world}
      settings={settings}
      onSettingsChanged={onSettingsChanged}
      client={engine.client}
      tileStore={engine.tileStore}
      engineError={engine.error}
      params={params}
      dataVersion={dataVersion}
    />
  );
}

function WorldMap({ world, settings, onSettingsChanged, client, tileStore, engineError, params, dataVersion }) {
  const atlas = window.atlas;
  const mapRef = useRef(null);
  const worldArg = useMemo(() => ({ seed: world.seed, genVersion: world.genVersion }), [world.seed, world.genVersion]);

  const [dim, setDim] = useState('overworld');
  const typeChoices = useTypeChoices(settings);
  const [layers, setLayer] = useMapLayers();
  const [viewInfo, setViewInfo] = useState(null);
  const [selection, setSelection] = useState(null);
  const [markerDialog, setMarkerDialog] = useState(null);
  const [goTo, setGoTo] = useState(null);
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState(null);
  const [hiddenStatuses, setHiddenStatuses] = useHiddenStatuses();
  const phone = usePhoneLayout();
  const [sheet, setSheet] = useState('peek');
  const bodyRef = useRef(null);
  /** Menú del punto abierto: { x, z, sx, sy, markerId? } o null. */
  const [pointMenu, setPointMenu] = useState(null);
  /** Menú del botón "Herramientas" abierto: { sx, sy } del botón, o null. */
  const [toolsMenu, setToolsMenu] = useState(null);
  /** Herramienta abierta (map-tools.mjs) o null. */
  const [tool, setTool] = useState(null);
  const measuring = tool?.id === 'measure';

  const onSlimeError = useCallback((err) => setNotice(`No se pudo cambiar el ajuste: ${err?.message ?? err}`), []);
  const [slimes, toggleSlimes] = useSettingSwitch(settings, 'showSlimeChunks', onSettingsChanged, onSlimeError);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  // --- Datos del motor ------------------------------------------------------------

  const spawnState = useEngineValue(() => client?.call('spawn', { world: worldArg }, { priority: -200 }) ?? null, [client, worldArg]);
  const spawnOverworld = spawnState.value;
  const spawn = useMemo(() => spawnForDim(spawnOverworld, dim), [spawnOverworld, dim]);

  const typesState = useEngineValue(
    () => client?.call('typesHere', { world: worldArg, dim }, { priority: -150 }) ?? null,
    [client, worldArg, dim],
  );
  const typesHere = useMemo(() => typesState.value ?? [], [typesState.value]);
  const sections = useMemo(() => filterSections(typesHere), [typesHere]);
  const enabled = useMemo(() => new Set(typesHere.filter((t) => typeChoices.isOn(t))), [typesHere, typeChoices]);

  // Al abrir el mundo, el mapa se centra en el spawn en cuanto se conoce.
  const centeredRef = useRef(false);
  useEffect(() => {
    if (!spawnOverworld || centeredRef.current) return;
    centeredRef.current = true;
    if (dim === 'overworld') mapRef.current?.centerOn(spawnOverworld.x, spawnOverworld.z);
  }, [spawnOverworld, dim]);

  // --- Marcas y marcadores ----------------------------------------------------------

  const [marks, setMarks] = useState(() => new Map());
  const marksRef = useRef(marks);
  const marksDimRef = useRef(null);
  const [markers, setMarkers] = useState([]);
  /** De qué dimensión son los `markers` cargados (null mientras llegan). */
  const [markersDim, setMarkersDim] = useState(null);
  /** Mundo y dimensión ya cargados: volver a leerlos (dataVersion) no vacía el mapa mientras llegan. */
  const loadedRef = useRef(null);

  useEffect(() => {
    let alive = true;
    const loadKey = `${world.id}|${dim}`;
    if (loadedRef.current !== loadKey) {
      marksDimRef.current = null;
      marksRef.current = new Map();
      setMarks(marksRef.current);
      setMarkers([]);
      setMarkersDim(null);
      setLoadError(null);
    }
    Promise.all([atlas.marks.list(world.id, dim), atlas.markers.list(world.id, dim)]).then(
      ([markList, markerList]) => {
        if (!alive) return;
        marksRef.current = indexMarks(markList);
        marksDimRef.current = dim;
        loadedRef.current = loadKey;
        setMarks(marksRef.current);
        setMarkers(markerList ?? []);
        setMarkersDim(dim);
      },
      (err) => alive && setLoadError(String(err?.message ?? err)),
    );
    return () => {
      alive = false;
    };
  }, [atlas, world.id, dim, dataVersion]);

  // Marcadores de todas las dimensiones, para las herramientas (los portales del Nether, por
  // ejemplo). Los de esta dimensión son los del mapa, así se ven al momento los cambios.
  const [markersRev, setMarkersRev] = useState(0);
  const { markers: fetchedMarkers } = useWorldMarkers(world.id, dataVersion + markersRev);
  const worldMarkers = useMemo(
    () => (markersDim === dim ? [...fetchedMarkers.filter((m) => m.dim !== dim), ...markers] : fetchedMarkers),
    [fetchedMarkers, markers, markersDim, dim],
  );

  // Marcas huérfanas: las que ya no coinciden con una predicción de world.genVersion.
  const markKeys = useMemo(() => [...marks.keys()].sort().join(';'), [marks]);
  const [orphanKeys, setOrphanKeys] = useState(() => new Set());
  const orphanKeysRef = useRef(orphanKeys);
  orphanKeysRef.current = orphanKeys;
  useEffect(() => {
    const list = [...marksRef.current.values()];
    if (!client || !list.length) {
      setOrphanKeys((s) => (s.size ? new Set() : s));
      return undefined;
    }
    let alive = true;
    client
      .call('checkMarks', { world: worldArg, dim, marks: list.map(({ type, predX, predZ }) => ({ type, predX, predZ })) }, { priority: -150 })
      .then((ok) => {
        if (!alive || !ok) return;
        const s = new Set();
        list.forEach((m, i) => {
          if (!ok[i]) s.add(markKey(m.type, m.predX, m.predZ));
        });
        setOrphanKeys(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client, worldArg, dim, markKeys]);

  // --- Lo que se dibuja ---------------------------------------------------------------

  const bpp = viewInfo?.bpp ?? DEFAULT_BPP;
  const active = useMemo(() => activeTypesFor(typesHere, enabled, bpp), [typesHere, enabled, bpp]);
  const predictions = useStructurePredictions(client, worldArg, dim, active.predicted, viewInfo?.rect ?? null);
  const items = useMemo(
    () =>
      viewInfo
        ? buildItems({ predictions, marks, orphanKeys, predictedTypes: active.predicted, markedTypes: active.marked, rect: viewInfo.rect })
        : [],
    [predictions, marks, orphanKeys, active, viewInfo],
  );
  const shownItems = useMemo(() => filterByStatus(items, hiddenStatuses), [items, hiddenStatuses]);
  const shownMarkers = layers.markers ? markers : [];
  const statusFilter = useMemo(
    () => ({
      hidden: hiddenStatuses,
      onToggle: (status) => setHiddenStatuses((h) => toggleStatus(h, status)),
      onOnlyUnchecked: () => setHiddenStatuses(onlyUnchecked()),
      onShowAll: () => setHiddenStatuses(new Set()),
    }),
    [hiddenStatuses, setHiddenStatuses],
  );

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
  const orphans = useMemo(
    () => orphanMarks(marks, orphanKeys).map((m) => ({ ...toItem(m.type, m.predX, m.predZ, m, true), dim })),
    [marks, orphanKeys, dim],
  );

  const selectedItem = useMemo(() => {
    if (selection?.kind !== 'structure') return null;
    const base = selection.item;
    return { ...toItem(base.type, base.predX, base.predZ, marks.get(selection.key), orphanKeys.has(selection.key)), dim: base.dim };
  }, [selection, marks, orphanKeys]);
  const selectedMarker = selection?.kind === 'marker' ? markers.find((m) => m.id === selection.id) ?? null : null;

  // --- Panel de abajo (teléfono) ------------------------------------------------------

  // Elegir algo abre el panel a media pantalla; quitar la selección lo baja (salvo que vuelva
  // al resultado de una herramienta).
  const selectionKey = selection ? `${selection.kind}|${selection.key ?? selection.id}` : null;
  /** En qué va la herramienta: 'wait' si espera un punto, 'ready' si ya tiene su resultado. */
  const toolStage = tool ? (tool.waiting ? 'wait' : 'ready') : null;
  const toolStageRef = useRef(toolStage);
  toolStageRef.current = toolStage;
  useEffect(() => {
    setSheet((s) => (selectionKey ? (s === 'peek' ? 'half' : s) : toolStageRef.current === 'ready' ? s : 'peek'));
  }, [selectionKey]);
  // Mientras la herramienta espera un punto el panel queda abajo (se ve el mapa); con el
  // resultado sube a media pantalla.
  useEffect(() => {
    if (toolStage === 'wait') setSheet('peek');
    else if (toolStage === 'ready') setSheet((s) => (s === 'peek' ? 'half' : s));
  }, [toolStage, tool?.id]);

  // Si el panel tapa lo elegido, el mapa se mueve para que se vea arriba del panel.
  const selectedPoint = selectedItem ?? selectedMarker;
  const revealKey = phone && sheet === 'half' ? selectionKey : null;
  useEffect(() => {
    if (!revealKey || !selectedPoint) return;
    mapRef.current?.reveal(selectedPoint.x, selectedPoint.z, (bodyRef.current?.clientHeight ?? 0) * SHEET_HALF_SHOWN);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  useBackHandler(phone && (Boolean(selection) || sheet !== 'peek'), () => {
    if (selection) setSelection(null);
    else setSheet('peek');
  });

  // --- Herramientas (map-tools.mjs) -------------------------------------------------------

  const beginTool = useCallback((id) => {
    setPointMenu(null);
    setToolsMenu(null);
    setSelection(null);
    setTool(startTool(id));
  }, []);
  const endTool = useCallback(() => {
    setTool(null);
    setToolsMenu(null);
  }, []);
  // Esc, Atrás y cerrar: si encima de la herramienta se ve el detalle de un pin, se vuelve a
  // ella; si no, se cierra.
  const cancelTool = useCallback(() => {
    if (selection) setSelection(null);
    else endTool();
  }, [selection, endTool]);
  useBackHandler(phone && Boolean(tool), cancelTool);
  // Esc cierra la herramienta (si el foco está en el mapa, MapView ya lo atendió).
  useEffect(() => {
    if (!tool) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest?.('dialog, input, textarea, select')) return;
      cancelTool();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tool, cancelTool]);

  // Un clic o toque en el mapa mientras la herramienta espera un punto.
  const pick = useMemo(
    () => (tool?.waiting ? { onPick: (p, info) => setTool((t) => pickPoint(t, p, dim, info)) } : null),
    [tool?.waiting, dim],
  );
  const measure = useMemo(
    () =>
      measuring
        ? { points: tool.points, onMove: (i, p) => setTool((t) => (t?.id === 'measure' ? { ...t, points: movePoint(t.points, i, p) } : t)) }
        : null,
    [measuring, tool],
  );

  const markerOf = useCallback((id) => worldMarkers.find((m) => m.id === id) ?? null, [worldMarkers]);
  const portals = useMemo(
    () => worldMarkers.filter((m) => m.category === 'portal').map((m) => ({ id: m.id, name: m.name, x: m.x, z: m.z, dim: m.dim })),
    [worldMarkers],
  );
  // Lugares para el atajo: los de la superficie y después los del Nether.
  const netherPlaces = useMemo(
    () => [...worldMarkers.filter((m) => m.dim === 'overworld'), ...worldMarkers.filter((m) => m.dim === 'nether')],
    [worldMarkers],
  );
  const netherResult = useMemo(() => (tool?.id === 'nether' ? netherToolPlan(tool, portals) : null), [tool, portals]);
  const portalNames = useMemo(() => {
    const name = (id) => {
      const m = id ? markerOf(id) : null;
      return m ? markerName(m) : null;
    };
    return tool?.id === 'nether' ? { fromName: name(tool.fromId), toName: name(tool.toId) } : {};
  }, [tool, markerOf]);
  const portalsToSave = useMemo(
    () => (netherResult ? portalMarkersToSave(netherResult.planned, netherResult.matches, portalNames) : []),
    [netherResult, portalNames],
  );
  const slime = useMemo(() => (tool?.id === 'slime' ? slimeResult(tool.origin) : null), [tool]);
  const overlay = useMemo(() => {
    if (tool?.id === 'nether') return netherShapes(tool, netherResult?.plan ?? null, dim);
    if (tool?.id === 'slime' && dim === 'overworld') return slimeShapes(tool, slime);
    return null;
  }, [tool, netherResult, slime, dim]);

  // Mover el mapa para mostrar lo de una herramienta. Si el mapa todavía no está, se hace
  // en cuanto aparezca (al llegar desde Herramientas).
  const pendingFocusRef = useRef(null);
  const viewInfoRef = useRef(viewInfo);
  viewInfoRef.current = viewInfo;
  const coverBottom = () => (phone ? (bodyRef.current?.clientHeight ?? 0) * SHEET_HALF_SHOWN : 0);
  const focusTool = useCallback((f) => {
    if (mapRef.current && viewInfoRef.current) f(mapRef.current);
    else pendingFocusRef.current = f;
  }, []);
  useEffect(() => {
    const f = pendingFocusRef.current;
    if (!f || !mapRef.current || !viewInfo) return;
    pendingFocusRef.current = null;
    f(mapRef.current);
  }, [viewInfo]);

  // El chunk de slimes se centra en cuanto se calcula (y con "Centrar en el chunk"), lo más
  // cerca que se pueda sin perder de vista el punto de partida: el punto y su reflejo
  // alrededor del chunk dejan al chunk en el centro.
  const origin = tool?.id === 'slime' ? tool.origin : null;
  const focusSlime = useCallback(() => {
    if (!slime?.found || !origin) return;
    const c = slime.center;
    const pts = [origin, { x: 2 * c.x - origin.x, z: 2 * c.z - origin.z }, { x: slime.x0, z: slime.z0 }, { x: slime.x1, z: slime.z1 }];
    focusTool((map) => map.fit(pts, { coverBottom: coverBottom(), minBpp: SLIME_FOCUS_MIN_BPP, maxBpp: SLIME_FOCUS_MAX_BPP }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slime, origin, focusTool, phone]);
  const slimeKey = slime?.found && origin ? `${slime.cx},${slime.cz}|${origin.x},${origin.z}` : null;
  useEffect(() => {
    if (slimeKey) focusSlime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slimeKey]);

  // "Ver en el mapa" desde Herramientas: abre esa herramienta una vez, sin centrar en el spawn.
  useEffect(() => {
    if (!params || usedHandoffs.has(params)) return;
    const t = toolFromHandoff(params, world.id);
    if (!t) return;
    usedHandoffs.add(params);
    centeredRef.current = true;
    setTool(t);
    const pts = handoffFocus(t);
    if (pts.length > 1) focusTool((map) => map.fit(pts, { coverBottom: coverBottom() }));
    else if (pts.length === 1) focusTool((map) => map.centerOn(pts[0].x, pts[0].z));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, world.id]);

  const [savingPortals, setSavingPortals] = useState(false);
  const savePortals = useCallback(async () => {
    if (!portalsToSave.length || savingPortals) return;
    setSavingPortals(true);
    const created = [];
    let error = null;
    try {
      for (const data of portalsToSave) created.push(await atlas.markers.create(world.id, data));
    } catch (err) {
      error = err;
    }
    setSavingPortals(false);
    if (created.length) {
      setMarkers((list) => [...list, ...created.filter((m) => m.dim === dim)]);
      setMarkersRev((r) => r + 1);
      setLayer('markers', true);
    }
    const why = error?.message ?? error;
    setNotice(
      !error
        ? portalsSavedNotice(created.length)
        : created.length
          ? `${portalsSavedNotice(created.length)}. Los demás no: ${why}`
          : `No se pudieron guardar los portales: ${why}`,
    );
  }, [atlas, world.id, dim, portalsToSave, savingPortals, setLayer]);

  const copyToolText = useCallback(async (text, done) => {
    setNotice((await copyText(text)) ? done : 'No se pudieron copiar las coordenadas');
  }, []);

  const toolSummary = !tool
    ? null
    : tool.id === 'measure'
      ? measureSummary(tool.points, dim)
      : tool.id === 'nether'
        ? netherSummary(tool, netherResult?.plan ?? null)
        : slimeSummary(tool, slime);

  const sheetSummary = tool && !selection
    ? toolSummary
    : selectedItem
    ? `${typeInfo(selectedItem.type).label} · ${selectedItem.orphan ? 'Huérfana' : statusLabel(selectedItem.status)}`
    : selectedMarker
      ? `Mi marcador · ${selectedMarker.name}`
      : `En esta zona: ${zoneItems.length} ${zoneItems.length === 1 ? 'estructura' : 'estructuras'} · ${progress.checked} de ${progress.total} revisadas`;

  // --- Acciones -----------------------------------------------------------------------

  const select = useCallback(
    (sel) => {
      if (sel?.kind === 'structure') setSelection({ kind: 'structure', key: sel.key, item: { ...sel.item, dim } });
      else setSelection(sel);
    },
    [dim],
  );

  const focusItem = useCallback(
    (item) => {
      select({ kind: 'structure', key: item.key, item });
      if (viewRect && inRect(viewRect, item.x, item.z)) return;
      mapRef.current?.centerOn(item.x, item.z, Math.min(bpp, FOCUS_BPP * 2));
    },
    [select, viewRect, bpp],
  );

  const saveSeqRef = useRef(new Map());
  const saveMark = useCallback(
    async (item, patch) => {
      const d = item.dim ?? dim;
      const local = marksDimRef.current === d;
      const latest = local ? marksRef.current.get(item.key) ?? null : item.mark;
      const orphan = local ? orphanKeysRef.current.has(item.key) : item.orphan;
      const payload = markPayload({ ...item, mark: latest, orphan }, patch, { dim: d, genVersion: world.genVersion });
      if (local) {
        const next = new Map(marksRef.current);
        next.set(item.key, { ...(latest ?? {}), ...payload, updatedAt: new Date().toISOString() });
        marksRef.current = next;
        setMarks(next);
      }
      const seqKey = `${d}|${item.key}`;
      const seq = (saveSeqRef.current.get(seqKey) ?? 0) + 1;
      saveSeqRef.current.set(seqKey, seq);
      try {
        const saved = await atlas.marks.set(world.id, payload);
        if (saveSeqRef.current.get(seqKey) !== seq || !saved || marksDimRef.current !== d) return;
        const next = new Map(marksRef.current);
        next.set(item.key, saved);
        marksRef.current = next;
        setMarks(next);
      } catch (err) {
        setNotice(`No se pudo guardar el cambio: ${err?.message ?? err}`);
      }
    },
    [atlas, world.id, world.genVersion, dim],
  );

  const clearMark = useCallback(
    async (item) => {
      const d = item.dim ?? dim;
      try {
        await atlas.marks.clear(world.id, { dim: d, type: item.type, predX: item.predX, predZ: item.predZ });
        if (marksDimRef.current === d) {
          const next = new Map(marksRef.current);
          next.delete(item.key);
          marksRef.current = next;
          setMarks(next);
        }
        setSelection(null);
        setNotice('Marca borrada');
      } catch (err) {
        setNotice(`No se pudo borrar la marca: ${err?.message ?? err}`);
      }
    },
    [atlas, world.id, dim],
  );

  const copyCoords = useCallback(async (x, y, z) => {
    const text = coordsText(x, y, z);
    setNotice((await copyText(text)) ? `Coordenadas copiadas: ${text}` : 'No se pudieron copiar las coordenadas');
  }, []);

  const viewsRef = useRef({});
  const switchDim = useCallback(
    (next, target) => {
      if (next === dim && !target) return;
      const cur = mapRef.current?.getView();
      if (cur) viewsRef.current[dim] = cur;
      let v = target ?? viewsRef.current[next];
      if (!v && cur) {
        if (dim === 'overworld' && next === 'nether') v = { cx: cur.cx / 8, cz: cur.cz / 8, bpp: cur.bpp };
        else if (dim === 'nether' && next === 'overworld') v = { cx: cur.cx * 8, cz: cur.cz * 8, bpp: cur.bpp };
        else {
          const s = spawnForDim(spawnOverworld, next);
          v = { cx: (s?.x ?? 0) + 0.5, cz: (s?.z ?? 0) + 0.5, bpp: cur.bpp };
        }
      }
      if (v) mapRef.current?.setView(v);
      if (next !== dim) {
        setSelection(null);
        setPointMenu(null);
        setToolsMenu(null);
        setTool((t) => toolAfterDimChange(t, next));
        setDim(next);
      }
    },
    [dim, spawnOverworld],
  );

  const centerSpawn = useCallback(() => {
    if (spawn) mapRef.current?.centerOn(spawn.x, spawn.z);
  }, [spawn]);

  // Búsqueda: centra el mapa en el resultado (cambiando de dimensión si hace falta) y lo elige.
  // Si su tipo estaba oculto en los filtros, se vuelve a mostrar.
  const pendingPickRef = useRef(null);
  const showTypeRef = useRef(null);
  showTypeRef.current = (type) => {
    if (!typeChoices.isOn(type)) typeChoices.set(type, true);
  };
  const resolvePick = useCallback(() => {
    const r = pendingPickRef.current;
    if (!r || r.dim !== dim || marksDimRef.current !== dim) return;
    pendingPickRef.current = null;
    if (r.kind === 'marker') {
      setLayer('markers', true);
      if (r.markerId) setSelection({ kind: 'marker', id: r.markerId });
      return;
    }
    for (const m of marksRef.current.values()) {
      const atPred = m.predX === r.x && m.predZ === r.z;
      const atReal = m.realX === r.x && m.realZ === r.z;
      if ((r.type == null || m.type === r.type) && (atPred || atReal)) {
        const key = markKey(m.type, m.predX, m.predZ);
        showTypeRef.current(m.type);
        setSelection({ kind: 'structure', key, item: { ...toItem(m.type, m.predX, m.predZ, m, orphanKeysRef.current.has(key)), dim } });
        return;
      }
    }
  }, [dim]);
  useEffect(() => resolvePick(), [resolvePick, marks, markers]);

  const onSearchPick = useCallback(
    (r) => {
      const v = { cx: r.x + 0.5, cz: r.z + 0.5, bpp: Math.min(bpp, FOCUS_BPP * 2) };
      pendingPickRef.current = r;
      if (r.dim && r.dim !== dim) switchDim(r.dim, v);
      else {
        mapRef.current?.setView(v);
        resolvePick();
      }
    },
    [bpp, dim, switchDim, resolvePick],
  );

  const centerOfView = () => {
    const v = mapRef.current?.getView();
    return v ? { x: Math.floor(v.cx), z: Math.floor(v.cz) } : { x: 0, z: 0 };
  };

  const saveMarker = useCallback(
    async (data, id) => {
      if (id) {
        const m = await atlas.markers.update(id, data);
        setMarkers((list) => list.map((x) => (x.id === id ? m : x)));
        setMarkerDialog(null);
        setSelection({ kind: 'marker', id });
        setNotice(`Marcador “${m.name}” actualizado`);
        return;
      }
      const m = await atlas.markers.create(world.id, { dim, ...data });
      setMarkers((list) => [...list, m]);
      setMarkerDialog(null);
      setLayer('markers', true);
      setSelection({ kind: 'marker', id: m.id });
      setNotice(`Marcador “${m.name}” guardado`);
    },
    [atlas, world.id, dim],
  );

  // Cambio rápido desde el panel del marcador (por ahora, el color).
  const restyleMarker = useCallback(
    async (marker, patch) => {
      try {
        const m = await atlas.markers.update(marker.id, patch);
        setMarkers((list) => list.map((x) => (x.id === m.id ? m : x)));
      } catch (err) {
        setNotice(`No se pudo cambiar el marcador: ${err?.message ?? err}`);
      }
    },
    [atlas],
  );

  const removeMarker = useCallback(
    async (marker) => {
      try {
        await atlas.markers.remove(marker.id);
        setMarkers((list) => list.filter((x) => x.id !== marker.id));
        setSelection(null);
        setNotice(`Marcador “${marker.name}” borrado`);
      } catch (err) {
        setNotice(`No se pudo borrar el marcador: ${err?.message ?? err}`);
      }
    },
    [atlas],
  );

  const saveSnapshot = useCallback(async () => {
    try {
      const shot = await mapRef.current.snapshot();
      await atlas.snapshots.save(world.id, { dim, genVersion: world.genVersion, ...shot.rect, scale: shot.bpp, png: shot.png });
      setNotice('Foto del mapa guardada');
    } catch (err) {
      setNotice(`No se pudo guardar la foto: ${err?.message ?? err}`);
    }
  }, [atlas, world.id, world.genVersion, dim]);

  const closeMarkerDialog = useCallback(() => setMarkerDialog(null), []);
  const closeGoTo = useCallback(() => setGoTo(null), []);
  const closePointMenu = useCallback(() => setPointMenu(null), []);
  const closeToolsMenu = useCallback(() => setToolsMenu(null), []);

  const center = viewInfo ? { x: Math.floor(viewInfo.cx), z: Math.floor(viewInfo.cz) } : null;

  // Capas que no son estructuras, en el mismo panel de filtros.
  const filterExtras = [
    { key: 'markers', label: 'Mis marcadores', on: layers.markers, icon: <MarkerShape width={22} height={26} />, onToggle: () => setLayer('markers') },
    { key: 'spawn', label: dim === 'end' ? 'Centro del End' : 'Spawn', on: layers.spawn, icon: <Icon name="spawn" size={24} />, onToggle: () => setLayer('spawn') },
    ...(dim === 'overworld'
      ? [
          {
            key: 'slimes',
            label: 'Chunks de slimes',
            on: slimes,
            icon: <PixelIcon rows={LAYER_PIXEL_ICONS.slime_chunks} size={32} />,
            hint: slimes && bpp > SLIME_MAX_BPP ? 'Acércate para verlos' : null,
            onToggle: toggleSlimes,
          },
        ]
      : []),
    { key: 'grid', label: 'Cuadrícula', on: layers.grid, icon: <Icon name="grid" size={24} />, hint: 'Con coordenadas', onToggle: () => setLayer('grid') },
  ];
  const zoneTypeFilter = useMemo(
    () => ({ types: typesHere, enabled, farTypes: active.farTypes, onToggle: typeChoices.toggle }),
    [typesHere, enabled, active.farTypes, typeChoices.toggle],
  );

  return (
    <div className="map-screen">
      <MapHeader
        world={world}
        spawn={spawnOverworld}
        dim={dim}
        onDim={(d) => switchDim(d)}
        onSearchPick={onSearchPick}
        onAddMarker={() => setMarkerDialog({ ...centerOfView(), y: null })}
      />
      {world.isCustomMap && (
        <p className="map-banner" role="note">
          <Icon name="warning" size={16} />
          Este mundo viene de un mapa descargado: las estructuras predichas pueden no estar donde dice el mapa.
        </p>
      )}
      <div className="map-body" ref={bodyRef}>
        {tileStore && (
          <MapView
            ref={mapRef}
            client={client}
            world={worldArg}
            dim={dim}
            tileStore={tileStore}
            initialView={{ cx: 0.5, cz: 0.5, bpp: DEFAULT_BPP }}
            items={shownItems}
            markers={shownMarkers}
            statusFilter={statusFilter}
            spawn={spawn && layers.spawn ? { x: spawn.x, z: spawn.z, label: spawn.aria } : null}
            selection={selection}
            onSelect={select}
            showChunkGrid={Boolean(settings?.showChunkGrid)}
            showGridLines={layers.grid}
            showSlimeChunks={slimes && dim === 'overworld'}
            onViewChange={setViewInfo}
            onCenterSpawn={centerSpawn}
            onGoTo={() => setGoTo(centerOfView())}
            onSnapshot={atlas.snapshots?.save ? saveSnapshot : undefined}
            measure={measure}
            pick={pick}
            onCancelTool={tool ? cancelTool : undefined}
            overlay={overlay}
            onToggleMeasure={() => (measuring ? endTool() : beginTool('measure'))}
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
            label={`Mapa de la seed · ${DIM_LABELS[dim]}`}
          >
            <StructureFilter
              sections={sections}
              enabled={enabled}
              farTypes={active.farTypes}
              onToggleType={typeChoices.toggle}
              onShowAll={typeChoices.showAll}
              onHideAll={typeChoices.hideAll}
              extras={filterExtras}
              gridOn={layers.grid}
            />
            {(engineError || loadError) && (
              <div className="map-error" role="alert" data-map-overlay>
                <Icon name="warning" size={18} />
                <span>
                  {engineError
                    ? `No se pudo cargar el motor del mapa. ${engineError.message ?? ''}`
                    : `No se pudieron leer tus marcas: ${loadError}`}
                </span>
              </div>
            )}
            <div className="map-toast" role="status" aria-live="polite" data-map-overlay data-empty={notice ? undefined : 'true'}>
              {notice}
            </div>
            {pointMenu && (
              <MapContextMenu
                point={pointMenu}
                items={pointMenuItems(dim, tool)}
                onAction={(id, p) => {
                  setPointMenu(null);
                  if (id === 'marker') setMarkerDialog({ x: p.x, y: null, z: p.z });
                  else if (id === 'copy') copyCoords(p.x, null, p.z);
                  else {
                    setSelection(null);
                    setTool((t) => toolAfterMenu(t, id, p, dim, { markerId: p.markerId }));
                  }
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
                  if (tool?.id !== id) beginTool(id);
                }}
                onClose={closeToolsMenu}
              />
            )}
          </MapView>
        )}
        <MapSheet state={sheet} onChange={setSheet} summary={sheetSummary}>
          {tool && !selection && tool.id === 'measure' ? (
            <MeasurePanel
              points={tool.points}
              dim={dim}
              onRemoveLast={() => setTool((t) => (t?.id === 'measure' ? { ...t, points: removeLastPoint(t.points) } : t))}
              onClear={() => setTool((t) => (t?.id === 'measure' ? { ...t, points: [] } : t))}
              onEnd={endTool}
            />
          ) : tool && !selection && tool.id === 'nether' ? (
            <NetherToolPanel
              tool={tool}
              result={netherResult}
              places={netherPlaces}
              markerOf={markerOf}
              toSave={portalsToSave}
              saving={savingPortals}
              onSetPoint={(key, m) =>
                setTool((t) => setNetherPoint(t, key, m.dim === 'nether' ? pointFromView(m, 'nether') : { x: m.x, z: m.z }, m.id))
              }
              onWait={(key) => setTool((t) => waitFor(t, key))}
              onSavePortals={savePortals}
              onCopy={() => netherResult && copyToolText(netherCopyText(netherResult.planned), 'Coordenadas de los portales copiadas')}
              onClose={endTool}
            />
          ) : tool && !selection && tool.id === 'slime' ? (
            <SlimeToolPanel
              tool={tool}
              result={slime}
              onWait={() => setTool((t) => waitFor(t, 'origin'))}
              onFocus={focusSlime}
              onCopy={() => slime?.found && copyToolText(slimeCopyText(slime), 'Coordenadas del chunk copiadas')}
              onClose={endTool}
            />
          ) : (
          <DetailPanel
            before={
              tool && selection ? (
                <button type="button" className="map-tool-back" onClick={() => setSelection(null)}>
                  <Icon name="back" size={18} />
                  Volver a «{toolDef(tool.id).label}»
                </button>
              ) : null
            }
            item={selectedItem}
            marker={selectedMarker}
            genVersion={world.genVersion}
            spawn={spawn}
            center={center}
            progress={progress}
            zoneItems={zoneItems}
            zoneMarkers={zoneMarkers}
            orphans={orphans}
            hiddenByZoom={active.tooFar}
            statusFiltered={hiddenStatuses.size > 0}
            typeFilter={zoneTypeFilter}
            selection={selection}
            onSave={saveMark}
            onClearMark={clearMark}
            onCopy={copyCoords}
            onMarkerHere={(p) => setMarkerDialog(p)}
            onEditMarker={(m) => setMarkerDialog({ ...m })}
            onRemoveMarker={removeMarker}
            onRestyleMarker={restyleMarker}
            onSelect={select}
            onFocusItem={focusItem}
          />
          )}
        </MapSheet>
      </div>
      {markerDialog && (
        <MarkerDialog initial={markerDialog} dimLabel={DIM_LABELS[dim]} onSubmit={(data) => saveMarker(data, markerDialog.id)} onClose={closeMarkerDialog} />
      )}
      {goTo && (
        <GoToDialog
          initial={goTo}
          dimLabel={DIM_LABELS[dim]}
          onGo={(x, z) => {
            mapRef.current?.centerOn(x, z);
            setGoTo(null);
          }}
          onClose={closeGoTo}
        />
      )}
    </div>
  );
}
