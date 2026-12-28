// i18n: archivo sin textos
// Las cuentas para dibujar las zonas (ZoneLayer.jsx): cuáles se ven, qué tan fuerte se pintan según lo que
// miden en pantalla, dónde cabe su nombre y cuál se tocó. Funciones puras (zone-shapes.test.mjs).

import { zoneBounds, zoneContains, zoneOutline } from '../../../core/zones/area.mjs';

/**
 * @typedef {import('./zone-templates.mjs').Zone} Zone
 * @typedef {import('./view.mjs').Rect} Rect
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box  en pixeles
 */

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
/** De 0 a 1 conforme `n` va de `from` a `to`. */
const ramp = (n, from, to) => clamp((n - from) / (to - from), 0, 1);

/** Una zona más chica que esto en pantalla no se dibuja ni se puede tocar: ahí ya está su marcador. */
const MIN_PX = 7;

/** Lo que mide en pantalla su lado más corto. */
function shortSide(zone, bpp) {
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  return Math.min(x1 - x0, z1 - z0) / bpp;
}

// ---------------------------------------------------------------- cuál se tocó

const surfaces = new WeakMap();
/** Cuántos bloques mide un área, más o menos. Se guarda con ella: buscar cuál se tocó pasa en cada movimiento. */
function surfaceOf(area) {
  let blocks = surfaces.get(area);
  if (blocks === undefined) {
    if (area.shape === 'circle') blocks = Math.PI * area.r ** 2;
    else {
      const { points } = area;
      blocks = Math.abs(points.reduce((sum, [x, z], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * z, 0)) / 2;
    }
    surfaces.set(area, blocks);
  }
  return blocks;
}

/** ¿La pantalla entera queda adentro? Entonces no se ve su orilla, y tocar el mapa no es tocarla a ella. */
const fillsView = (zone, { x0, z0, x1, z1 }) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].every(([x, z]) => zoneContains(zone, x, z));

/**
 * La zona que hay en un bloque, si se ve en pantalla. Entre varias encimadas, la más chica: la grande se puede
 * tocar por fuera. `after`: la que ya estaba elegida; otro toque ahí mismo pasa a la que sigue.
 * @template {Zone & { id: string }} T
 * @param {T[]} zones
 * @param {number} x
 * @param {number} z
 * @param {{ rect: Rect, bpp: number, after?: string|null }} view
 * @returns {T|null}
 */
export function zoneAt(zones, x, z, { rect, bpp, after = null }) {
  const here = zones
    .filter((zone) => zoneContains(zone, x, z) && shortSide(zone, bpp) >= MIN_PX && !fillsView(zone, rect))
    .sort((a, b) => surfaceOf(a.area) - surfaceOf(b.area));
  const at = after === null ? -1 : here.findIndex((zone) => zone.id === after);
  return here[(at + 1) % here.length] ?? null;
}

/**
 * ¿Ya se ve bien en esa parte del mapa? Se ve la mitad de ella, o ella ocupa buena parte de lo que se ve. Al
 * elegir una así, el mapa no se mueve aunque su marcador quede fuera.
 * @param {Zone} zone
 * @param {Rect} rect
 */
export function isInSight(zone, rect) {
  const b = zoneBounds(zone);
  const both = Math.max(0, Math.min(b.x1, rect.x1) - Math.max(b.x0, rect.x0)) * Math.max(0, Math.min(b.z1, rect.z1) - Math.max(b.z0, rect.z0));
  return both >= 0.5 * (b.x1 - b.x0) * (b.z1 - b.z0) || both >= 0.4 * (rect.x1 - rect.x0) * (rect.z1 - rect.z0);
}

// ---------------------------------------------------------------- qué se dibuja y qué tan fuerte

/**
 * Las que se ven, de la más grande a la más chica: así ninguna queda tapada.
 * @template {Zone & { id: string }} T
 * @param {T[]} zones
 * @param {{ rect: Rect, bpp: number, keepId?: string|null }} view  keepId: la elegida, que se ve aunque mida muy poco
 * @returns {T[]}
 */
export function zonesToDraw(zones, { rect, bpp, keepId = null }) {
  const seen = zones.filter((zone) => {
    const b = zoneBounds(zone);
    if (!b || b.x0 >= rect.x1 || b.x1 <= rect.x0 || b.z0 >= rect.z1 || b.z1 <= rect.z0) return false;
    return zone.id === keepId || shortSide(zone, bpp) >= MIN_PX;
  });
  return seen.sort((a, b) => surfaceOf(b.area) - surfaceOf(a.area));
}

/**
 * Qué tan fuerte se pinta. De lejos solo queda su orilla, delgada, para que muchas juntas no hagan una mancha; y
 * por dentro de una más grande que la pantalla el color se aclara, para que el mapa se siga leyendo.
 * @param {Zone} zone
 * @param {number} bpp
 * @param {number} viewSide  lo que mide el lado más corto del mapa, en pixeles
 * @returns {{ fill: number, line: number, glow: number }}  opacidad del relleno, ancho de la orilla y del brillo de adentro
 */
export function zoneInk(zone, bpp, viewSide) {
  const side = shortSide(zone, bpp);
  const inside = ramp(side, viewSide, viewSide * 3);
  const fill = 0.17 * ramp(side, 8, 44) * (1 - 0.65 * inside);
  return { fill: Math.round(fill * 1000) / 1000, line: side < 20 ? 1.5 : 2.5, glow: side < 36 ? 0 : Math.round(clamp(side * 0.09, 5, 20)) };
}

// ---------------------------------------------------------------- el nombre

/** Tamaños de letra que se prueban, de grande a chico. */
const LETTERS = [30, 26, 22, 19, 17, 15, 13, 12];
/** Ancho de una letra respecto a su tamaño, con margen: medir el texto en cada cuadro costaría más. */
const LETTER_WIDTH = 0.6;
const LINE_HEIGHT = 1.2;
/** El renglón de la medida, respecto al nombre, y desde qué tamaño de nombre se pone. */
export const SIZE_LINE = 0.62;
const SIZE_LINE_FROM = 17;
const MARGIN = 6;
/** Lo que ocupa el marcador, desde su punta: el nombre no va debajo de él. */
const PIN = Object.freeze({ x0: -24, y0: -52, x1: 24, y1: 5 });

const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const boxAt = (x, y, w, h) => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });

/** ¿Un lado pasa por el cuadro? (Liang-Barsky) */
function crosses([ax, ay], [bx, by], box) {
  let from = 0;
  let to = 1;
  const [dx, dy] = [bx - ax, by - ay];
  for (const [p, q] of [[-dx, ax - box.x0], [dx, box.x1 - ax], [-dy, ay - box.y0], [dy, box.y1 - ay]]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
    if (from > to) return false;
  }
  return true;
}

/** Los tramos de adentro a esa altura: [desde, hasta], de izquierda a derecha. */
function spansAt(points, y) {
  const xs = [];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  });
  xs.sort((a, b) => a - b);
  const spans = [];
  for (let i = 1; i < xs.length; i += 2) spans.push([xs[i - 1], xs[i]]);
  return spans;
}

const insidePolygon = (points, x, y) => spansAt(points, y).some(([a, b]) => x >= a && x <= b);

/**
 * Dónde y de qué tamaño va el nombre: debajo del marcador o, si ahí no cabe, donde quede más grande.
 * @param {Zone} zone
 * @param {string} name
 * @param {number} bpp
 * @param {{ x: number, z: number }[]} [others]  los demás marcadores: el nombre tampoco va debajo de ellos
 * @returns {{ x: number, y: number, letter: number, size: boolean }|null}
 *   en pixeles desde el centro del bloque del marcador; size: también cabe la medida. Null si no cabe.
 */
export function labelSpot(zone, name, bpp, others = []) {
  const edge = zoneBounds(zone);
  const pins = [PIN];
  for (const m of others) {
    if (m.x < edge.x0 || m.x >= edge.x1 || m.z < edge.z0 || m.z >= edge.z1 || (m.x === zone.x && m.z === zone.z)) continue;
    const [x, y] = [(m.x - zone.x) / bpp, (m.z - zone.z) / bpp];
    pins.push({ x0: PIN.x0 + x, y0: PIN.y0 + y, x1: PIN.x1 + x, y1: PIN.y1 + y });
  }
  const circle = zone.area.shape === 'circle';
  const r = circle ? zone.area.r / bpp : 0;
  // Las esquinas van sobre las líneas entre bloques y el marcador, a la mitad del suyo.
  const points = circle ? null : zone.area.points.map(([dx, dz]) => [(dx - 0.5) / bpp, (dz - 0.5) / bpp]);
  const fits = (box) => {
    if (pins.some((pin) => overlap(box, pin))) return false;
    const [x0, y0, x1, y1] = [box.x0 - MARGIN, box.y0 - MARGIN, box.x1 + MARGIN, box.y1 + MARGIN];
    if (circle) return Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1)) <= r;
    return insidePolygon(points, (x0 + x1) / 2, (y0 + y1) / 2) && !points.some((p, i) => crosses(p, points[(i + 1) % points.length], { x0, y0, x1, y1 }));
  };

  const ys = circle ? [-r, r] : points.map((p) => p[1]);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const xs = circle ? [-r, r] : points.map((p) => p[0]);
  const biggest = clamp(Math.min(bottom - top, Math.max(...xs) - Math.min(...xs)) * 0.12, LETTERS[LETTERS.length - 1], LETTERS[0]);
  const rows = circle ? [] : [0.5, 0.35, 0.65, 0.2, 0.8].map((k) => top + (bottom - top) * k);
  // Debajo del marcador y, si algo estorba, un poco más abajo.
  const below = [0, 10, 20, 30, 40, 50].map((gap) => PIN.y1 + MARGIN + gap);
  const middles = rows.flatMap((y) => spansAt(points, y).map(([a, b]) => [(a + b) / 2, y]));

  for (const letter of LETTERS) {
    if (letter > biggest) continue;
    const w = Math.max(1, name.length) * letter * LETTER_WIDTH;
    for (const size of letter >= SIZE_LINE_FROM ? [true, false] : [false]) {
      const h = letter * LINE_HEIGHT * (size ? 1 + SIZE_LINE : 1);
      for (const [x, y] of [...below.map((from) => [0, from + h / 2]), ...middles]) {
        if (fits(boxAt(x, y, w, h))) return { x, y, letter, size };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- trazos

/**
 * El trazo de una zona, para un <path>. `toX` y `toY` pasan de bloques a pixeles; el centro de un círculo va a la
 * mitad de su bloque.
 */
export function zonePath(zone, toX, toY, bpp) {
  if (zone.area.shape === 'circle') {
    const [x, y, r] = [toX(zone.x + 0.5), toY(zone.z + 0.5), zone.area.r / bpp];
    return `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`;
  }
  return `M${zoneOutline(zone).map(([x, z]) => `${toX(x)} ${toY(z)}`).join('L')}z`;
}

/** Desde qué tamaño en pantalla se distinguen los chunks dentro de la zona que se está dibujando. */
const MIN_CHUNK_PX = 7;

/** El cuadro que se repite para pintar las líneas de los chunks, o null si de lejos no se distinguirían. */
export function chunkGrid(toX, toY, bpp) {
  const side = 16 / bpp;
  return side < MIN_CHUNK_PX ? null : { x: toX(0) % side, y: toY(0) % side, side };
}

/** Un lado más corto que esto no lleva el punto para agregarle una esquina: taparía las suyas. */
const MIN_SIDE_PX = 72;

/**
 * La mitad de cada lado donde cabe agregar una esquina. `i` es el lugar que tomaría.
 * @param {import('../../../core/zones/area.mjs').Point[]} corners
 * @returns {{ i: number, x: number, z: number }[]}
 */
export function sideMiddles(corners, bpp) {
  return corners.flatMap(([ax, az], at) => {
    const [bx, bz] = corners[(at + 1) % corners.length];
    return Math.hypot(bx - ax, bz - az) / bpp < MIN_SIDE_PX ? [] : [{ i: at + 1, x: (ax + bx) / 2, z: (az + bz) / 2 }];
  });
}

/** Con lados más cortos que esto, los puntos de las esquinas se enciman y no se puede tomar ninguna. */
const MIN_CORNER_GAP_PX = 20;

/**
 * Si las esquinas están tan juntas en pantalla que hay que acercarse para tomarlas: pasa con los contornos en
 * escalera de las medidas del juego. Las de un rectángulo se muestran siempre.
 * @param {import('../../../core/zones/area.mjs').Point[]} corners
 */
export function cornersCrowded(corners, bpp) {
  if (corners.length <= 4) return false;
  const sides = corners.map(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length];
    return Math.hypot(bx - ax, bz - az) / bpp;
  });
  return sides.sort((a, b) => a - b)[Math.floor(sides.length / 2)] < MIN_CORNER_GAP_PX;
}

/** Lo que mide la etiqueta con las medidas en vivo y lo que se separa del puntero (zones.css). */
const NOTE = Object.freeze({ width: 150, height: 48, gap: 20, touchGap: 56 });

/**
 * Dónde va esa etiqueta: abajo a la derecha del puntero, o del lado donde quepa. Con el dedo va arriba, donde la
 * mano no la tapa.
 * @param {{ x: number, y: number }} at
 * @param {Box|null} area  lo que se ve del mapa
 * @param {boolean} touch
 * @returns {{ x: number, y: number }}  su esquina de arriba a la izquierda
 */
export function noteSpot(at, area, touch) {
  const { width, height, gap, touchGap } = NOTE;
  let x = touch ? at.x - width / 2 : at.x + gap;
  let y = touch ? at.y - touchGap - height : at.y + gap;
  if (!area) return { x, y };
  if (!touch && x + width > area.x1) x = at.x - gap - width;
  if (!touch && y + height > area.y1) y = at.y - gap - height;
  if (touch && y < area.y0) y = at.y + touchGap;
  x = clamp(x, area.x0 + 8, Math.max(area.x0 + 8, area.x1 - width - 8));
  y = clamp(y, area.y0 + 8, Math.max(area.y0 + 8, area.y1 - height - 8));
  return { x, y };
}
