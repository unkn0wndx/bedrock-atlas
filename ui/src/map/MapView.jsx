// Vista del mapa: lienzo con los cuadros de biomas, pines de estructuras y de
// marcadores, arrastre, rueda, teclado, coordenadas bajo el cursor y barra de escala.
// Con el dedo (teléfono): un dedo mueve, dos dedos acercan, doble toque acerca y un toque
// elige; las coordenadas son las del centro (la mira).
// Clic derecho (o mantener el dedo quieto) abre el menú de ese punto (onPointMenu). Mientras
// una herramienta espera un punto (pick; "Medir" siempre), cada clic o toque da ese punto en
// lugar de elegir. Lo que dibuja la herramienta va en overlay (ToolLayer.jsx).
//
// La vista (centro y acercamiento) vive aquí para que mover el mapa no vuelva a
// dibujar toda la pantalla. Afuera se avisa con onViewChange, como mucho cada 200 ms.

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isDoubleTap, movedBeyond, pinchFrame, pinchStep } from './gestures.mjs';
import { drawGrid, gridColorsFrom } from './grid-lines.mjs';
import { Glyph, ICONS, Icon } from './icons.jsx';
import MeasureLayer, { MEASURE_GLYPH } from './MeasureLayer.jsx';
import { LONG_PRESS_MS, pinPointOf } from './point-menu.mjs';
import ToolLayer from './ToolLayer.jsx';
import { drawMarkerPin, drawMeasureRoute } from './snapshot-draw.mjs';
import { measureRoute } from './measure.mjs';
import { HIT_HALF_PX, bppToSplit, centerOfItems, groupingOrder, layoutPins, markerTilts } from './pin-layout.mjs';
import { drawGroup, drawPin, readStatusColors } from './pin-sprites.mjs';
import PinLayer from './PinLayer.jsx';
import { createSlimeChunks } from './slime-chunks.mjs';
import { STATUS_INFO } from './structure-types.mjs';
import { LruCache } from './tile-cache.mjs';
import {
  SCALES,
  blockAt,
  centerOn,
  clampBpp,
  inRect,
  niceScaleBar,
  panBy,
  pickScale,
  tileKey,
  tileScreenRect,
  tileSpan,
  tilesForRect,
  viewToFit,
  visibleRect,
  worldToScreen,
  zoomAt,
} from './view.mjs';

/** Cuadros que se guardan en memoria (128×128 px cada uno, ~64 KB). */
export const TILE_CACHE_SIZE = 768;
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
const nf = new Intl.NumberFormat('es-MX');
const slimeChunks = createSlimeChunks();

export function createTileStore() {
  return new LruCache(TILE_CACHE_SIZE, (bmp) => bmp?.close?.());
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
 * @param {{cx: number, cz: number, bpp: number}} [props.initialView]
 * @param {import('./marks.mjs').StructureItem[]} props.items
 * @param {import('../../../core/api/contract.mjs').Marker[]} props.markers
 * @param {{x: number, z: number, label: string}|null} props.spawn
 * @param {{kind: 'structure', key: string}|{kind: 'marker', id: string}|null} props.selection
 * @param {{ points: {x: number, z: number}[], onMove: Function }|null} [props.measure]
 *   la ruta de "Medir": se dibuja y sus puntos se arrastran (ver MeasureLayer.jsx).
 * @param {{ onPick: (p: {x: number, z: number}, info: {markerId?: string}) => void }|null} [props.pick]
 *   una herramienta espera un punto: un clic o toque en el mapa (o en un pin, con su lugar
 *   exacto) lo da en vez de elegir; Enter da el centro de la vista.
 * @param {() => void} [props.onCancelTool]  Esc sobre el mapa cierra la herramienta abierta
 * @param {object[]|null} [props.overlay]  figuras de la herramienta abierta (ToolLayer.jsx). Un
 *   punto con onTap también responde al clic si ahí no hay un ícono.
 * @param {(anchor: {sx: number, sy: number}) => void} [props.onOpenTools]
 *   muestra el botón "Herramientas" (junto a "Medir"); anchor: el botón, en pixeles del mapa
 * @param {boolean} [props.toolsOpen]  su menú está abierto
 * @param {(p: {x: number, z: number, sx: number, sy: number, markerId?: string}|null) => void} [props.onPointMenu]
 *   abre (o cierra, con null) el menú de un punto: bloque y pixel dentro del mapa.
 * @param {{x: number, z: number}|null} [props.menuPoint]  dónde se dibuja la mira mientras el menú está abierto
 */
export default function MapView({
  ref,
  client,
  world,
  dim,
  tileStore,
  initialView,
  items,
  markers,
  spawn,
  selection,
  onSelect,
  showChunkGrid = false,
  showGridLines = false,
  showSlimeChunks = false,
  statusFilter = null,
  onViewChange,
  onCenterSpawn,
  onGoTo,
  onSnapshot,
  measure = null,
  pick = null,
  onCancelTool,
  overlay = null,
  onToggleMeasure,
  onOpenTools,
  toolsOpen = false,
  onPointMenu,
  menuPoint = null,
  label = 'Mapa de la semilla',
  children,
}) {
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(() => ({
    cx: initialView?.cx ?? 0,
    cz: initialView?.cz ?? 0,
    bpp: clampBpp(initialView?.bpp ?? 2),
  }));
  const [loading, setLoading] = useState(false);

  const fullView = useMemo(() => ({ ...view, ...size }), [view, size]);
  const viewRef = useRef(fullView);
  const sizeRef = useRef(size);
  const propsRef = useRef(null);
  propsRef.current = { client, world, dim, tileStore, showChunkGrid, showGridLines, showSlimeChunks, items, markers, measure, pick, onPointMenu, menuPoint, selection };
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const disposedRef = useRef(false);
  const loadingRef = useRef(false);
  const rafRef = useRef(0);
  const panRef = useRef({ dx: 0, dy: 0, raf: 0 });
  const cursorRafRef = useRef({ raf: 0, pos: null, onMap: false });
  /** Dónde está el cursor (pixeles del mapa) o null. Fuera del estado: moverlo no redibuja nada. */
  const cursorPxRef = useRef(null);
  const coordsRef = useRef(null);
  const pinsRef = useRef(null);
  const hoverTimerRef = useRef(0);
  /** Hasta cuándo se descartan los clics sobre los íconos (GROUP_QUIET_MS, TAP_QUIET_MS). */
  const quietUntilRef = useRef(0);
  const dragRef = useRef(null);
  const anchorRef = useRef(null);
  const touchesRef = useRef(new Map()); // dedos sobre el mapa: pointerId → {x, y} de la pantalla
  const touchRef = useRef(null); // el gesto con el dedo en curso
  const lastTapRef = useRef(null);
  const suppressClickRef = useRef(false);
  const pointerTypeRef = useRef('mouse');
  const gestureRef = useRef({ steps: [], raf: 0 });

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      cancelAnimationFrame(panRef.current.raf);
      cancelAnimationFrame(cursorRafRef.current.raf);
      clearTimeout(hoverTimerRef.current);
      cancelAnimationFrame(gestureRef.current.raf);
    };
  }, []);

  // Tamaño del lienzo.
  useLayoutEffect(() => {
    const el = sectionRef.current;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const next = { width: Math.round(r.width), height: Math.round(r.height) };
      sizeRef.current = next;
      setSize((s) => (s.width === next.width && s.height === next.height ? s : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Alto de la leyenda de abajo, para que los avisos queden siempre encima de ella.
  const infoRef = useRef(null);
  useLayoutEffect(() => {
    const info = infoRef.current;
    const section = sectionRef.current;
    if (!info || !section) return undefined;
    const measure = () => section.style.setProperty('--map-info-h', `${info.offsetHeight}px`);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(info);
    return () => ro.disconnect();
  }, []);

  // --- Dibujo -----------------------------------------------------------------

  const requestTiles = useCallback((v, scale, targets, missing) => {
    const { client: c, world: w, dim: d, tileStore: store } = propsRef.current;
    if (!c || !w) return;
    const wk = worldKeyOf(w);
    const worldArg = { seed: w.seed, genVersion: w.genVersion };
    const keep = new Set();
    const ask = (s, tx, tz, priority) => {
      const key = tileKey(wk, d, s, tx, tz);
      const jobKey = `t|${key}`;
      if (keep.has(jobKey)) return;
      keep.add(jobKey);
      if (store.has(key)) return;
      if (c.has(jobKey)) {
        c.reprioritize(jobKey, priority);
        return;
      }
      c.call('tile', { world: worldArg, dim: d, scale: s, tx, tz }, { priority, key: jobKey })
        .then((res) => (res ? toBitmap(res) : null))
        .then((bmp) => {
          if (!bmp) return;
          if (disposedRef.current) {
            bmp.close?.();
            return;
          }
          store.set(key, bmp);
          requestDrawRef.current();
        })
        .catch(() => {
          // Los fallos del motor se avisan con client.onFailure.
        });
    };
    const rect = visibleRect(v);
    // Si falta mucho, primero un mapa más grueso (16 veces menos trabajo por área).
    if (missing > 2 && scale * 4 <= MAX_SCALE) {
      for (const t of tilesForRect(rect, scale * 4)) ask(scale * 4, t.tx, t.tz, -1 + t.d * 0.01);
    }
    for (const t of targets) ask(scale, t.tx, t.tz, t.d);
    // Un cuadro de margen alrededor, con menos prioridad, para que arrastrar no muestre huecos.
    const span = tileSpan(scale);
    const ring = { x0: rect.x0 - span, z0: rect.z0 - span, x1: rect.x1 + span, z1: rect.z1 + span };
    for (const t of tilesForRect(ring, scale)) ask(scale, t.tx, t.tz, 1000 + t.d);
    c.retain('t|', keep);
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const v = viewRef.current;
    if (!canvas || !v.width || !v.height) return;
    const { world: w, dim: d, tileStore: store, showChunkGrid: grid, showGridLines: coordGrid, showSlimeChunks: slimes } = propsRef.current;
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
    const wk = worldKeyOf(w);
    const scale = pickScale(v.bpp);
    const rect = visibleRect(v);
    const targets = tilesForRect(rect, scale);
    let missing = 0;
    for (const t of targets) if (!store.has(tileKey(wk, d, scale, t.tx, t.tz))) missing++;

    if (missing) {
      // Mientras llegan los cuadros de esta escala, se ven los de otras ya calculados.
      for (const s of [scale * 16, scale * 4]) {
        if (s > MAX_SCALE) continue;
        for (const t of tilesForRect(rect, s)) {
          const bmp = store.peek(tileKey(wk, d, s, t.tx, t.tz));
          if (!bmp) continue;
          const r = tileScreenRect(v, s, t.tx, t.tz, dpr);
          ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
        }
      }
      const fine = scale / 4;
      if (fine >= 1) {
        const list = tilesForRect(rect, fine);
        if (list.length <= 600) {
          for (const t of list) {
            const bmp = store.peek(tileKey(wk, d, fine, t.tx, t.tz));
            if (!bmp) continue;
            const r = tileScreenRect(v, fine, t.tx, t.tz, dpr);
            ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
          }
        }
      }
    }
    for (const t of targets) {
      const bmp = store.get(tileKey(wk, d, scale, t.tx, t.tz));
      if (!bmp) continue;
      const r = tileScreenRect(v, scale, t.tx, t.tz, dpr);
      ctx.drawImage(bmp, r.x, r.y, r.w, r.h);
    }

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

    const isLoading = missing > 0;
    if (isLoading !== loadingRef.current) {
      loadingRef.current = isLoading;
      setLoading(isLoading);
    }
    requestTiles(v, scale, targets, missing);
  }, [requestTiles]);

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
  }, [fullView, world?.seed, world?.genVersion, dim, showChunkGrid, showGridLines, showSlimeChunks, client, draw]);

  // Las coordenadas de abajo: el bloque bajo el cursor o, sin cursor, el del centro.
  const showCoords = useCallback(() => {
    const v = viewRef.current;
    const p = cursorPxRef.current;
    const b = p && v.width ? blockAt(v, p.x, p.y) : { x: Math.floor(v.cx), z: Math.floor(v.cz) };
    const text = `X ${b.x} · Z ${b.z}`;
    if (coordsRef.current && coordsRef.current.textContent !== text) coordsRef.current.textContent = text;
  }, []);
  useLayoutEffect(showCoords, [fullView, showCoords]);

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
      });
    };
    clearTimeout(n.timer);
    const wait = 200 - (performance.now() - n.last);
    if (wait <= 0) fire();
    else n.timer = setTimeout(fire, wait);
    return () => clearTimeout(n.timer);
  }, [fullView]);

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
      const s = sizeRef.current;
      return pickView(zoomAt({ ...v, ...s }, factor, sx ?? s.width / 2, sy ?? s.height / 2));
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
      getView: () => pickView(viewRef.current),
      getSize: () => sizeRef.current,
      setView: (v) => setView({ cx: v.cx, cz: v.cz, bpp: clampBpp(v.bpp) }),
      centerOn: (x, z, bpp) => setView((v) => pickView(centerOn(v, x, z, bpp ?? v.bpp))),
      // Muestra todos esos bloques (lo de una herramienta); coverBottom: lo que tapa el panel de abajo.
      fit: (points, { coverBottom = 0, minBpp, maxBpp } = {}) => {
        const { width, height } = sizeRef.current;
        const v = width && height ? viewToFit(points, width, height, { coverBottom, minBpp, maxBpp }) : null;
        if (v) setView(v);
      },
      zoomBy: (factor) => zoomAround(factor),
      snapshot: () => takeSnapshot(),
      // Mueve el mapa si el bloque quedó tapado (por ejemplo, por el panel de abajo del teléfono).
      reveal: (x, z, coverBottom = 0) => {
        const v = viewRef.current;
        if (!v.width || !v.height) return;
        const p = worldToScreen(v, x + 0.5, z + 0.5);
        const visibleH = Math.max(1, v.height - coverBottom);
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

  function localPoint(e) {
    const r = sectionRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Bloque bajo un punto de la pantalla (clientX, clientY). */
  const blockAtClient = useCallback((clientX, clientY) => {
    const r = sectionRef.current.getBoundingClientRect();
    return blockAt(viewRef.current, clientX - r.left, clientY - r.top);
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
    const drawn = pinsRef.current?.objectAt(sx, sy)?.item;
    const pin = pinPointOf(target) ?? (drawn ? { x: drawn.x, z: drawn.z } : null);
    const b = pin ?? blockAt(viewRef.current, sx, sy);
    open(pin?.markerId ? { x: b.x, z: b.z, sx, sy, markerId: pin.markerId } : { x: b.x, z: b.z, sx, sy });
  }

  /** Clic o toque sin arrastrar sobre el mapa vacío: da el punto a la herramienta que lo espera, o quita la selección. */
  function tapEmpty(clientX, clientY) {
    const p = propsRef.current.pick;
    const s = tappedShape(clientX, clientY);
    if (p) p.onPick(s ? { x: s.x, z: s.z } : blockAtClient(clientX, clientY), {});
    else if (s) s.onTap();
    else onSelect?.(null);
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
    if (performance.now() < quietUntilRef.current) return;
    const o = drawnAt(clientX, clientY);
    if (o) openObject(o);
    else if (!dismiss) tapEmpty(clientX, clientY);
  }

  /** Estructura o grupo del lienzo de los íconos bajo un punto de la pantalla (los botones se atienden solos). */
  function drawnAt(clientX, clientY) {
    const r = sectionRef.current.getBoundingClientRect();
    return pinsRef.current?.objectAt(clientX - r.left, clientY - r.top) ?? null;
  }

  function openObject(o) {
    quietUntilRef.current = performance.now() + TAP_QUIET_MS;
    if (o.kind === 'group') openGroup(o);
    else pickStructure(o.item);
  }

  // Lo que está bajo el cursor se resalta (en el lienzo hay que decírselo a PinLayer).
  function updateHover() {
    const c = cursorRafRef.current;
    pinsRef.current?.hover(c.onMap && cursorPxRef.current && !dragRef.current ? pinsRef.current.objectAt(cursorPxRef.current.x, cursorPxRef.current.y) : null);
  }

  // Mientras el mapa se mueve bajo el cursor no se resalta nada; al parar, lo que haya quedado.
  function settleHover() {
    pinsRef.current?.hover(null);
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
    if (e.button !== 0 || e.target.closest('a, input, textarea, select, [data-map-overlay]')) return;
    // Con el menú abierto, el primer clic solo lo cierra.
    const dismiss = Boolean(propsRef.current.menuPoint);
    closeMenu();
    // Empezar sobre un pin también mueve el mapa, como con el dedo. El puntero se captura hasta
    // que se mueve: si no, el pin no recibiría su clic.
    const onPin = Boolean(e.target.closest('button'));
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, dismiss, onPin };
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
        if (d.onPin) capturePointer(e);
      }
      // Un clic en un pin con la mano un poco inquieta no mueve el mapa.
      if (d.moved || !d.onPin) {
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        d.x = e.clientX;
        d.y = e.clientY;
        if (dx || dy) queuePan(dx, dy);
      }
    }
    const c = cursorRafRef.current;
    c.pos = localPoint(e);
    c.onMap = !e.target.closest('[data-map-overlay], .map-marker, .map-measure-point');
    if (!c.raf) {
      c.raf = requestAnimationFrame(() => {
        c.raf = 0;
        cursorPxRef.current = c.pos;
        showCoords();
        if (!dragRef.current) updateHover();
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
    if (d.onPin) {
      if (!d.moved) return; // el pin recibe su clic
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      return;
    }
    if (!d.moved && e.type !== 'pointercancel') tapAt(e.clientX, e.clientY, d.dismiss);
  }

  function onPointerLeave() {
    if (!dragRef.current) {
      cancelAnimationFrame(cursorRafRef.current.raf);
      cursorRafRef.current.raf = 0;
      cursorPxRef.current = null;
      showCoords();
      pinsRef.current?.hover(null);
    }
  }

  // --- Con el dedo -------------------------------------------------------------------

  function onTouchDown(e) {
    if (e.target.closest('a, input, textarea, select, [data-map-overlay]')) return;
    const touches = touchesRef.current;
    if (touches.size === 0) {
      // Empezar sobre un pin también mueve el mapa; si el dedo no se movió, el pin recibe su clic.
      const dismiss = Boolean(propsRef.current.menuPoint);
      closeMenu();
      const t = { start: { x: e.clientX, y: e.clientY }, at: e.timeStamp, moved: false, multi: false, onPin: Boolean(e.target.closest('button')), dismiss, longPress: false, timer: 0 };
      // Mantener el dedo quieto abre el menú de ese punto.
      const target = e.target;
      t.timer = window.setTimeout(() => {
        if (touchRef.current !== t || t.moved || t.multi) return;
        t.longPress = true;
        openMenuAt(t.start.x, t.start.y, target);
      }, LONG_PRESS_MS);
      touchRef.current = t;
      suppressClickRef.current = false;
    }
    if (!touchRef.current) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size > 1) {
      touchRef.current.multi = true;
      clearTimeout(touchRef.current.timer);
    }
  }

  function onTouchMove(e) {
    const touches = touchesRef.current;
    const p = touches.get(e.pointerId);
    const t = touchRef.current;
    if (!p || !t) return;
    if (t.longPress) return; // el menú ya se abrió: el dedo no mueve el mapa
    if (touches.size >= 2) {
      const [a, b] = touches.values();
      const prev = pinchFrame(a, b);
      p.x = e.clientX;
      p.y = e.clientY;
      const step = pinchStep(prev, pinchFrame(a, b));
      const r = sectionRef.current.getBoundingClientRect();
      queueGesture({ ...step, x: step.x - r.left, y: step.y - r.top });
      t.moved = true;
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!t.moved && movedBeyond(t.start, p)) {
      t.moved = true;
      clearTimeout(t.timer);
    }
    if (dx || dy) queuePan(dx, dy);
  }

  function onTouchUp(e) {
    const touches = touchesRef.current;
    if (!touches.delete(e.pointerId)) return;
    const t = touchRef.current;
    if (touches.size > 0 || !t) return; // el dedo que queda sigue moviendo el mapa
    touchRef.current = null;
    clearTimeout(t.timer);
    if (e.type === 'pointercancel') return;
    if (t.longPress && e.timeStamp - t.at < LONG_PRESS_MS) {
      // Fue un toque corto que llegó tarde (la página estaba ocupada): no era para el menú.
      t.longPress = false;
      propsRef.current.onPointMenu?.(null);
    }
    if (t.longPress) {
      // Abrió el menú: soltar no elige el pin ni cuenta como toque.
      suppressClickRef.current = t.onPin;
      lastTapRef.current = null;
      return;
    }
    if (t.moved || t.multi) {
      // Si el gesto empezó sobre un pin, ese pin no se elige al soltar.
      suppressClickRef.current = t.onPin;
      lastTapRef.current = null;
      return;
    }
    if (t.onPin) return;
    if (performance.now() < quietUntilRef.current) return;
    const o = drawnAt(e.clientX, e.clientY);
    if (o) {
      lastTapRef.current = null;
      openObject(o);
      return;
    }
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastTapRef.current, tap)) {
      lastTapRef.current = null;
      const p = localPoint(e);
      zoomAround(2, p.x, p.y);
      return;
    }
    lastTapRef.current = tap;
    if (!t.dismiss) tapEmpty(e.clientX, e.clientY);
  }

  function onClickCapture(e) {
    // detail es 0 cuando el clic viene del teclado: ese siempre cuenta.
    const quiet = e.detail > 0 && performance.now() < quietUntilRef.current && e.target.closest('.map-pins');
    if (!suppressClickRef.current && !quiet) return;
    suppressClickRef.current = false;
    e.stopPropagation();
    e.preventDefault();
  }

  function onDoubleClick(e) {
    if (pointerTypeRef.current === 'touch') return; // el doble toque ya se atendió en onTouchUp
    if (e.target.closest('button, a, input, [data-map-overlay]')) return;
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
        pick.onPick({ x: Math.floor(viewRef.current.cx), z: Math.floor(viewRef.current.cz) }, {});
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

  const selectedKey = selection?.kind === 'structure' ? selection.key : null;
  const ordered = useMemo(() => groupingOrder(items), [items]);
  const objects = useMemo(
    () => layoutPins(items, { bpp: view.bpp, selectedKey, ordered, markers }),
    [items, ordered, markers, view.bpp, selectedKey],
  );

  // Si una herramienta espera un punto, tocar un pin lo da en su lugar exacto en vez de elegirlo.
  const pickStructure = useCallback((item) => {
    const p = propsRef.current.pick;
    if (p) p.onPick({ x: item.x, z: item.z }, {});
    else onSelect?.({ kind: 'structure', key: item.key, item });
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
    onSelect?.({ kind: 'marker', id: again ? nextMarkerAt(e.clientX, e.clientY, marker.id) : marker.id });
  }, [onSelect]);

  // Un grupo acerca el mapa hasta que sus estructuras se ven una por una.
  const openGroup = useCallback(
    (group) => {
      const p = propsRef.current.pick;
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
    const colors = readStatusColors(sectionRef.current);
    // En el mismo orden que en pantalla: estructuras, marcadores y la ruta de "Medir".
    const { items: shownItems, markers: shownMarkers, selection: chosen } = propsRef.current;
    const chosenKey = chosen?.kind === 'structure' ? chosen.key : null;
    for (const o of layoutPins(shownItems, { bpp: v.bpp, selectedKey: chosenKey, markers: shownMarkers })) {
      const x = Math.round(o.x - v.cx / v.bpp + v.width / 2);
      const y = Math.round(o.y - v.cz / v.bpp + v.height / 2);
      if (x < -PIN_EDGE_PX || y < -PIN_EDGE_PX || x > v.width + PIN_EDGE_PX || y > v.height + PIN_EDGE_PX) continue;
      if (o.kind === 'group') drawGroup(ctx, x, y, colors, o.members);
      else drawPin(ctx, x, y, colors, o.item);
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
    if (!blob) throw new Error('No se pudo crear la imagen');
    return {
      png: new Uint8Array(await blob.arrayBuffer()),
      rect: { x0: Math.floor(rect.x0), z0: Math.floor(rect.z0), x1: Math.ceil(rect.x1), z1: Math.ceil(rect.z1) },
      bpp: v.bpp,
    };
  }

  // --- Información ----------------------------------------------------------------

  const bar = niceScaleBar(fullView.bpp, 110);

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
    >
      <canvas
        ref={canvasRef}
        className="map-canvas"
        tabIndex={0}
        role="img"
        aria-label="Mapa de biomas. Arrastra para moverte y usa la rueda para acercar. Con el teclado: flechas para moverte, más y menos para acercar o alejar, Inicio para volver al spawn. Clic derecho en un punto para agregar un marcador, medir o usar una herramienta desde ahí. Las estructuras de esta zona están en el panel."
        onKeyDown={onKeyDown}
      />

      <PinLayer
        ref={pinsRef}
        view={fullView}
        anchor={anchor}
        objects={objects}
        markers={markers}
        spawn={spawn}
        selection={selection}
        onPickItem={pickStructure}
        onPickMarker={pickMarker}
        onOpenGroup={openGroup}
        onMapKey={onKeyDown}
        onReveal={showBlock}
        onLeave={focusMap}
      >
        {overlay && <ToolLayer shapes={overlay} px={px} pz={pz} bpp={fullView.bpp} />}
        {measure && <MeasureLayer points={measure.points} px={px} pz={pz} toBlock={blockAtClient} onMove={measure.onMove} />}
        {menuPoint && <span className="map-point-mark" style={{ left: px(menuPoint.x), top: pz(menuPoint.z) }} aria-hidden="true" />}
      </PinLayer>

      {/* Mira del centro: en el teléfono las coordenadas de abajo son las de este punto. */}
      <span className="map-crosshair" aria-hidden="true" />

      {children}

      <div className="map-info" data-map-overlay ref={infoRef}>
        <span className="map-coords" aria-live="off" ref={coordsRef} />
        <span className="map-scale">
          <span className="map-scale-bar" style={{ width: `${bar.px}px` }} aria-hidden="true" />
          {nf.format(bar.blocks)} {bar.blocks === 1 ? 'bloque' : 'bloques'}
        </span>
        {statusFilter ? (
          <span className="map-legend-filter" role="group" aria-label="Mostrar estructuras por estado">
            {STATUS_INFO.map((s) => {
              const shown = !statusFilter.hidden.has(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  className="map-legend-item map-legend-btn"
                  aria-pressed={shown}
                  title={shown ? `Ocultar: ${s.label}` : `Mostrar: ${s.label}`}
                  onClick={() => statusFilter.onToggle(s.key)}
                >
                  <span className="map-swatch" data-status={s.key} aria-hidden="true" />
                  {s.label}
                </button>
              );
            })}
            {statusFilter.hidden.size > 0 ? (
              <button type="button" className="map-legend-link" onClick={statusFilter.onShowAll}>
                Mostrar todas
              </button>
            ) : (
              <button type="button" className="map-legend-link" onClick={statusFilter.onOnlyUnchecked}>
                Solo sin revisar
              </button>
            )}
          </span>
        ) : (
          STATUS_INFO.map((s) => (
            <span key={s.key} className="map-legend-item">
              <span className="map-swatch" data-status={s.key} aria-hidden="true" />
              {s.label}
            </span>
          ))
        )}
        {loading && <span className="map-loading">Calculando el mapa…</span>}
      </div>

      <div className="map-controls" data-map-overlay>
        <button type="button" data-spot="zoom" aria-label="Acercar" title="Acercar" onClick={() => zoomAround(2)}>
          <Icon name="plus" size={20} />
        </button>
        <button type="button" aria-label="Alejar" title="Alejar" onClick={() => zoomAround(0.5)}>
          <Icon name="minus" size={20} />
        </button>
        <button type="button" data-spot="spawn" aria-label="Centrar en el spawn" title="Centrar en el spawn" onClick={onCenterSpawn}>
          <Icon name="spawn" size={18} />
        </button>
        <button type="button" aria-label="Ir a coordenadas" title="Ir a coordenadas" onClick={onGoTo}>
          <Icon name="goto" size={18} />
        </button>
        {onToggleMeasure && (
          <button type="button" className="map-measure-toggle" aria-label="Medir distancia" title={measure ? 'Terminar de medir' : 'Medir distancia'} aria-pressed={Boolean(measure)} onClick={onToggleMeasure}>
            <Glyph d={MEASURE_GLYPH} size={18} />
          </button>
        )}
        {onOpenTools && (
          <button
            type="button"
            className="map-tools-toggle"
            aria-label="Herramientas"
            title="Herramientas"
            aria-haspopup="menu"
            aria-expanded={toolsOpen}
            data-tools-toggle
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const s = sectionRef.current.getBoundingClientRect();
              onOpenTools({ sx: r.left - s.left, sy: r.top - s.top });
            }}
          >
            <Glyph d={ICONS.tools} size={18} />
          </button>
        )}
        {onSnapshot && (
          <button type="button" data-spot="snapshot" aria-label="Guardar foto del mapa" title="Guardar foto del mapa" onClick={onSnapshot}>
            <Icon name="camera" size={18} />
          </button>
        )}
      </div>
    </section>
  );
}
