// Vista del mapa: lienzo con los cuadros de biomas y los del mapa real, pines de estructuras y
// de marcadores, arrastre, rueda, teclado, coordenadas bajo el cursor y barra de escala.
// Con el dedo (teléfono): un dedo mueve, dos dedos acercan, doble toque acerca y un toque
// elige; las coordenadas son las del centro (la mira).
// Clic derecho (o mantener el dedo quieto) abre el menú de ese punto (onPointMenu). Mientras
// una herramienta espera un punto (pick; "Medir" siempre), cada clic o toque da ese punto en
// lugar de elegir. Lo que dibuja la herramienta va en overlay (ToolLayer.jsx).
//
// La vista (centro y acercamiento) vive aquí para que mover el mapa no vuelva a
// dibujar toda la pantalla. Afuera se avisa con onViewChange, como mucho cada 200 ms.

import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DIM_COLOR, biomeInCell, dimPixels } from './biome-cells.mjs';
import { BIOMES, biomeLabel, shownBiome } from './biomes.mjs';
import { isDoubleTap, movedBeyond, pinchFrame, pinchStep } from './gestures.mjs';
import { drawGrid, gridColorsFrom } from './grid-lines.mjs';
import { Icon } from './icons.jsx';
import MeasureLayer from './MeasureLayer.jsx';
import { LONG_PRESS_MS, pinPointOf } from './point-menu.mjs';
import { PickBox, PickDragSwitch, usePickBox } from './PickBox.jsx';
import ToolLayer from './ToolLayer.jsx';
import { drawMarkerPin, drawMeasureRoute } from './snapshot-draw.mjs';
import { formatBlocks, measureRoute } from './measure.mjs';
import { HIT_HALF_PX, bppToSplit, centerOfItems, groupingOrder, isFar, layoutPins, markerTilts } from './pin-layout.mjs';
import { StatusBadge } from './PinImage.jsx';
import { drawPin, lookOf } from './pin-sprites.mjs';
import PinLayer from './PinLayer.jsx';
import ZoneLayer, { ZoneDraft } from './ZoneLayer.jsx';
import { drawZones } from './zone-canvas.mjs';
import { zoneAt } from './zone-shapes.mjs';
import { closeZone, dragZone, drawsByDragging, letGo, pressZone, releaseZone } from './zone-tool.mjs';
import { blockBiome, blockHeight, levelOf, pickRealScale, realDrawList, realTileKey, realTileRect, realTilesToAsk } from './real-tiles.mjs';
import { createSlimeChunks } from './slime-chunks.mjs';
import { STATUS_INFO } from './structure-types.mjs';
import { LruCache } from './tile-cache.mjs';
import { createTileFailures, tileProgress } from './tile-failures.mjs';
import {
  SCALES,
  TILE_CELLS,
  blockAt,
  centerOn,
  clampBpp,
  inRect,
  niceScaleBar,
  panBy,
  pickScale,
  rectOnScreen,
  screenToWorld,
  tileKey,
  tileScreenRect,
  tileSpan,
  tilesForRect,
  viewToFit,
  visibleCenter,
  visibleRect,
  worldToScreen,
  zoomAt,
} from './view.mjs';
import { NEAR_BLOCKS, findTile } from '../../../core/real-map/index.mjs';
import { t, tn } from '../../../core/i18n/index.mjs';

const MAX_SCALE = SCALES[SCALES.length - 1];
const MAP_BG = '#0B0F0D'; // --map-bg
const KEY_PAN_PX = 80;
/** Más alejado que esto no se dibujan los chunks de slimes (no se distinguirían). */
export const SLIME_MAX_BPP = 2;
/** Un ícono cuyo centro queda fuera de la foto por menos que esto todavía se asoma. */
const PIN_EDGE_PX = 26;
/** Tras abrir un grupo, el segundo clic de un doble clic no elige lo que haya quedado debajo. */
const GROUP_QUIET_MS = 450;
/** Tras tocar un ícono del lienzo, el clic que manda el navegador después no cuenta otra vez. */
const TAP_QUIET_MS = 120;
/** Los dos clics de un doble clic: al dibujar una zona no acercan el mapa, y sobre las encimadas cuentan como uno. */
const DOUBLE_CLICK_MS = 500;
/** Tan cerca de la primera esquina de una zona, un clic o un toque la cierra. */
const CLOSE_PX = 14;
const CLOSE_TOUCH_PX = 26;
const slimeChunks = createSlimeChunks();
const NO_KEYS = new Set();
/** La altura de cada celda de los cuadros con relieve; se va con su imagen. @type {WeakMap<ImageBitmap, Int16Array>} */
const tileHeights = new WeakMap();
/** El bioma de cada celda de los cuadros de la semilla; también se va con su imagen. @type {WeakMap<ImageBitmap, import('./biome-cells.mjs').BiomeCells>} */
const tileBiomes = new WeakMap();
/** Lo que oscurece un cuadro para resaltar un bioma. @type {WeakMap<import('./biome-cells.mjs').BiomeCells, { biome: string, image: HTMLCanvasElement }>} */
const tileMasks = new WeakMap();
/** Cuadros con los biomas de cueva, si se resalta uno (16 KB cada uno). */
const CAVE_TILES = 400;
/** Los cuadros con relieve se guardan aparte de los de siempre. */
const tileWorldKey = (world, terrain) => (terrain ? `${worldKeyOf(world)}|terrain` : worldKeyOf(world));

/** Cuadros con la altura exacta de cada bloque del mapa real y su bioma, los últimos por donde pasó el cursor (medio MB cada uno). */
const REAL_GROUNDS = 6;
/** De lo que cabe en la caché del mapa real, cuánto puede ocupar lo de una vista con su orilla. */
const REAL_ROOM = 0.6;
/** Lo que se deja el último bioma mientras se lee el de un lugar nuevo: si se borrara enseguida, el nombre parpadearía. */
const BIOME_HOLD_MS = 250;
/** Lo más que mide la barra de escala, y en un mapa angosto (el corte es el de la leyenda, en map.css). */
const SCALE_BAR_PX = 110;
const NARROW_SCALE_BAR_PX = 64;
const NARROW_MAP_PX = 480;
/** Lo que tardan los botones y la leyenda en llegar a su lugar cuando se mueve el panel de abajo (map.css). */
const CONTROLS_MOVE_MS = 240;
/** Una celda del mapa real que en pantalla no mide pixeles enteros se suaviza si es más chica que esto. */
const SMOOTH_BELOW_PX = 3;

/**
 * Lo que se sabe de un bloque por su cuadro de la semilla: la altura aproximada (con relieve) y el bioma. Null lo que
 * no se ve o cuyo cuadro no ha llegado.
 * @returns {{ height: number|null, biome: string|null }}
 */
function seedBlockAt({ world, dim, tileStore, showTerrain }, bpp, { x, z }) {
  if (!world) return { height: null, biome: null };
  const scale = pickScale(bpp);
  const span = tileSpan(scale);
  const tx = Math.floor(x / span);
  const tz = Math.floor(z / span);
  const col = Math.floor((x - tx * span) / scale);
  const row = Math.floor((z - tz * span) / scale);
  const tile = (terrain) => tileStore.peek(tileKey(tileWorldKey(world, terrain), dim, scale, tx, tz));
  const shown = showTerrain ? tile(true) : null;
  const heights = tileHeights.get(shown);
  const biomes = tileBiomes.get(shown ?? tile(false)); // mientras llega el relieve se ve el mapa de siempre
  return { height: heights ? heights[row * TILE_CELLS + col] : null, biome: biomes ? biomeInCell(biomes, TILE_CELLS, col, row) : null };
}

/** La imagen que oscurece un cuadro menos donde está ese bioma. */
function maskOf(biomes, biome) {
  const kept = tileMasks.get(biomes);
  if (kept?.biome === biome) return kept.image;
  const image = document.createElement('canvas');
  image.width = TILE_CELLS;
  image.height = TILE_CELLS;
  image.getContext('2d').putImageData(new ImageData(dimPixels(biomes, biome), TILE_CELLS, TILE_CELLS), 0, 0);
  tileMasks.set(biomes, { biome, image });
  return image;
}

export function worldKeyOf(world) {
  return `${world.genVersion}|${world.seed}`;
}

const pickView = (v) => ({ cx: v.cx, cz: v.cz, bpp: v.bpp });

async function toBitmap(res) {
  const data = new ImageData(res.pixels, res.width, res.height);
  if (typeof createImageBitmap === 'function') return createImageBitmap(data);
  const c = document.createElement('canvas');
  c.width = res.width;
  c.height = res.height;
  c.getContext('2d').putImageData(data, 0, 0);
  return c;
}

/** El marcador que sigue de `id` entre los que están bajo un punto de la pantalla. */
function nextMarkerAt(clientX, clientY, id) {
  const here = new Set(document.elementsFromPoint(clientX, clientY).map((el) => el.closest('[data-marker-id]')).filter(Boolean));
  const ids = [...document.querySelectorAll('[data-marker-id]')].filter((el) => here.has(el)).map((el) => el.dataset.markerId);
  return ids[(ids.indexOf(id) + 1) % ids.length] ?? id;
}

/**
 * @param {object} props
 * @param {import('./engine-client.mjs').EngineClient|null} props.client
 * @param {{ seed: string, genVersion: string }} props.world
 * @param {'overworld'|'nether'|'end'} props.dim
 * @param {LruCache} props.tileStore
 * @param {LruCache} [props.realStore]  las imágenes del mapa real
 * @param {import('../../../core/api/contract.mjs').RealMapIndex|null} [props.realMap]
 *   el índice del mapa real, si se dibuja en esta dimensión (real-tiles.mjs)
 * @param {(mapId: string, tile: object) => Promise<Uint8Array|null>} [props.readRealTile]  sus bytes (realMaps.tile)
 * @param {boolean} [props.showSeed]  dibujar lo que se calcula con la semilla. Con el mapa real va debajo; en un
 *   mundo hecho a mano se apaga, y donde no hay nada guardado se ve el fondo
 * @param {string|null} [props.highlight]  el bioma que se resalta (biomes.mjs): lo demás se oscurece. Sale de la
 *   semilla, así que solo se ve con showSeed
 * @param {{cx: number, cz: number, bpp: number}} [props.initialView]
 * @param {import('./marks.mjs').StructureItem[]} props.items
 * @param {import('../../../core/api/contract.mjs').Marker[]} props.markers
 * @param {{x: number, z: number, label: string}|null} props.spawn
 * @param {{kind: 'structure', key: string}|{kind: 'marker', id: string}|null} props.selection
 * @param {(sel: object|null, info?: { keyboard: boolean }) => void} [props.onSelect]  keyboard: se eligió con el teclado
 * @param {(err: Error, layer: 'seed'|'real') => void} [props.onTileError]  no se pudo dibujar una parte
 * @param {string} [props.homeLabel]  qué centra el botón de la brújula (y la tecla Inicio): onCenterSpawn
 * @param {{ points: {x: number, z: number}[], onMove: Function }|null} [props.measure]
 *   la ruta de "Medir": se dibuja y sus puntos se arrastran (ver MeasureLayer.jsx).
 * @param {{ onPick: (p: {x: number, z: number}, info: {markerId?: string}) => void }|null} [props.pick]
 *   una herramienta espera un punto: un clic o toque en el mapa (o en un pin, con su lugar
 *   exacto) lo da en vez de elegir; Enter da el centro de la vista.
 * @param {{ keys: Set<string>, drag: 'move'|'box', onToggle: (items: import('./marks.mjs').StructureItem[]) => void, onDrag: (drag: 'move'|'box') => void }|null} [props.picking]
 *   "Marcar varias" (pick-tool.mjs): un clic en un pin lo elige o lo suelta en vez de abrirlo. keys: las elegidas;
 *   drag: si arrastrar mueve el mapa o encierra estructuras, y onDrag lo cambia
 * @param {(items: import('./marks.mjs').StructureItem[]) => void} [props.onBox]  se encerraron con un recuadro
 *   (PickBox.jsx). Sin esto, Mayús + arrastrar mueve el mapa
 * @param {() => void} [props.onCancelTool]  Esc sobre el mapa cierra la herramienta abierta
 * @param {object[]|null} [props.overlay]  figuras de la herramienta abierta (ToolLayer.jsx). Un
 *   punto con onTap también responde al clic si ahí no hay un ícono.
 * @param {number} [props.covered]  parte del alto que tapa el panel de abajo (0 a 1): la mira, sus
 *   coordenadas y los botones de acercar usan el centro de lo que sí se ve
 * @param {(anchor: {sx: number, sy: number}) => void} [props.onOpenTools]
 *   muestra el botón "Herramientas" (junto a "Medir"); anchor: el botón, en pixeles del mapa
 * @param {boolean} [props.toolsOpen]  su menú está abierto
 * @param {(p: {x: number, z: number, sx: number, sy: number, markerId?: string, grouped?: boolean, biome?: string|null}|null) => void} [props.onPointMenu]
 *   abre (o cierra, con null) el menú de un punto: bloque y pixel dentro del mapa. grouped: es un grupo de
 *   estructuras; biome: el del punto, si se sabe.
 * @param {{x: number, z: number}|null} [props.menuPoint]  dónde se dibuja la mira mientras el menú está abierto
 * @param {{ hidden: Set<string>, filtered: boolean, onToggle: (status: string) => void, onOnlyUnchecked: () => void, onShowAll: () => void }|null} [props.statusFilter]
 *   la leyenda también filtra (use-map-filters.js)
 * @param {boolean} [props.legendOpen]  los estados de la leyenda están desplegados. Donde cabe todo en un renglón se ven siempre
 * @param {() => void} [props.onToggleLegend]
 * @param {{ tool: import('./zone-tool.mjs').ZoneTool, onChange: (fn: (tool: import('./zone-tool.mjs').ZoneTool) => import('./zone-tool.mjs').ZoneTool) => void }|null} [props.zoneDraft]
 *   la zona que se está dibujando. Las guardadas son los marcadores con `area`
 * @param {string|null} [props.freshZone]  la zona recién guardada (ZoneLayer.jsx)
 * @param {boolean} [props.touch]  se usa con el dedo: las instrucciones que lee el lector de pantalla son las del dedo
 */
export default function MapView({
  ref,
  client,
  world,
  dim,
  tileStore,
  realStore = null,
  realMap = null,
  readRealTile,
  showSeed = true,
  initialView,
  items,
  markers,
  spawn,
  selection,
  onSelect,
  showChunkGrid = false,
  showGridLines = false,
  showSlimeChunks = false,
  showTerrain = false,
  highlight = null,
  statusFilter = null,
  legendOpen = false,
  onToggleLegend,
  steady = false,
  onViewChange,
  onCenterSpawn,
  homeLabel = t('Centrar en el spawn'),
  onGoTo,
  onSnapshot,
  measure = null,
  zoneDraft = null,
  freshZone = null,
  pick = null,
  picking = null,
  onBox,
  onCancelTool,
  overlay = null,
  covered = 0,
  onToggleMeasure,
  onOpenTools,
  toolsOpen = false,
  onPointMenu,
  menuPoint = null,
  touch = false,
  onTileError,
  label = t('Mapa de la semilla'),
  children,
}) {
  const sectionRef = useRef(null);
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  const canvasRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(() => ({
    cx: initialView?.cx ?? 0,
    cz: initialView?.cz ?? 0,
    bpp: clampBpp(initialView?.bpp ?? 2),
  }));
  /** Qué se está esperando para llenar la vista. @type {['seed'|'real'|null, Function]} */
  const [loading, setLoading] = useState(/** @type {'seed'|'real'|null} */ (null));

  const fullView = useMemo(() => ({ ...view, ...size }), [view, size]);
  const viewRef = useRef(fullView);
  const sizeRef = useRef(size);
  const propsRef = useRef(null);
  propsRef.current = { client, world, dim, tileStore, realStore, realMap, readRealTile, showSeed, showChunkGrid, showGridLines, showSlimeChunks, showTerrain, highlight, items, markers, measure, zoneDraft, pick, picking, onBox, onPointMenu, menuPoint, selection, steady };
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const onTileErrorRef = useRef(onTileError);
  onTileErrorRef.current = onTileError;
  const [failures] = useState(() => createTileFailures());
  const disposedRef = useRef(false);
  const loadingRef = useRef(/** @type {'seed'|'real'|null} */ (null));
  const [realGrounds] = useState(() => new LruCache(REAL_GROUNDS));
  const [caveTiles] = useState(() => new LruCache(CAVE_TILES));
  const rafRef = useRef(0);
  const panRef = useRef({ dx: 0, dy: 0, raf: 0 });
  const cursorRafRef = useRef({ raf: 0, pos: null, onMap: false });
  /** Dónde está el cursor (pixeles del mapa) o null. Fuera del estado: moverlo no redibuja nada. */
  const cursorPxRef = useRef(null);
  const coordsRef = useRef(null);
  const biomeRef = useRef(null);
  const biomeTimerRef = useRef(0);
  const pinsRef = useRef(null);
  const hoverTimerRef = useRef(0);
  /** Hasta cuándo se descartan los clics sobre los íconos (GROUP_QUIET_MS, TAP_QUIET_MS). */
  const quietUntilRef = useRef(0);
  /** Dónde se tocó el último ícono, en la ventana (isQuiet). */
  const openedAtRef = useRef(null);
  const dragRef = useRef(null);
  const anchorRef = useRef(null);
  const touchesRef = useRef(new Map()); // dedos sobre el mapa: pointerId → {x, y} de la pantalla
  const touchRef = useRef(null); // el gesto con el dedo en curso
  const lastTapRef = useRef(null);
  const suppressClickRef = useRef(false);
  const pointerTypeRef = useRef('mouse');
  const gestureRef = useRef({ steps: [], raf: 0 });
  const zonesRef = useRef(null);
  const draftRef = useRef(null);
  /** El trazo de una zona en curso: el último lugar del puntero, para atenderlo una vez por cuadro. */
  const strokeRef = useRef({ x: 0, y: 0, touch: false, raf: 0 });
  /** Cuándo fue el último clic que dibujó, y el último sobre una zona guardada. */
  const drewAtRef = useRef(-Infinity);
  const zoneTapRef = useRef(-Infinity);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      cancelAnimationFrame(panRef.current.raf);
      cancelAnimationFrame(cursorRafRef.current.raf);
      clearTimeout(hoverTimerRef.current);
      cancelAnimationFrame(gestureRef.current.raf);
      cancelAnimationFrame(strokeRef.current.raf);
    };
  }, []);

  // Tamaño del lienzo. Al abrir o esconder lo de al lado (con `steady`), lo que se ve se queda en su
  // lugar de la pantalla y el mapa solo crece o se recorta por esa orilla.
  const placeRef = useRef(null);
  useLayoutEffect(() => {
    const el = sectionRef.current;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const next = { width: Math.round(r.width), height: Math.round(r.height) };
      const before = placeRef.current;
      const place = { middle: r.left + r.width / 2, width: r.width, window: window.innerWidth };
      placeRef.current = place;
      const moved = before?.width && place.width && before.window === place.window ? place.middle - before.middle : 0;
      if (moved && propsRef.current.steady) setView((v) => ({ ...v, cx: v.cx + moved * v.bpp }));
      sizeRef.current = next;
      setSize((s) => (s.width === next.width && s.height === next.height ? s : next));
    };
    measure();
    // Se redibuja antes de que se pinte la pantalla: si no, por un cuadro el lienzo de antes se vería
    // estirado al ancho nuevo y los íconos corridos.
    const ro = new ResizeObserver(() => flushSync(measure));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Alto de la leyenda de abajo, para que los avisos queden siempre encima de ella. Va en lo que
  // contiene al mapa: en el teléfono el aviso está ahí, junto al panel (MapScreen.jsx).
  const infoRef = useRef(null);
  const controlsRef = useRef(null);
  useLayoutEffect(() => {
    const info = infoRef.current;
    const body = sectionRef.current?.parentElement;
    if (!info || !body) return undefined;
    const measure = () => body.style.setProperty('--map-info-h', `${info.offsetHeight}px`);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(info);
    return () => ro.disconnect();
  }, []);

  // Las etiquetas de una herramienta no van debajo de los botones ni de la leyenda (labelRoom): cuando
  // llegan a su lugar nuevo se acomodan otra vez.
  const [, settle] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => settle((n) => n + 1), CONTROLS_MOVE_MS);
    return () => clearTimeout(timer);
  }, [covered, legendOpen]);

  // --- Dibujo -----------------------------------------------------------------

  /** Pide los cuadros que se calculan con la semilla. `keep`: aquí se anotan los pedidos que siguen haciendo falta. */
  const requestTiles = useCallback((v, scale, targets, missing, keep) => {
    const { client: c, world: w, dim: d, tileStore: store, showTerrain: terrain } = propsRef.current;
    const wk = tileWorldKey(w, terrain);
    const worldArg = { seed: w.seed, genVersion: w.genVersion };
    const ask = (s, tx, tz, priority) => {
      const key = tileKey(wk, d, s, tx, tz);
      const jobKey = `t|${key}`;
      if (keep.has(jobKey)) return;
      keep.add(jobKey);
      if (store.has(key) || failures.has(key)) return;
      if (c.has(jobKey)) {
        c.reprioritize(jobKey, priority);
        return;
      }
      c.call('tile', { world: worldArg, dim: d, scale: s, tx, tz, terrain }, { priority, key: jobKey })
        .then(async (res) => {
          if (!res) return null;
          const bmp = await toBitmap(res);
          if (res.heights) tileHeights.set(bmp, res.heights);
          tileBiomes.set(bmp, res.biomes);
          return bmp;
        })
        .then((bmp) => {
          if (!bmp) return;
          store.set(key, bmp); // aunque ya se haya salido del mapa: sirve al volver
          if (disposedRef.current) return;
          requestDrawRef.current();
          showCoordsRef.current(); // ya se sabe qué hay bajo el cursor
        })
        .catch((err) => {
          // Si el motor no arrancó, ya lo avisa client.onFailure.
          if (c.failure || disposedRef.current) return;
          if (failures.add(key)) onTileErrorRef.current?.(err, 'seed');
          requestDrawRef.current(); // pide otra vez el cuadro, o quita "Calculando el mapa…"
        });
    };
    const rect = visibleRect(v);
    // Si falta mucho, primero un mapa más grueso (16 veces menos trabajo por área).
    if (missing > 2 && scale * 4 <= MAX_SCALE) {
      for (const tile of tilesForRect(rect, scale * 4)) ask(scale * 4, tile.tx, tile.tz, -1 + tile.d * 0.01);
    }
    for (const tile of targets) ask(scale, tile.tx, tile.tz, tile.d);
    // Un cuadro de margen alrededor, con menos prioridad, para que arrastrar no muestre huecos.
    const span = tileSpan(scale);
    const ring = { x0: rect.x0 - span, z0: rect.z0 - span, x1: rect.x1 + span, z1: rect.z1 + span };
    for (const tile of tilesForRect(ring, scale)) ask(scale, tile.tx, tile.tz, 1000 + tile.d);
  }, [failures]);

  /**
   * Le pide al worker algo de un cuadro del mapa real; sus bytes se leen cuando le toca el turno.
   * Null: ahí no hay nada. Undefined: salió de la cola antes de su turno.
   */
  const callReal = useCallback(async (op, args, tile, options) => {
    const { client: c, realMap: map, readRealTile: read } = propsRef.current;
    let bytes;
    const load = async () => {
      bytes = (await read(map.id, tile)) ?? null;
      return bytes && { bytes };
    };
    try {
      return (await c.call(op, args, { ...options, load })) ?? (bytes === null ? null : undefined);
    } catch (err) {
      // Si ya los tenía, no los pudo abrir. El worker no sabe en qué idioma está la app.
      throw bytes && !c.failure ? new Error(t('El mapa real está dañado.'), { cause: err }) : err;
    }
  }, []);

  const requestRealTiles = useCallback((v, keep) => {
    const { client: c, dim: d, realMap: map, realStore: store } = propsRef.current;
    const real = { index: map, dim: d };
    const names = { id: map.id, surfaces: map.surfaces, biomes: map.biomes };
    for (const { scale, tx, tz, priority } of realTilesToAsk(real, v.bpp, visibleRect(v), store.capacity * REAL_ROOM)) {
      const key = realTileKey(real, scale, tx, tz);
      const jobKey = `t|${key}`;
      keep.add(jobKey);
      if (store.has(key) || failures.has(key)) continue;
      if (c.has(jobKey)) {
        c.reprioritize(jobKey, priority);
        continue;
      }
      callReal('realTile', { map: names, dim: d, scale, tx, tz }, { dim: d, level: levelOf(scale), tx, tz }, { priority, key: jobKey })
        .then(async (res) => {
          if (res === undefined) return;
          store.set(key, res && (await toBitmap(res))); // null también: no se vuelve a pedir
          if (!disposedRef.current) requestDrawRef.current();
        })
        .catch((err) => {
          if (c.failure || disposedRef.current) return;
          if (failures.add(key)) onTileErrorRef.current?.(err, 'real');
          requestDrawRef.current();
        });
    }
  }, [failures, callReal]);

  /** Dibuja los biomas (o el relieve) y pide lo que falta. @returns {boolean} true si algo viene en camino */
  const drawSeedTiles = useCallback((ctx, v, rect, dpr, keep) => {
    const { client: c, world: w, dim: d, tileStore: store, showTerrain: terrain } = propsRef.current;
    const wk = tileWorldKey(w, terrain);
    const scale = pickScale(v.bpp);
    const targets = tilesForRect(rect, scale);
    const { missing, loading: isLoading } = tileProgress(targets.map((tile) => tileKey(wk, d, scale, tile.tx, tile.tz)), store, failures);

    if (missing) {
      // Mientras llega el relieve, el mapa de siempre.
      if (terrain) {
        for (const tile of targets) {
          const bmp = store.peek(tileKey(tileWorldKey(w, false), d, scale, tile.tx, tile.tz));
          if (!bmp) continue;
          const r = tileScreenRect(v, scale, tile.tx, tile.tz, dpr);
          ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
        }
      }
      // Mientras llegan los cuadros de esta escala, se ven los de otras ya calculados.
      for (const s of [scale * 16, scale * 4]) {
        if (s > MAX_SCALE) continue;
        for (const tile of tilesForRect(rect, s)) {
          const bmp = store.peek(tileKey(wk, d, s, tile.tx, tile.tz));
          if (!bmp) continue;
          const r = tileScreenRect(v, s, tile.tx, tile.tz, dpr);
          ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
        }
      }
      const fine = scale / 4;
      if (fine >= 1) {
        const list = tilesForRect(rect, fine);
        if (list.length <= 600) {
          for (const tile of list) {
            const bmp = store.peek(tileKey(wk, d, fine, tile.tx, tile.tz));
            if (!bmp) continue;
            const r = tileScreenRect(v, fine, tile.tx, tile.tz, dpr);
            ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
          }
        }
      }
    }
    for (const tile of targets) {
      const bmp = store.get(tileKey(wk, d, scale, tile.tx, tile.tz));
      if (!bmp) continue;
      const r = tileScreenRect(v, scale, tile.tx, tile.tz, dpr);
      ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
    }
    if (c) requestTiles(v, scale, targets, missing, keep);
    return isLoading;
  }, [requestTiles, failures]);

  /** Lo mismo con el mapa real. */
  const drawRealTiles = useCallback((ctx, v, rect, dpr, keep) => {
    const { client: c, dim: d, realMap: map, realStore: store } = propsRef.current;
    const { keys, draw: list } = realDrawList({ index: map, dim: d }, v.bpp, rect, (key) => store.has(key));
    const cell = (pickRealScale(v.bpp, rect) / v.bpp) * dpr;
    ctx.imageSmoothingEnabled = cell < SMOOTH_BELOW_PX && Math.abs(cell - Math.round(cell)) > 0.001;
    for (const { key, level, tx, tz } of list) {
      const bmp = store.get(key);
      if (!bmp) continue; // ahí no hay nada
      const r = rectOnScreen(v, realTileRect(level, tx, tz), dpr);
      ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
    }
    if (c) requestRealTiles(v, keep);
    return tileProgress(keys, store, failures).loading;
  }, [requestRealTiles, failures]);

  /**
   * Oscurece todo menos el bioma que se resalta, encima de lo que ya se dibujó. Los de cueva no están en el mapa: se
   * piden a su altura. Donde todavía no se sabe se oscurece entero, y se aclara al llegar.
   */
  const drawHighlight = useCallback((ctx, v, rect, dpr, keep) => {
    const { client: c, world: w, dim: d, tileStore: store, showTerrain: terrain, highlight: biome } = propsRef.current;
    const y = BIOMES()[biome]?.caveY;
    const scale = pickScale(v.bpp);
    const cellsOf = (tile) => {
      const base = tileKey(tileWorldKey(w, false), d, scale, tile.tx, tile.tz);
      if (y === undefined) return tileBiomes.get((terrain && store.peek(tileKey(tileWorldKey(w, true), d, scale, tile.tx, tile.tz))) || store.peek(base));
      const key = `${base}|y${y}`;
      const jobKey = `t|${key}`;
      keep.add(jobKey);
      const known = caveTiles.get(key);
      if (known || !c || c.has(jobKey) || failures.has(key)) return known;
      c.call('biomesAt', { world: { seed: w.seed, genVersion: w.genVersion }, dim: d, scale, tx: tile.tx, tz: tile.tz, y }, { priority: tile.d, key: jobKey })
        .then((res) => {
          if (res) caveTiles.set(key, res);
        })
        .catch((err) => {
          if (!c.failure && !disposedRef.current && failures.add(key)) onTileErrorRef.current?.(err, 'seed');
        })
        .finally(() => !disposedRef.current && requestDrawRef.current());
      return undefined;
    };
    ctx.fillStyle = `rgba(${DIM_COLOR.slice(0, 3).join(', ')}, ${DIM_COLOR[3] / 255})`;
    for (const tile of tilesForRect(rect, scale)) {
      const r = tileScreenRect(v, scale, tile.tx, tile.tz, dpr);
      const cells = cellsOf(tile);
      if (cells) ctx.drawImage(maskOf(cells, biome), r.x, r.y, r.w, r.h);
      else ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  }, [caveTiles, failures]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const v = viewRef.current;
    if (!canvas || !v.width || !v.height) return;
    const { client: c, world: w, realMap: map, showSeed: seed, showChunkGrid: grid, showGridLines: coordGrid, showSlimeChunks: slimes, highlight: biome } = propsRef.current;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(v.width * dpr);
    const H = Math.round(v.height * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = MAP_BG;
    ctx.fillRect(0, 0, W, H);
    if (!w) return;
    const rect = visibleRect(v);
    const keep = new Set();
    // Debajo, lo que se calcula con la semilla; encima, el mapa real donde lo hay.
    const seedLoading = seed && drawSeedTiles(ctx, v, rect, dpr, keep);
    const realLoading = map && drawRealTiles(ctx, v, rect, dpr, keep);
    ctx.imageSmoothingEnabled = false;
    if (biome && seed) drawHighlight(ctx, v, rect, dpr, keep);
    c?.retain('t|', keep);

    // Chunks de slimes (iguales en todos los mundos de Bedrock) cuando cada chunk se ve.
    if (slimes && v.bpp <= SLIME_MAX_BPP) {
      ctx.save();
      ctx.fillStyle = 'rgba(87, 211, 140, 0.30)';
      ctx.strokeStyle = 'rgba(87, 211, 140, 0.75)';
      ctx.lineWidth = Math.max(1, dpr);
      slimeChunks.forEachIn(rect, (cx, cz) => {
        const a = worldToScreen(v, cx * 16, cz * 16);
        const b = worldToScreen(v, cx * 16 + 16, cz * 16 + 16);
        const x = Math.round(a.sx * dpr);
        const y = Math.round(a.sy * dpr);
        const w2 = Math.round(b.sx * dpr) - x;
        const h2 = Math.round(b.sy * dpr) - y;
        ctx.fillRect(x, y, w2, h2);
        ctx.strokeRect(x + 0.5, y + 0.5, w2 - 1, h2 - 1);
      });
      ctx.restore();
    }

    // Cuadrícula de chunks (cada 16 bloques) cuando se distingue.
    if (grid && v.bpp <= 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230, 236, 232, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(rect.x0 / 16) * 16; x <= rect.x1; x += 16) {
        const sx = Math.round(worldToScreen(v, x, 0).sx * dpr) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, H);
      }
      for (let z = Math.floor(rect.z0 / 16) * 16; z <= rect.z1; z += 16) {
        const sy = Math.round(worldToScreen(v, 0, z).sy * dpr) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(W, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Cuadrícula con coordenadas (grid-lines.mjs), encima de la de chunks. Va en el lienzo,
    // así que también sale en la foto del mapa.
    if (coordGrid) drawGrid(ctx, v, dpr, gridColorsFrom(sectionRef.current && getComputedStyle(sectionRef.current)));

    const waiting = realLoading ? 'real' : seedLoading ? 'seed' : null;
    if (waiting !== loadingRef.current) {
      loadingRef.current = waiting;
      setLoading(waiting);
    }
  }, [drawSeedTiles, drawRealTiles, drawHighlight]);

  const requestDrawRef = useRef(() => {});
  requestDrawRef.current = () => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (!disposedRef.current) draw();
    });
  };

  useLayoutEffect(() => {
    viewRef.current = fullView;
    draw();
  }, [fullView, world?.seed, world?.genVersion, dim, realMap, showSeed, showChunkGrid, showGridLines, showSlimeChunks, showTerrain, highlight, client, draw]);

  /** El bloque del centro de lo que se ve. */
  const centerBlock = () => {
    const { cx, cz } = visibleCenter(viewRef.current, coveredRef.current);
    return { x: Math.floor(cx), z: Math.floor(cz) };
  };

  /**
   * La altura exacta de un bloque en el mapa real y su bioma: null si ahí no hay nada guardado, undefined si todavía
   * no se sabe (se pide su cuadro).
   * @type {(b: { x: number, z: number }) => { height: number, biome: string|null }|null|undefined}
   */
  const realBlockAt = useCallback(({ x, z }) => {
    const { client: c, dim: d, realMap: map } = propsRef.current;
    if (!map) return null;
    const tile = { dim: d, level: 'near', tx: Math.floor(x / NEAR_BLOCKS), tz: Math.floor(z / NEAR_BLOCKS) };
    const jobKey = `h|${map.id}|${d}|${tile.tx}|${tile.tz}`;
    c?.retain('h|', new Set([jobKey])); // el cursor ya pasó de largo por los demás
    if (!findTile(map, tile)) return null;
    const ground = realGrounds.get(jobKey);
    if (ground !== undefined) {
      const height = ground && blockHeight(ground.heights, x, z);
      return height === null ? null : { height, biome: shownBiome(map.biomes[blockBiome(ground.biomes, x, z)]) };
    }
    if (c && !c.has(jobKey)) {
      const got = (value) => {
        realGrounds.set(jobKey, value);
        if (!disposedRef.current) showCoordsRef.current();
      };
      // Después de lo que se ve y antes de la orilla. Si falla no se dice: el dibujo ya avisa.
      callReal('realGround', {}, tile, { priority: 500, key: jobKey }).then((res) => res !== undefined && got(res), () => got(null));
    }
    return undefined;
  }, [callReal, realGrounds]);

  /** Lo que hay en un bloque: lo que guardó el juego o, donde no hay nada guardado, lo que dice la semilla. */
  const blockInfo = useCallback((b) => {
    const real = realBlockAt(b);
    if (real || real === undefined || !propsRef.current.showSeed) return { exact: real?.height ?? null, guess: null, biome: real?.biome ?? null };
    const { height, biome } = seedBlockAt(propsRef.current, viewRef.current.bpp, b);
    return { exact: null, guess: height, biome };
  }, [realBlockAt]);

  // Lo de abajo: el bioma y las coordenadas del bloque bajo el cursor o, sin cursor, del que está en el centro.
  const showCoords = useCallback(() => {
    const v = viewRef.current;
    const p = cursorPxRef.current;
    const b = p && v.width ? blockAt(v, p.x, p.y) : centerBlock();
    const { exact, guess, biome } = blockInfo(b);
    const y = exact !== null ? ` · Y ${exact}` : guess !== null ? ` · Y ~${guess}` : '';
    const write = (el, text) => {
      if (el && el.textContent !== text) el.textContent = text;
    };
    write(coordsRef.current, `X ${b.x} · Z ${b.z}${y}`);
    if (biome) {
      clearTimeout(biomeTimerRef.current);
      biomeTimerRef.current = 0;
      write(biomeRef.current, biomeLabel(biome));
    } else {
      biomeTimerRef.current ||= setTimeout(() => write(biomeRef.current, ''), BIOME_HOLD_MS);
    }
  }, [blockInfo]);
  const showCoordsRef = useRef(showCoords);
  useLayoutEffect(showCoords, [fullView, covered, showTerrain, realMap, showSeed, dim, showCoords]);

  // Avisa afuera qué área se ve (para pedir estructuras y contar el progreso).
  const notifyRef = useRef({ last: 0, timer: 0 });
  useEffect(() => {
    if (!fullView.width) return;
    const n = notifyRef.current;
    const fire = () => {
      n.last = performance.now();
      const v = viewRef.current;
      onViewChangeRef.current?.({
        rect: visibleRect(v, 160),
        viewRect: visibleRect(v),
        bpp: v.bpp,
        cx: v.cx,
        cz: v.cz,
        center: centerBlock(),
        seenCz: visibleCenter(v, coveredRef.current).cz,
      });
    };
    clearTimeout(n.timer);
    const wait = 200 - (performance.now() - n.last);
    if (wait <= 0) fire();
    else n.timer = setTimeout(fire, wait);
    return () => clearTimeout(n.timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullView, covered]);

  // --- Movimiento ---------------------------------------------------------------

  const queuePan = useCallback((dx, dy) => {
    const p = panRef.current;
    p.dx += dx;
    p.dy += dy;
    if (p.raf) return;
    p.raf = requestAnimationFrame(() => {
      p.raf = 0;
      const { dx: ax, dy: ay } = p;
      p.dx = 0;
      p.dy = 0;
      setView((v) => pickView(panBy(v, ax, ay)));
    });
  }, []);

  const zoomAround = useCallback((factor, sx, sy) => {
    setView((v) => {
      const full = { ...v, ...sizeRef.current };
      const middle = visibleCenter(full, coveredRef.current);
      return pickView(zoomAt(full, factor, sx ?? middle.sx, sy ?? middle.sy));
    });
  }, []);

  // Pasos de un gesto con dos dedos, juntados por cuadro de animación.
  const queueGesture = useCallback((step) => {
    const g = gestureRef.current;
    g.steps.push(step);
    if (g.raf) return;
    g.raf = requestAnimationFrame(() => {
      g.raf = 0;
      const steps = g.steps;
      g.steps = [];
      setView((v) => {
        let cur = { ...v, ...sizeRef.current };
        for (const s of steps) cur = zoomAt(panBy(cur, s.dx, s.dy), s.factor, s.x, s.y);
        return pickView(cur);
      });
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      /** El área que se ve, en bloques, o null si el mapa todavía no se mide. */
      getRect: () => (viewRef.current.width ? visibleRect(viewRef.current) : null),
      // seenCz: dónde queda en Z el centro de lo que se ve (view-memory.mjs).
      getView: () => ({ ...pickView(viewRef.current), seenCz: visibleCenter(viewRef.current, coveredRef.current).cz }),
      /** El centro de lo que se ve: el bloque y su pixel. */
      getCenter: () => {
        const { sx, sy } = visibleCenter(viewRef.current, coveredRef.current);
        return { ...centerBlock(), sx, sy };
      },
      setView: (v) => setView({ cx: v.cx, cz: v.cz, bpp: clampBpp(v.bpp) }),
      centerOn: (x, z, bpp) => setView((v) => pickView(centerOn(v, x, z, bpp ?? v.bpp))),
      // Muestra todos esos bloques (lo de una herramienta); coverBottom: lo que tapa el panel de abajo.
      fit: (points, { coverBottom = 0, padding, minBpp, maxBpp } = {}) => {
        const { width, height } = sizeRef.current;
        const v = width && height ? viewToFit(points, width, height, { coverBottom, padding, minBpp, maxBpp }) : null;
        if (v) setView(v);
      },
      zoomBy: (factor) => zoomAround(factor),
      snapshot: () => takeSnapshot(),
      // Vuelve a pedir los cuadros que no se pudieron calcular (onTileError).
      retryTiles: () => {
        failures.clear();
        requestDrawRef.current();
      },
      // El foco del teclado al ícono elegido o, si no se ve en el mapa, al mapa.
      focusSelected: () => {
        if (!pinsRef.current?.focusSelected()) focusMap();
      },
      // Mueve el mapa si el bloque quedó tapado (por ejemplo, por el panel de abajo del teléfono).
      reveal: (x, z, coverBottom = 0) => {
        const v = viewRef.current;
        if (!v.width || !v.height) return;
        const p = worldToScreen(v, x + 0.5, z + 0.5);
        const visibleH = Math.max(1, v.height - Math.max(coverBottom, controlsCover()));
        const margin = Math.min(48, visibleH / 4);
        if (p.sx >= margin && p.sx <= v.width - margin && p.sy >= margin && p.sy <= visibleH - margin) return;
        queuePan(v.width / 2 - p.sx, visibleH / 2 - p.sy);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zoomAround, queuePan],
  );

  useEffect(() => {
    const el = sectionRef.current;
    function onWheel(e) {
      if (e.target.closest?.('[data-map-overlay]')) return;
      e.preventDefault();
      closeMenu();
      settleHover();
      const r = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? r.height : 1;
      const factor = Math.pow(2, (-e.deltaY * unit) / 300);
      zoomAround(factor, e.clientX - r.left, e.clientY - r.top);
    }
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAround]);

  /** Lo que tapan abajo los controles cuando van en fila (mapa bajito, map.css); en columna, casi nada. */
  function controlsCover() {
    const controls = controlsRef.current;
    if (!controls || controls.offsetWidth <= controls.offsetHeight) return 0;
    return sectionRef.current.clientHeight - controls.offsetTop;
  }

  function localPoint(e) {
    const r = sectionRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Bloque bajo un punto de la pantalla (clientX, clientY). */
  const blockAtClient = useCallback((clientX, clientY) => {
    const r = sectionRef.current.getBoundingClientRect();
    return blockAt(viewRef.current, clientX - r.left, clientY - r.top);
  }, []);

  /** Lo mismo, con decimales: las esquinas de una zona van en las líneas entre bloques. */
  const spotAtClient = useCallback((clientX, clientY) => {
    const r = sectionRef.current.getBoundingClientRect();
    return screenToWorld(viewRef.current, clientX - r.left, clientY - r.top);
  }, []);

  // Cerrar el menú del punto: al empezar a mover el mapa o con la rueda.
  function closeMenu() {
    const p = propsRef.current;
    if (p.menuPoint) p.onPointMenu?.(null);
  }

  function openMenuAt(clientX, clientY, target) {
    const { onPointMenu: open } = propsRef.current;
    if (!open) return;
    const r = sectionRef.current.getBoundingClientRect();
    const sx = clientX - r.left;
    const sy = clientY - r.top;
    // Sobre un pin, el punto es el de la estructura o el marcador; sobre un grupo, el de la
    // estructura que le da el lugar.
    const drawn = pinsRef.current?.objectAt(sx, sy);
    const pin = pinPointOf(target) ?? (drawn ? { x: drawn.item.x, z: drawn.item.z, ...(drawn.kind === 'group' && { grouped: true }) } : null);
    const { x, z } = pin ?? blockAt(viewRef.current, sx, sy);
    open({ ...pin, x, z, sx, sy, biome: blockInfo({ x, z }).biome });
  }

  /** Clic o toque sin arrastrar sobre el mapa vacío: da el punto a la herramienta que lo espera, o quita la selección. */
  function tapEmpty(clientX, clientY) {
    const p = propsRef.current.pick;
    const s = tappedShape(clientX, clientY);
    if (p) {
      drewAtRef.current = performance.now();
      const near = (pointerTypeRef.current === 'touch' ? CLOSE_TOUCH_PX : CLOSE_PX) * viewRef.current.bpp;
      p.onPick(s ? { x: s.x, z: s.z } : blockAtClient(clientX, clientY), { at: spotAtClient(clientX, clientY), near });
    } else if (s) s.onTap();
    else {
      const zone = tappedZone(clientX, clientY);
      onSelect?.(zone && { kind: 'marker', id: zone.id });
    }
  }

  /** El centro de la vista, para una herramienta que espera un punto. */
  function pickMiddle() {
    const middle = centerBlock();
    propsRef.current.pick.onPick(middle, { at: { x: middle.x + 0.5, z: middle.z + 0.5 }, near: CLOSE_PX * viewRef.current.bpp });
  }

  /** La zona guardada bajo un punto de la pantalla. Mientras se dibuja otra o se eligen estructuras, ninguna. `next`: la que sigue de las encimadas. */
  function zoneUnder(clientX, clientY, after = null) {
    if (propsRef.current.zoneDraft || propsRef.current.pick || propsRef.current.picking || !zones.length) return null;
    const v = viewRef.current;
    const { x, z } = blockAtClient(clientX, clientY);
    return zoneAt(zones, x, z, { rect: visibleRect(v), bpp: v.bpp, after });
  }

  function tappedZone(clientX, clientY) {
    const now = performance.now();
    const again = now - zoneTapRef.current > DOUBLE_CLICK_MS;
    const chosen = propsRef.current.selection;
    const zone = zoneUnder(clientX, clientY, again && chosen?.kind === 'marker' ? chosen.id : null);
    if (zone) zoneTapRef.current = now;
    return zone;
  }

  /** Figura de overlay que responde al toque ("Tú"). Va al final: lo que haya encima o debajo se elige primero. */
  function tappedShape(clientX, clientY) {
    const r = sectionRef.current.getBoundingClientRect();
    const near = (s) => {
      const at = worldToScreen(viewRef.current, s.x + 0.5, s.z + 0.5);
      return Math.abs(at.sx - (clientX - r.left)) <= HIT_HALF_PX && Math.abs(at.sy - (clientY - r.top)) <= HIT_HALF_PX;
    };
    return overlay?.find((s) => s.onTap && near(s)) ?? null;
  }

  /** Clic o toque sin arrastrar: primero lo que esté dibujado ahí en el lienzo de los íconos. */
  function tapAt(clientX, clientY, dismiss) {
    if (isQuiet(clientX, clientY)) return;
    const o = drawnAt(clientX, clientY);
    if (o) openObject(o, clientX, clientY);
    else if (!dismiss) tapEmpty(clientX, clientY);
  }

  /** Estructura o grupo del lienzo de los íconos bajo un punto de la pantalla (los botones se atienden solos). */
  function drawnAt(clientX, clientY) {
    const r = sectionRef.current.getBoundingClientRect();
    return pinsRef.current?.objectAt(clientX - r.left, clientY - r.top) ?? null;
  }

  /**
   * ¿Este toque es el segundo de un doble clic sobre lo que se acaba de abrir? Al marcar varias se toca un
   * ícono tras otro: ahí solo cuenta como repetido el que cae en el mismo lugar.
   */
  function isQuiet(clientX, clientY) {
    if (performance.now() >= quietUntilRef.current) return false;
    const last = openedAtRef.current;
    return !propsRef.current.picking || !last || Math.hypot(clientX - last.x, clientY - last.y) <= HIT_HALF_PX;
  }

  function openObject(o, clientX, clientY) {
    quietUntilRef.current = performance.now() + TAP_QUIET_MS;
    openedAtRef.current = { x: clientX, y: clientY };
    if (o.kind === 'group') openGroup(o);
    else pickStructure(o.item);
  }

  // Lo que está bajo el cursor se resalta (en el lienzo hay que decírselo a PinLayer).
  function updateHover() {
    const c = cursorRafRef.current;
    const free = c.onMap && cursorPxRef.current && !dragRef.current;
    const pin = free ? pinsRef.current?.objectAt(cursorPxRef.current.x, cursorPxRef.current.y) ?? null : null;
    pinsRef.current?.hover(pin);
    hoverZone(free && !pin && !c.onPin ? zoneUnder(c.clientX, c.clientY)?.id ?? null : c.markerId);
  }

  /** La zona se ilumina con el puntero adentro o sobre su marcador. */
  function hoverZone(id) {
    zonesRef.current?.hover(id);
    sectionRef.current?.toggleAttribute('data-over-zone', Boolean(id));
  }

  // Mientras el mapa se mueve bajo el cursor no se resalta nada; al parar, lo que haya quedado.
  function settleHover() {
    pinsRef.current?.hover(null);
    hoverZone(null);
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(updateHover, 150);
  }

  function capturePointer(e) {
    try {
      sectionRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura el arrastre sigue funcionando mientras el puntero esté sobre el mapa.
    }
  }

  // --- Dibujar una zona arrastrando (zone-tool.mjs) -----------------------------------------

  function startStroke(clientX, clientY) {
    propsRef.current.zoneDraft?.onChange((tool) => pressZone(tool, spotAtClient(clientX, clientY)));
  }
  function moveStroke(e) {
    const s = strokeRef.current;
    Object.assign(s, { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
    s.raf ||= requestAnimationFrame(() => {
      s.raf = 0;
      const spot = spotAtClient(s.x, s.y);
      draftRef.current?.point(spot, s.touch);
      propsRef.current.zoneDraft?.onChange((tool) => dragZone(tool, spot));
    });
  }
  /** `keep`: se soltó y la forma queda. Si no (un segundo dedo, el sistema lo cortó), todo vuelve a como estaba. */
  function endStroke(e, keep) {
    cancelAnimationFrame(strokeRef.current.raf);
    strokeRef.current.raf = 0;
    drewAtRef.current = performance.now();
    draftRef.current?.point(null);
    const spot = spotAtClient(e.clientX, e.clientY);
    propsRef.current.zoneDraft?.onChange((tool) => (keep ? releaseZone(tool, spot) : letGo(tool)));
  }

  // --- Encerrar estructuras con un recuadro (PickBox.jsx) ------------------------------------

  /** Con Mayús o con el botón "Elegir" prendido, si nada más espera un punto ni un trazo. */
  const boxes = (e) => Boolean(onBox) && !pick && !zoneDraft && (e.shiftKey || picking?.drag === 'box');

  function onContextMenu(e) {
    if (e.target.closest('[data-map-overlay]')) return;
    e.preventDefault();
    // Con el dedo, el menú lo abre el temporizador de onTouchDown (mantener presionado).
    if (pointerTypeRef.current === 'touch') return;
    openMenuAt(e.clientX, e.clientY, e.target);
  }

  function onPointerDown(e) {
    pointerTypeRef.current = e.pointerType;
    if (e.pointerType === 'touch') {
      onTouchDown(e);
      return;
    }
    suppressClickRef.current = false;
    const { zoneDraft: drawn } = propsRef.current;
    // Mientras se dibuja una zona arrastrando, el mapa se mueve con el botón de en medio.
    if ((e.button !== 0 && !(e.button === 1 && drawn)) || e.target.closest('a, input, textarea, select, [data-map-overlay]')) return;
    const stroke = e.button === 0 && drawsByDragging(drawn?.tool);
    // Con el menú abierto, el primer clic solo lo cierra.
    const dismiss = Boolean(propsRef.current.menuPoint);
    closeMenu();
    // Empezar sobre un pin también mueve el mapa, como con el dedo. El puntero se captura hasta
    // que se mueve: si no, el pin no recibiría su clic.
    const onPin = Boolean(e.target.closest('button'));
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, dismiss, onPin, stroke, box: e.button === 0 && boxes(e), middle: e.button === 1 };
    if (onPin) return;
    capturePointer(e);
    canvasRef.current?.focus({ preventScroll: true });
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch') {
      onTouchMove(e);
      return;
    }
    const d = dragRef.current;
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 4) {
        d.moved = true;
        pinsRef.current?.hover(null);
        hoverZone(null);
        if (d.onPin) capturePointer(e);
        if (d.stroke) startStroke(d.sx, d.sy);
        if (d.box) box.start(localPoint({ clientX: d.sx, clientY: d.sy }));
      }
      if (d.stroke) {
        if (d.moved) moveStroke(e);
      } else if (d.box) {
        if (d.moved) box.move(localPoint(e));
      } else if (d.moved || !d.onPin) {
        // Un clic en un pin con la mano un poco inquieta no mueve el mapa.
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        d.x = e.clientX;
        d.y = e.clientY;
        if (dx || dy) queuePan(dx, dy);
      }
    }
    const c = cursorRafRef.current;
    c.pos = localPoint(e);
    c.clientX = e.clientX;
    c.clientY = e.clientY;
    c.onMap = !e.target.closest('[data-map-overlay], .map-marker, .map-measure-point, .zone-handle');
    c.onPin = Boolean(e.target.closest('button'));
    c.markerId = e.target.closest('.map-marker')?.dataset.markerId ?? null;
    if (!c.raf) {
      c.raf = requestAnimationFrame(() => {
        c.raf = 0;
        cursorPxRef.current = c.pos;
        showCoords();
        if (dragRef.current) return;
        updateHover();
        if (propsRef.current.zoneDraft?.tool.waiting) draftRef.current?.point(c.onMap ? spotAtClient(c.clientX, c.clientY) : null);
      });
    }
  }

  function onPointerUp(e) {
    if (e.pointerType === 'touch') {
      onTouchUp(e);
      return;
    }
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    if (d.stroke && d.moved) endStroke(e, e.type !== 'pointercancel');
    if (d.box && d.moved) box.end(e.type !== 'pointercancel');
    if (d.onPin) {
      if (!d.moved) return; // el pin recibe su clic
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      return;
    }
    if (!d.moved && !d.middle && e.type !== 'pointercancel') tapAt(e.clientX, e.clientY, d.dismiss);
  }

  function onPointerLeave() {
    if (!dragRef.current) {
      cancelAnimationFrame(cursorRafRef.current.raf);
      cursorRafRef.current.raf = 0;
      cursorPxRef.current = null;
      showCoords();
      pinsRef.current?.hover(null);
      hoverZone(null);
      draftRef.current?.point(null);
    }
  }

  // --- Con el dedo -------------------------------------------------------------------

  function onTouchDown(e) {
    // El clic que se iba a ignorar era del gesto anterior: este toque sí cuenta, también en un botón.
    suppressClickRef.current = false;
    const touches = touchesRef.current;
    if (e.isPrimary) {
      // Es el único dedo: si quedó otro anotado, se levantó sin que el mapa se enterara.
      touches.clear();
      clearTimeout(touchRef.current?.timer);
      touchRef.current = null;
    }
    if (e.target.closest('a, input, textarea, select, [data-map-overlay]')) return;
    if (touches.size === 0) {
      // Empezar sobre un pin también mueve el mapa; si el dedo no se movió, el pin recibe su clic.
      const dismiss = Boolean(propsRef.current.menuPoint);
      closeMenu();
      const touch = { start: { x: e.clientX, y: e.clientY }, at: e.timeStamp, moved: false, multi: false, onPin: Boolean(e.target.closest('button')), dismiss, longPress: false, timer: 0, stroke: drawsByDragging(propsRef.current.zoneDraft?.tool), box: boxes(e) };
      // Mantener el dedo quieto abre el menú de ese punto. Al dibujar una zona no: se puede empezar despacio.
      const target = e.target;
      if (!touch.stroke) touch.timer = window.setTimeout(() => {
        if (touchRef.current !== touch || touch.moved || touch.multi) return;
        touch.longPress = true;
        openMenuAt(touch.start.x, touch.start.y, target);
      }, LONG_PRESS_MS);
      touchRef.current = touch;
    }
    if (!touchRef.current) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size > 1) {
      const touch = touchRef.current;
      touch.multi = true;
      clearTimeout(touch.timer);
      // Con dos dedos se mueve y se acerca el mapa, aunque el primero ya estuviera dibujando.
      if (touch.stroke && touch.moved) endStroke(e, false);
      touch.stroke = false;
      if (touch.box) box.end(false);
      touch.box = false;
    }
  }

  /** El ícono donde empezó el gesto puede desaparecer al agruparse: el mapa sigue recibiendo ese dedo. */
  function keepTouch(e, p) {
    if (p.kept) return;
    p.kept = true;
    capturePointer(e);
  }

  function onTouchMove(e) {
    const touches = touchesRef.current;
    const p = touches.get(e.pointerId);
    const touch = touchRef.current;
    if (!p || !touch) return;
    if (touch.longPress) return; // el menú ya se abrió: el dedo no mueve el mapa
    if (touches.size >= 2) {
      keepTouch(e, p);
      const [a, b] = touches.values();
      const prev = pinchFrame(a, b);
      p.x = e.clientX;
      p.y = e.clientY;
      const step = pinchStep(prev, pinchFrame(a, b));
      const r = sectionRef.current.getBoundingClientRect();
      queueGesture({ ...step, x: step.x - r.left, y: step.y - r.top });
      touch.moved = true;
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!touch.moved && movedBeyond(touch.start, p)) {
      touch.moved = true;
      clearTimeout(touch.timer);
      if (touch.stroke) startStroke(touch.start.x, touch.start.y);
      if (touch.box) box.start(localPoint({ clientX: touch.start.x, clientY: touch.start.y }));
    }
    if (touch.moved) keepTouch(e, p);
    if (touch.stroke) {
      if (touch.moved) moveStroke(e);
    } else if (touch.box) {
      if (touch.moved) box.move(localPoint(e));
    } else if (dx || dy) queuePan(dx, dy);
  }

  function onTouchUp(e) {
    const touches = touchesRef.current;
    if (!touches.delete(e.pointerId)) return;
    const touch = touchRef.current;
    if (touches.size > 0 || !touch) return; // el dedo que queda sigue moviendo el mapa
    touchRef.current = null;
    clearTimeout(touch.timer);
    if (touch.stroke && touch.moved) endStroke(e, e.type !== 'pointercancel');
    if (touch.box && touch.moved) box.end(e.type !== 'pointercancel');
    if (e.type === 'pointercancel') return;
    if (touch.longPress && e.timeStamp - touch.at < LONG_PRESS_MS) {
      // Fue un toque corto que llegó tarde (la página estaba ocupada): no era para el menú.
      touch.longPress = false;
      propsRef.current.onPointMenu?.(null);
    }
    if (touch.longPress) {
      // Abrió el menú: soltar no elige el pin ni cuenta como toque.
      suppressClickRef.current = touch.onPin;
      lastTapRef.current = null;
      return;
    }
    if (touch.moved || touch.multi) {
      // Si el gesto empezó sobre un pin, ese pin no se elige al soltar.
      suppressClickRef.current = touch.onPin;
      lastTapRef.current = null;
      return;
    }
    if (touch.onPin) return;
    if (isQuiet(e.clientX, e.clientY)) return;
    const o = drawnAt(e.clientX, e.clientY);
    if (o) {
      lastTapRef.current = null;
      openObject(o, e.clientX, e.clientY);
      return;
    }
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    const drawing = Boolean(propsRef.current.zoneDraft?.tool.waiting); // cada toque pone un punto, aunque vayan seguidos
    if (!drawing && isDoubleTap(lastTapRef.current, tap)) {
      lastTapRef.current = null;
      const p = localPoint(e);
      zoomAround(2, p.x, p.y);
      return;
    }
    lastTapRef.current = drawing ? null : tap;
    if (!touch.dismiss) tapEmpty(e.clientX, e.clientY);
  }

  function onClickCapture(e) {
    // detail es 0 cuando el clic viene del teclado: ese siempre cuenta.
    const quiet = e.detail > 0 && isQuiet(e.clientX, e.clientY) && e.target.closest('.map-pins');
    if (!suppressClickRef.current && !quiet) return;
    suppressClickRef.current = false;
    e.stopPropagation();
    e.preventDefault();
  }

  function onDoubleClick(e) {
    if (pointerTypeRef.current === 'touch') return; // el doble toque ya se atendió en onTouchUp
    if (e.target.closest('button, a, input, [data-map-overlay]')) return;
    const { zoneDraft: drawn } = propsRef.current;
    if (drawn && performance.now() - drewAtRef.current < DOUBLE_CLICK_MS) {
      drawn.onChange(closeZone); // en "Libre", doble clic termina
      return;
    }
    if (performance.now() < quietUntilRef.current || drawnAt(e.clientX, e.clientY)) return;
    const p = localPoint(e);
    zoomAround(2, p.x, p.y);
  }

  function onKeyDown(e) {
    switch (e.key) {
      case 'ArrowLeft':
        queuePan(KEY_PAN_PX, 0);
        break;
      case 'ArrowRight':
        queuePan(-KEY_PAN_PX, 0);
        break;
      case 'ArrowUp':
        queuePan(0, KEY_PAN_PX);
        break;
      case 'ArrowDown':
        queuePan(0, -KEY_PAN_PX);
        break;
      case '+':
      case '=':
        zoomAround(2);
        break;
      case '-':
      case '_':
        zoomAround(0.5);
        break;
      case 'Home':
        onCenterSpawn?.();
        break;
      case 'Escape':
        if (propsRef.current.menuPoint) closeMenu();
        else if (onCancelTool) onCancelTool();
        else onSelect?.(null);
        break;
      case 'Enter':
        // Si una herramienta espera un punto (al medir, por ejemplo), Enter da el centro de la vista.
        if (!pick) return;
        pickMiddle();
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  // --- Pines ----------------------------------------------------------------------

  // Los pines se ubican respecto a un punto fijo; al arrastrar solo se mueve el contenedor.
  if (!anchorRef.current || anchorRef.current.bpp !== fullView.bpp) {
    anchorRef.current = { x: Math.round(fullView.cx), z: Math.round(fullView.cz), bpp: fullView.bpp };
  }
  const anchor = anchorRef.current;
  const px = (x) => (x + 0.5 - anchor.x) / fullView.bpp;
  const pz = (z) => (z + 0.5 - anchor.z) / fullView.bpp;

  /** Dónde caben las etiquetas de una herramienta, en los pixeles de px y pz. */
  function labelRoom() {
    const { width, height } = fullView;
    const dx = (fullView.cx - anchor.x) / fullView.bpp - width / 2;
    const dy = (fullView.cz - anchor.z) / fullView.bpp - height / 2;
    const box = (x0, y0, x1, y1) => ({ x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy });
    const taken = [controlsRef.current, infoRef.current].filter(Boolean);
    return {
      area: box(0, 0, width, height * (1 - covered)),
      taken: taken.map((el) => box(el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth, el.offsetTop + el.offsetHeight)),
    };
  }

  const selectedKey = selection?.kind === 'structure' ? selection.key : null;
  const ordered = useMemo(() => groupingOrder(items), [items]);
  const objects = useMemo(
    () => layoutPins(items, { bpp: view.bpp, selectedKey, ordered, markers }),
    [items, ordered, markers, view.bpp, selectedKey],
  );

  const box = usePickBox({ view: fullView, objects, keys: picking?.keys ?? NO_KEYS, onBox });

  // Si una herramienta espera un punto, tocar un pin lo da en su lugar exacto en vez de elegirlo.
  // `keyboard`: se eligió con el teclado (detail 0), y el foco debe pasar al panel.
  const pickStructure = useCallback((item, e) => {
    const { pick: p, picking: many } = propsRef.current;
    if (many) many.onToggle([item]);
    else if (p) p.onPick({ x: item.x, z: item.z }, {});
    else onSelect?.({ kind: 'structure', key: item.key, item }, { keyboard: e?.detail === 0 });
  }, [onSelect]);
  const pickMarker = useCallback((marker, e) => {
    const { pick: p, selection: now } = propsRef.current;
    if (p) {
      p.onPick({ x: marker.x, z: marker.z }, { markerId: marker.id });
      return;
    }
    // Otro clic donde hay varios marcadores encimados pasa al siguiente de los que están ahí
    // (detail 1: ni el teclado ni el segundo clic de un doble clic).
    const again = e?.detail === 1 && now?.kind === 'marker' && now.id === marker.id;
    onSelect?.({ kind: 'marker', id: again ? nextMarkerAt(e.clientX, e.clientY, marker.id) : marker.id }, { keyboard: e?.detail === 0 });
  }, [onSelect]);

  // Un grupo acerca el mapa hasta que sus estructuras se ven una por una.
  const openGroup = useCallback(
    (group) => {
      const { pick: p, picking: many } = propsRef.current;
      if (many) {
        many.onToggle(group.members);
        return;
      }
      if (p) {
        p.onPick({ x: group.item.x, z: group.item.z }, {});
        return;
      }
      quietUntilRef.current = performance.now() + GROUP_QUIET_MS;
      const c = centerOfItems(group.members);
      setView({ cx: c.x + 0.5, cz: c.z + 0.5, bpp: bppToSplit(ordered, group.members, viewRef.current.bpp) });
    },
    [ordered],
  );

  const zones = useMemo(() => markers.filter((m) => m.area), [markers]);
  const focusMap = useCallback(() => canvasRef.current?.focus({ preventScroll: true }), []);

  // Con las flechas se llegó a un ícono que no se ve: el mapa se mueve lo justo para mostrarlo.
  const showBlock = useCallback(
    (x, z) => {
      const v = viewRef.current;
      const p = worldToScreen(v, x + 0.5, z + 0.5);
      const push = (at, total) => {
        const edge = Math.min(48, total / 4);
        const inside = Math.min(160, total / 3);
        if (at < edge) return inside - at;
        return at > total - edge ? total - inside - at : 0;
      };
      const dx = push(p.sx, v.width);
      const dy = push(p.sy, v.height);
      if (dx || dy) queuePan(dx, dy);
    },
    [queuePan],
  );

  async function takeSnapshot() {
    const v = viewRef.current;
    const src = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(v.width));
    out.height = Math.max(1, Math.round(v.height));
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, out.width, out.height);
    const rect = visibleRect(v);
    // En el mismo orden que en pantalla: zonas, estructuras, marcadores y la ruta de "Medir".
    const { items: shownItems, markers: shownMarkers, selection: chosen } = propsRef.current;
    drawZones(ctx, shownMarkers.filter((m) => m.area), v, shownMarkers); // no `zones`: esta función se queda con las del primer dibujo
    const chosenKey = chosen?.kind === 'structure' ? chosen.key : null;
    for (const o of layoutPins(shownItems, { bpp: v.bpp, selectedKey: chosenKey, markers: shownMarkers })) {
      const x = Math.round(o.x - v.cx / v.bpp + v.width / 2);
      const y = Math.round(o.y - v.cz / v.bpp + v.height / 2);
      if (x < -PIN_EDGE_PX || y < -PIN_EDGE_PX || x > v.width + PIN_EDGE_PX || y > v.height + PIN_EDGE_PX) continue;
      drawPin(ctx, x, y, { ...lookOf(o), far: isFar(v.bpp) });
    }
    const tilts = markerTilts(shownMarkers, v.bpp);
    for (const m of shownMarkers) {
      if (!inRect(rect, m.x, m.z)) continue;
      const p = worldToScreen(v, m.x + 0.5, m.z + 0.5);
      drawMarkerPin(ctx, p.sx, p.sy, m, tilts.get(m));
    }
    const route = propsRef.current.measure?.points ?? [];
    if (route.length) {
      const pts = route.map((q) => {
        const p = worldToScreen(v, q.x + 0.5, q.z + 0.5);
        return { x: p.sx, y: p.sy };
      });
      drawMeasureRoute(ctx, pts, measureRoute(route).segments.map((seg) => seg.blocks));
    }
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(t('No se pudo crear la imagen'));
    return {
      png: new Uint8Array(await blob.arrayBuffer()),
      rect: { x0: Math.floor(rect.x0), z0: Math.floor(rect.z0), x1: Math.ceil(rect.x1), z1: Math.ceil(rect.z1) },
      bpp: v.bpp,
    };
  }

  // --- Información ----------------------------------------------------------------

  const legendId = useId();
  const bar = niceScaleBar(fullView.bpp, size.width > NARROW_MAP_PX ? SCALE_BAR_PX : NARROW_SCALE_BAR_PX);
  /** Los estados apagados. "Oculto" no cuenta: es lo normal. */
  const statusesOff = statusFilter?.filtered ? STATUS_INFO().filter((s) => s.key !== 'hidden' && statusFilter.hidden.has(s.key)).length : 0;

  return (
    <section
      ref={sectionRef}
      className="map-section"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
      onDoubleClick={onDoubleClick}
      onClickCapture={onClickCapture}
      onContextMenu={onContextMenu}
      data-picking={pick ? 'true' : undefined}
      data-pick={picking?.drag}
    >
      <canvas
        ref={canvasRef}
        className="map-canvas"
        tabIndex={0}
        role="img"
        aria-label={
          touch
            ? t('Mapa del mundo. Arrastra con un dedo para moverte y separa dos dedos para acercar. Mantén el dedo en un punto para agregar un marcador, medir o usar una herramienta desde ahí. Las estructuras de esta zona están en el panel.')
            : t('Mapa del mundo. Arrastra para moverte y usa la rueda para acercar. Con el teclado: flechas para moverte, más y menos para acercar o alejar, Inicio para volver al punto de partida. Clic derecho en un punto para agregar un marcador, medir o usar una herramienta desde ahí. Las estructuras de esta zona están en el panel.')
        }
        onKeyDown={onKeyDown}
      />

      <ZoneLayer ref={zonesRef} zones={zones} markers={markers} view={fullView} anchor={anchor} selectedId={selection?.kind === 'marker' ? selection.id : null} freshId={freshZone} />

      <PinLayer
        ref={pinsRef}
        view={fullView}
        anchor={anchor}
        objects={objects}
        markers={markers}
        spawn={spawn}
        selection={selection}
        picked={picking || box.effect ? box.keys : null}
        onPickItem={pickStructure}
        onPickMarker={pickMarker}
        onOpenGroup={openGroup}
        onMapKey={onKeyDown}
        onReveal={showBlock}
        onLeave={focusMap}
      >
        {overlay && <ToolLayer shapes={overlay} px={px} pz={pz} bpp={fullView.bpp} {...labelRoom()} />}
        {zoneDraft && <ZoneDraft ref={draftRef} tool={zoneDraft.tool} px={px} pz={pz} bpp={fullView.bpp} area={labelRoom().area} toSpot={spotAtClient} onChange={zoneDraft.onChange} />}
        {measure && <MeasureLayer points={measure.points} px={px} pz={pz} toBlock={blockAtClient} onMove={measure.onMove} />}
        {menuPoint && <span className="map-point-mark" style={{ left: px(menuPoint.x), top: pz(menuPoint.z) }} aria-hidden="true" />}
      </PinLayer>

      <PickBox box={box} width={fullView.width} />

      {/* Mira del centro: en el teléfono las coordenadas de abajo son las de este punto. */}
      <span className="map-crosshair" aria-hidden="true" style={{ top: `${(1 - covered) * 50}%` }} />

      {children}
      {picking && <PickDragSwitch drag={picking.drag} onDrag={picking.onDrag} />}

      <div className="map-info" data-map-overlay data-legend={legendOpen ? 'open' : undefined} ref={infoRef}>
        <div className="map-info-line">
          <span className="map-under" aria-live="off">
            <span className="map-biome" ref={biomeRef} />
            <span className="map-coords" ref={coordsRef} />
          </span>
          <span className="map-scale">
            {formatBlocks(bar.blocks)}
            <span className="map-scale-bar" style={{ width: `${bar.px}px` }} aria-hidden="true" />
          </span>
          {statusFilter && onToggleLegend && (
            <button
              type="button"
              className="map-legend-toggle"
              data-filtered={statusesOff ? 'true' : undefined}
              aria-expanded={legendOpen}
              aria-controls={legendId}
              aria-label={statusesOff ? tn(statusesOff, 'Estados: {n} apagado', 'Estados: {n} apagados') : undefined}
              title={statusesOff ? tn(statusesOff, 'Estados: {n} apagado', 'Estados: {n} apagados') : t('Qué significa cada color, y cuáles se ven')}
              onClick={onToggleLegend}
            >
              {t('Estados')}
              {statusesOff > 0 && (
                <span className="map-legend-off">
                  <Icon name="eye_off" size={16} />
                  {statusesOff}
                </span>
              )}
              <Icon name={legendOpen ? 'down' : 'up'} size={14} />
            </button>
          )}
        </div>
        {statusFilter && (
          <div className="map-legend-filter" id={legendId} role="group" aria-label={t('Mostrar estructuras por estado')}>
            {STATUS_INFO().map((s) => {
              const shown = !statusFilter.hidden.has(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  className="map-legend-item map-legend-btn"
                  aria-pressed={shown}
                  title={shown ? t('Ocultar: {label}', { label: s.label }) : t('Mostrar: {label}', { label: s.label })}
                  onClick={() => statusFilter.onToggle(s.key)}
                >
                  <StatusBadge status={s.key} size={10} className="map-swatch" />
                  {s.label}
                </button>
              );
            })}
            {statusFilter.filtered ? (
              <button type="button" className="map-legend-link" onClick={statusFilter.onShowAll}>
                {t('Mostrar todas')}
              </button>
            ) : (
              <button type="button" className="map-legend-link" onClick={statusFilter.onOnlyUnchecked}>
                {t('Solo sin revisar')}
              </button>
            )}
          </div>
        )}
      </div>
      {loading && <span className="map-loading">{loading === 'real' ? t('Cargando el mapa…') : t('Calculando el mapa…')}</span>}

      <div className="map-controls" data-map-overlay ref={controlsRef}>
        <button type="button" data-spot="zoom" aria-label={t('Acercar')} title={t('Acercar')} onClick={() => zoomAround(2)}>
          <Icon name="plus" size={20} />
        </button>
        <button type="button" aria-label={t('Alejar')} title={t('Alejar')} onClick={() => zoomAround(0.5)}>
          <Icon name="minus" size={20} />
        </button>
        <button type="button" data-spot="spawn" aria-label={homeLabel} title={homeLabel} onClick={onCenterSpawn}>
          <Icon name="spawn" size={18} art={32} />
        </button>
        <button type="button" aria-label={t('Ir a coordenadas')} title={t('Ir a coordenadas')} onClick={onGoTo}>
          <Icon name="goto" size={18} art={32} />
        </button>
        {onToggleMeasure && (
          <button type="button" className="map-measure-toggle" aria-label={t('Medir distancia')} title={measure ? t('Terminar de medir') : t('Medir distancia')} aria-pressed={Boolean(measure)} onClick={onToggleMeasure}>
            <Icon name="measure" size={18} art={32} />
          </button>
        )}
        {onOpenTools && (
          <button
            type="button"
            className="map-tools-toggle"
            aria-label={t('Herramientas')}
            title={t('Herramientas')}
            aria-haspopup="menu"
            aria-expanded={toolsOpen}
            data-tools-toggle
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const s = sectionRef.current.getBoundingClientRect();
              onOpenTools({ sx: r.left - s.left, sy: r.top - s.top });
            }}
          >
            <Icon name="tools" size={18} art={32} />
          </button>
        )}
        {onSnapshot && (
          <button type="button" data-spot="snapshot" aria-label={t('Guardar foto del mapa')} title={t('Guardar foto del mapa')} onClick={onSnapshot}>
            <Icon name="camera" size={18} art={32} />
          </button>
        )}
      </div>
    </section>
  );
}
