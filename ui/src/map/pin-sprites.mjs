// El dibujo de los pines de estructuras: la pieza suelta con un filo de color que dice su estado y,
// si ya la revisaste, su insignia. Todo sale de una sola cuadrícula de pixeles (pinGrid), sin DOM:
// los botones y las listas la usan como imagen (PinImage.jsx); el lienzo (PinCanvas.jsx) y la foto
// del mapa la pintan con drawPin. Así se ven igual en todos lados.

import { gridRuns, grayGrid, pieceGrid } from './pixel-art.mjs';
import { structureArt } from './pixel-icons.mjs';
import { paintPickSlot, paintPickTick } from './pick-mark.mjs';
import { LruCache } from './tile-cache.mjs';

/** El filo de cada estado: los mismos de tokens.css (--st-ring); una prueba lo revisa. */
export const STATUS_RING = Object.freeze({ unchecked: '#DDE5E0', found: '#6EA8FE', completed: '#57D38C', missing: '#F27B6B', hidden: '#8E9AA6' });
/** El borde oscuro de afuera: separa el filo de los biomas claros (nieve, desierto). */
const EDGE = '#0B0F0D';
/** Contorno punteado de una marca huérfana. */
const ORPHAN = '#F4B740';
/** Segundo filo de la elegida. */
const CHOSEN = '#FFFFFF';
/** La marca de una ciudad con barco. */
const SHIP = Object.freeze({ paper: '#F0E6FF', ink: '#3B2456' });
/** La marca de una que agregaste tú. */
const ADDED = Object.freeze({ paper: '#CFF5DF', ink: '#0E3B23' });
/** La marca de una que está en otro lugar: el ámbar de su línea en el mapa. */
const MOVED = Object.freeze({ paper: '#F4B740', ink: EDGE });
/** La marca de lo que tiene fotos, también en los marcadores. */
const PHOTO = Object.freeze({ paper: '#FFFFFF', ink: '#8A2D6B' });
/** El número de cuántas hay en el mismo punto. */
const COUNT = Object.freeze({ paper: '#151B18', ink: '#FFFFFF' });

/** Lado del dibujo completo, con lo que sobresale; el centro es el lugar de la estructura. */
export const PIN_SIDE = 52;
/** De lejos (isFar en pin-layout.mjs) la pieza mide la mitad. */
export const PIN_SIDE_FAR = 36;

/** Lo que va dentro de cada insignia, en 5×5. */
const SIGNS = {
  found: ['.....', '.###.', '.###.', '.###.', '.....'],
  completed: ['....#', '...#.', '#.#..', '.#...', '.....'],
  missing: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  moved: ['..#..', '...#.', '#####', '...#.', '..#..'],
  hidden: ['.....', '#...#', '.###.', '#.#.#', '.....'],
  ship: ['..#..', '..##.', '..###', '#####', '.###.'],
  added: ['..#..', '..#..', '#####', '..#..', '..#..'],
  photo: ['.....', '.##..', '#####', '##.##', '#####'],
};
/** La cámara de cerca, en 9×9: con cuadritos de 2 px no se reconocía. */
const CAMERA = ['.........', '...###...', '#########', '###...###', '##.###.##', '##.###.##', '###...###', '#########', '.........'];

/** Números de 5×7. */
const DIGITS = [
  ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
];

/** Un cuadrito con borde oscuro y algo dibujado adentro, con sus esquinas recortadas. */
function badge(rows, { paper, ink }) {
  const w = rows[0].length + 4;
  const h = rows.length + 4;
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const edgeX = x === 0 || x === w - 1;
      const edgeY = y === 0 || y === h - 1;
      if (edgeX && edgeY) return null;
      if (edgeX || edgeY) return EDGE;
      return rows[y - 2]?.[x - 2] === '#' ? ink : paper;
    }),
  );
}

/** El dibujo de adentro con cuadritos de 2 px. */
const doubled = (rows) => rows.flatMap((row) => Array(2).fill([...row].map((c) => c + c).join('')));

const inkOn = (paper) => ({ paper, ink: EDGE });

/** La insignia de un estado: en los pines y en la leyenda. Sin revisar no lleva nada adentro. */
export function statusBadge(status, small = false) {
  const rows = SIGNS[status];
  if (!rows) return badge(small ? Array(5).fill('.....') : Array(9).fill('.........'), { paper: STATUS_RING.unchecked, ink: EDGE });
  // 13×13 px: el dibujo de 10×10 queda un pixel más arriba y a la izquierda que el centro.
  return small ? badge(rows, inkOn(STATUS_RING[status])) : badge(doubled(rows).slice(0, 9).map((r) => r.slice(0, 9)), inkOn(STATUS_RING[status]));
}

/** La marca de "con barco", también en el panel. */
export const shipBadge = (small = false) => badge(small ? SIGNS.ship : doubled(SIGNS.ship).slice(0, 9).map((r) => r.slice(0, 9)), SHIP);

/** La marca de una que agregaste, también en el panel. */
export const addedBadge = (small = false) => badge(small ? SIGNS.added : doubled(SIGNS.added).slice(0, 9).map((r) => r.slice(0, 9)), ADDED);

/** La marca de una movida, también en el panel. */
export const movedBadge = (small = false) => badge(small ? SIGNS.moved : doubled(SIGNS.moved).slice(0, 9).map((r) => r.slice(0, 9)), MOVED);

/** La marca de lo que tiene fotos: una cámara. */
export const photoBadge = (small = false) => badge(small ? SIGNS.photo : CAMERA, PHOTO);

function countBadge(count) {
  const digits = [...String(Math.min(count, 99))].map((d) => DIGITS[Number(d)]);
  return badge(DIGITS[0].map((_, y) => digits.map((d) => d[y]).join('.')), COUNT);
}

/** Pinta una cuadrícula encima de otra; lo que se sale no se dibuja. */
export function paste(out, grid, x0, y0) {
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c && out[y0 + y]?.[x0 + x] !== undefined) out[y0 + y][x0 + x] = c;
    }),
  );
}

/** Rodea lo pintado con `width` pixeles más. `paint` da el color de cada uno; null lo deja vacío. */
function grow(solid, out, width, paint) {
  let now = solid;
  for (let i = 0; i < width; i++) {
    const next = now.map((row) => [...row]);
    now.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) return;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (now[y + b]?.[x + a]) next[y][x] = true;
        if (next[y][x]) out[y][x] = paint(x, y);
      }),
    );
    now = next;
  }
  return now;
}

/**
 * @typedef {object} PinLook  Todo lo que cambia cómo se ve un pin.
 * @property {string} type
 * @property {string} [status]
 * @property {boolean} [orphan]
 * @property {boolean} [ship]
 * @property {string} [mob]       de qué monstruo es una mazmorra
 * @property {boolean} [added]    la agregaste tú
 * @property {boolean} [moved]    está en otro lugar
 * @property {boolean} [hasPhotos]
 * @property {number} [count]     cuántas hay en ese punto
 * @property {boolean} [selected]
 * @property {boolean} [far]
 * @property {import('./pick-mark.mjs').PickPart|null} [picked]  elegido en "Marcar varias"
 */

/** Dos pines con la misma llave se ven igual y comparten dibujo. */
export const lookKey = (l) => `${l.type}|${l.mob ?? ''}|${l.status}|${l.orphan ? 1 : 0}|${l.ship ? 1 : 0}|${l.added ? 1 : 0}|${l.moved ? 1 : 0}|${l.hasPhotos ? 1 : 0}|${l.count ?? 1}|${l.selected ? 1 : 0}|${l.far ? 1 : 0}|${l.picked ?? ''}`;
const grids = new LruCache(400);

/**
 * El pin completo, un pixel de pantalla por casilla y con la estructura en el centro.
 * @param {PinLook} look
 * @returns {import('./pixel-art.mjs').Grid}
 */
export function pinGrid(look) {
  const key = lookKey(look);
  let out = grids.get(key);
  if (out) return out;
  const { type, orphan, ship, mob, added, moved, hasPhotos, count = 1, selected, far = false, picked = null } = look;
  const status = STATUS_RING[look.status] ? look.status : 'unchecked';
  const side = far ? PIN_SIDE_FAR : PIN_SIDE;
  out = Array.from({ length: side }, () => Array(side).fill(null));
  const piece = pieceGrid(structureArt(type, mob), far);
  paste(out, status === 'missing' ? grayGrid(piece) : piece, Math.floor((side - piece[0].length) / 2), Math.floor((side - piece.length) / 2));

  let solid = out.map((row) => row.map(Boolean));
  // Una que ya revisaste lleva el filo más ancho.
  solid = grow(solid, out, status === 'unchecked' ? 1 : 2, () => STATUS_RING[status]);
  solid = grow(solid, out, 1, () => EDGE);
  if (selected) {
    solid = grow(solid, out, 2, () => CHOSEN);
    grow(solid, out, 1, () => EDGE);
  } else if (orphan) {
    grow(solid, out, 2, (x, y) => (((x >> 1) + (y >> 1)) % 2 ? ORPHAN : null));
  }

  if (picked) paintPickSlot(out, picked, far);
  const half = side / 2;
  if (status !== 'unchecked') {
    if (far) paste(out, statusBadge(status, true), half + 4, half - 13);
    else paste(out, statusBadge(status), half + 8, half - 21);
  }
  if (count > 1) {
    const number = countBadge(count);
    const right = half + (far ? 14 : 21);
    paste(out, number, Math.min(side, right) - number[0].length, half + (far ? 3 : 9));
  } else if (added || moved || (ship && status !== 'missing')) {
    // En la esquina cabe una: que tiene barco dice más que el lugar, que ya se ve con su línea.
    const sign = added ? addedBadge : ship && status !== 'missing' ? shipBadge : movedBadge;
    if (far) paste(out, sign(true), half + 4, half + 4);
    else paste(out, sign(), half + 8, half + 8);
  }
  if (hasPhotos) {
    if (far) paste(out, photoBadge(true), half - 13, half + 4);
    else paste(out, photoBadge(), half - 21, half + 8);
  }
  if (picked) paintPickTick(out, picked, far);
  grids.set(key, out);
  return out;
}

/**
 * Cómo se ve un punto del mapa: una estructura o varias en el mismo lugar. Con varias, el filo es el
 * de su estado si todas tienen el mismo; si no, el de sin revisar: ahí todavía hay algo que ver.
 * @param {{ item: { type: string, status: string, orphan?: boolean, ship?: boolean, mob?: string, added?: boolean, moved?: boolean, hasPhotos?: boolean }, members: { status: string, orphan?: boolean, hasPhotos?: boolean }[] }} object
 * @returns {PinLook}
 */
export function lookOf({ item, members }) {
  if (members.length < 2) return { type: item.type, status: item.status, orphan: item.orphan, ship: item.ship, mob: item.mob, added: item.added, moved: item.moved, hasPhotos: item.hasPhotos };
  return {
    type: item.type,
    status: members.every((m) => m.status === item.status) ? item.status : 'unchecked',
    orphan: members.some((m) => m.orphan),
    hasPhotos: members.some((m) => m.hasPhotos),
    count: members.length,
  };
}

/**
 * Pinta una cuadrícula con su centro en (x, y), un pixel de pantalla por casilla. Las orillas de cada
 * casilla se redondean a pixeles del dispositivo para que no se vea borroso.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./pixel-art.mjs').Grid} grid
 * @param {{ cell?: number, originX?: number, originY?: number }} [opts]  qué punto de la cuadrícula va en (x, y)
 */
export function drawGrid(ctx, grid, x, y, { cell = 1, originX = grid[0].length / 2, originY = grid.length / 2 } = {}) {
  const scale = ctx.getTransform().a || 1;
  const at = (v) => Math.round(v * cell * scale) / scale;
  ctx.save();
  ctx.translate(x - at(originX), y - at(originY));
  for (const r of gridRuns(grid)) {
    ctx.fillStyle = r.color;
    ctx.fillRect(at(r.x), at(r.y), at(r.x + r.w) - at(r.x), at(r.y + 1) - at(r.y));
  }
  ctx.restore();
}

/** Lo que ocultaste, cuando pides verlo en los filtros. */
export const HIDDEN_OPACITY = 0.55;
/** Una marca que ya no coincide con ninguna predicción. */
const ORPHAN_OPACITY = 0.85;

/** Qué tan translúcido se ve un pin. */
export const pinOpacity = (look) => (look.picked ? 1 : look.status === 'hidden' ? HIDDEN_OPACITY : look.orphan ? ORPHAN_OPACITY : 1);

/**
 * Un pin con el centro en (x, y).
 * @param {CanvasRenderingContext2D} ctx
 * @param {PinLook} look
 */
export function drawPin(ctx, x, y, look) {
  ctx.save();
  ctx.globalAlpha *= pinOpacity(look);
  drawGrid(ctx, pinGrid(look), x, y);
  ctx.restore();
}
