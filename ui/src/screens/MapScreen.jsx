// Pantalla del mapa (diseño: docs/design/canvas/Main.dc.html).
//
// Props: { world, settings, onNavigate, onSettingsChanged, dataVersion } (ver ui/src/screens/README.md).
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
//   (MapContextMenu): agregar un marcador ahí, medir desde ahí o copiar las coordenadas.
// - "Medir" (botón del mapa) une puntos en una ruta; mientras se mide, el panel muestra
//   la ruta (MeasurePanel) en lugar del detalle.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCapabilities } from '../api/capabilities.js';
import { useBackHandler } from '../components/back-button.js';
import { usePhoneLayout } from '../components/phone.js';
import { createEngineClient } from '../map/engine-client.mjs';
import { Icon, MarkerShape, PixelIcon } from '../map/icons.jsx';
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
import { addPoint, measureSummary, movePoint, removeLastPoint } from '../map/measure.mjs';
import DetailPanel from './map/DetailPanel.jsx';
import { GoToDialog, MarkerDialog } from './map/Dialogs.jsx';
import MapContextMenu from './map/MapContextMenu.jsx';
import MapHeader from './map/MapHeader.jsx';
import MapSheet, { SHEET_HALF_SHOWN } from './map/MapSheet.jsx';
import MeasurePanel from './map/MeasurePanel.jsx';
import StructureFilter from './map/StructureFilter.jsx';
import { useMapLayers, useSettingSwitch, useTypeChoices } from './map/use-map-filters.js';
import './map/map.css';
import './map/map-filters.css';
import './map/map-tools.css';

const DEFAULT_BPP = 2;
const FOCUS_BPP = 1;
const EMPTY_PROGRESS = { total: 0, checked: 0, counts: {}, pct: 0 };
const STORAGE_HIDDEN = 'atlas.map.hiddenStatuses';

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

export default function MapScreen({ world, settings, onNavigate, onSettingsChanged, dataVersion = 0 }) {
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
      dataVersion={dataVersion}
    />
  );
}

function WorldMap({ world, settings, onSettingsChanged, client, tileStore, engineError, dataVersion }) {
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
  /** Menú del punto abierto: { x, z, sx, sy } o null. */
  const [pointMenu, setPointMenu] = useState(null);
  /** Puntos de "Medir"; null si no se está midiendo. */
  const [measurePoints, setMeasurePoints] = useState(null);
  const measuring = measurePoints !== null;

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
      },
      (err) => alive && setLoadError(String(err?.message ?? err)),
    );
    return () => {
      alive = false;
    };
  }, [atlas, world.id, dim, dataVersion]);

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

  // Elegir algo abre el panel a media pantalla; quitar la selección lo baja.
  const selectionKey = selection ? `${selection.kind}|${selection.key ?? selection.id}` : null;
  useEffect(() => {
    setSheet((s) => (selectionKey ? (s === 'peek' ? 'half' : s) : 'peek'));
  }, [selectionKey]);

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

  // --- Medir ----------------------------------------------------------------------------

  const startMeasure = useCallback((first) => {
    setPointMenu(null);
    setSelection(null);
    setSheet('peek');
    setMeasurePoints(first ? addPoint([], first) : []);
  }, []);
  const endMeasure = useCallback(() => setMeasurePoints(null), []);
  const measure = useMemo(
    () =>
      measuring
        ? {
            points: measurePoints,
            onAdd: (p) => setMeasurePoints((pts) => (pts ? addPoint(pts, p) : pts)),
            onMove: (i, p) => setMeasurePoints((pts) => (pts ? movePoint(pts, i, p) : pts)),
            onEnd: endMeasure,
          }
        : null,
    [measuring, measurePoints, endMeasure],
  );
  useBackHandler(phone && measuring, endMeasure);
  // Esc termina de medir (si el foco está en el mapa, MapView ya lo atendió).
  useEffect(() => {
    if (!measuring) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest?.('dialog, input, textarea, select')) return;
      endMeasure();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [measuring, endMeasure]);

  const sheetSummary = measuring
    ? measureSummary(measurePoints, dim)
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
        setMeasurePoints(null);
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
            onToggleMeasure={() => (measuring ? endMeasure() : startMeasure(null))}
            onPointMenu={setPointMenu}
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
                measuring={measuring}
                onAddMarker={(p) => {
                  setPointMenu(null);
                  setMarkerDialog({ x: p.x, y: null, z: p.z });
                }}
                onMeasure={(p) => {
                  if (!measuring) return startMeasure(p);
                  setPointMenu(null);
                  measure.onAdd(p);
                }}
                onCopy={(p) => {
                  setPointMenu(null);
                  copyCoords(p.x, null, p.z);
                }}
                onClose={closePointMenu}
              />
            )}
          </MapView>
        )}
        <MapSheet state={sheet} onChange={setSheet} summary={sheetSummary}>
          {measuring ? (
            <MeasurePanel
              points={measurePoints}
              dim={dim}
              onRemoveLast={() => setMeasurePoints((pts) => (pts ? removeLastPoint(pts) : pts))}
              onClear={() => setMeasurePoints((pts) => (pts ? [] : pts))}
              onEnd={endMeasure}
            />
          ) : (
          <DetailPanel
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
