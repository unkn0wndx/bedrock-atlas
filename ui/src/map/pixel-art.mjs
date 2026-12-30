// De un dibujo en letras a pixeles y a imagen. Sin DOM ni React (pixel-art.test.mjs): lo usan los
// íconos de toda la app (PixelImage.jsx), los pines del mapa (pin-sprites.mjs) y la foto.
//
// Un dibujo puede venir en dos formas:
// - Un `Art`, de art(): sus filas de letras con sus propios colores.
// - Solo las filas: 16 de 16 letras de PALETTE (pixel-icons.mjs). Son la mayoría de los objetos de
//   las guías. Al dibujarlas, el contorno negro se tiñe del color de junto y cada pixel varía un
//   poco de tono, para que no se vean planas.

/**
 * @typedef {object} Art
 * @property {string[]} rows    una letra por pixel; el punto es transparente
 * @property {Record<string, string>} colors  letra → "#RRGGBB"
 * @property {number} cell      pixeles de pantalla que mide cada cuadrito en su tamaño normal
 *
 * @typedef {(string|null)[][]} Grid  filas de colores "#RRGGBB"; null es transparente
 */

/** Las letras de un dibujo cuyos colores vienen en una sola lista, en orden. */
export const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * @param {string|Record<string, string>} colors  "C08C72 B48167…" (a, b, c… en orden) o por letra
 * @param {string[]} rows
 * @param {number} [cell]  2 en los de 16×16 (miden 32); 3 en las caras de 8×11 o 12×9; 1 si ya
 *   viene en pixeles de pantalla
 * @returns {Art}
 */
export function art(colors, rows, cell = 2) {
  const byLetter = typeof colors === 'string' ? Object.fromEntries(colors.split(' ').map((c, i) => [LETTERS[i], `#${c}`])) : colors;
  return Object.freeze({ rows, colors: byLetter, cell });
}

/**
 * Un dibujo encima de otro del mismo tamaño: las vetas de un mineral sobre su roca. Donde `rows` lleva
 * un punto se ve el de abajo. Sus letras no se repiten: van en mayúsculas si las de abajo no lo son.
 */
export const over = (base, colors, rows) => art({ ...base.colors, ...colors }, rows.map((row, y) => [...row].map((c, x) => (c === '.' ? base.rows[y][x] : c)).join('')), base.cell);

/** El mismo dibujo con algunos colores cambiados. */
export const tinted = (base, colors) => art({ ...base.colors, ...colors }, base.rows, base.cell);

/** Una cuadrícula ya hecha como dibujo suelto. Hasta 62 colores (LETTERS). */
export function artOf(grid, cell) {
  const colors = [...new Set(grid.flat().filter(Boolean))];
  const letter = new Map(colors.map((c, i) => [c, LETTERS[i]]));
  return art(Object.fromEntries(colors.map((c) => [letter.get(c), c])), grid.map((row) => row.map((c) => letter.get(c) ?? '.').join('')), cell);
}

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const toHex = (channels) => `#${channels.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const luma = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;

/** El color más claro (más de 1) o más oscuro (menos de 1). */
export const shadeHex = (hex, amount) => toHex(rgb(hex).map((v) => v * amount));

/** Números al azar que salen iguales cada vez que se dibuja. */
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let v = a;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(rows) {
  let h = 0x811c9dc5;
  for (const row of rows) for (let i = 0; i < row.length; i++) h = Math.imul(h ^ row.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** La letra del contorno en PALETTE. */
const OUTLINE = 'k';
/** Cuánto cambia el tono entre un pixel y otro, y cuánto se apagan los colores. */
const GRAIN = 0.1;
const FADE = 0.1;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** El contorno de afuera, con el color de lo que rodea pero oscuro. */
function outlineColor(rows, palette, x, y) {
  const at = (i, j) => rows[j]?.[i] ?? '.';
  if (!SIDES.some(([i, j]) => at(x + i, y + j) === '.')) return palette[OUTLINE];
  const near = AROUND.map(([i, j]) => at(x + i, y + j)).filter((c) => c !== '.' && c !== OUTLINE);
  if (!near.length) return palette[OUTLINE];
  const mean = [0, 1, 2].map((k) => near.reduce((sum, c) => sum + rgb(palette[c])[k], 0) / near.length);
  const dark = Math.min(0.36, 44 / Math.max(1, luma(mean)));
  return toHex(mean.map((v) => v * dark + 6));
}

/** Filas con las letras de una paleta común → colores, con su contorno teñido y su grano. */
function paletteGrid(rows, palette) {
  const random = randomFrom(seedOf(rows));
  return rows.map((row, y) =>
    [...row].map((c, x) => {
      if (c === '.') return null;
      const color = rgb(c === OUTLINE ? outlineColor(rows, palette, x, y) : palette[c]);
      const gray = luma(color);
      const tone = 1 + (random() - 0.5) * GRAIN;
      return toHex(color.map((v) => (v * (1 - FADE) + gray * FADE) * tone));
    }),
  );
}

const grids = new WeakMap();

/**
 * Los colores de un dibujo, un cuadrito por casilla.
 * @param {Art|string[]} drawing
 * @param {Record<string, string>} palette  los colores de las letras si solo vienen las filas
 * @returns {Grid}
 */
export function gridOf(drawing, palette) {
  let grid = grids.get(drawing);
  if (!grid) {
    grid = Array.isArray(drawing) ? paletteGrid(drawing, palette) : drawing.rows.map((row) => [...row].map((c) => (c === '.' ? null : drawing.colors[c])));
    grids.set(drawing, grid);
  }
  return grid;
}

/** Cada cuadrito, `n` veces más grande. */
export function scaleGrid(grid, n) {
  if (n === 1) return grid;
  return grid.flatMap((row) => {
    const wide = row.flatMap((c) => Array(n).fill(c));
    return Array.from({ length: n }, () => wide);
  });
}

/** La mitad de ancho y de alto: de cada 2×2 queda el color promedio, si la mayoría está pintada. */
export function halfGrid(grid) {
  const out = [];
  for (let y = 0; y + 1 < grid.length; y += 2) {
    const row = [];
    for (let x = 0; x + 1 < grid[y].length; x += 2) {
      const cells = [grid[y][x], grid[y][x + 1], grid[y + 1][x], grid[y + 1][x + 1]].filter(Boolean);
      row.push(cells.length < 2 ? null : toHex([0, 1, 2].map((k) => cells.reduce((sum, c) => sum + rgb(c)[k], 0) / cells.length)));
    }
    out.push(row);
  }
  return out;
}

/**
 * Un dibujo en pixeles de pantalla, a su tamaño normal o, con `small`, a la mitad (las caras, a dos
 * tercios: sus cuadritos de 3 px pasan a 2).
 * @param {Art} drawing
 * @param {boolean} [small]
 * @returns {Grid}
 */
export function pieceGrid(drawing, small = false) {
  const grid = gridOf(drawing);
  if (!small) return scaleGrid(grid, drawing.cell);
  if (drawing.cell === 1) return halfGrid(grid);
  return scaleGrid(grid, drawing.cell === 3 ? 2 : drawing.cell / 2);
}

/** En gris y más apagado: lo que no existe. */
export function grayGrid(grid) {
  return grid.map((row) =>
    row.map((c) => {
      if (!c) return null;
      const v = luma(rgb(c)) * 0.75 + 20;
      return toHex([v, v, v]);
    }),
  );
}

/**
 * Corridas horizontales de casillas del mismo color, para pintarlas en un lienzo.
 * @param {Grid} grid
 * @returns {{ x: number, y: number, w: number, color: string }[]}
 */
export function gridRuns(grid) {
  const runs = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const color = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === color) w++;
      if (color) runs.push({ x, y, w, color });
      x += w;
    }
  });
  return runs;
}

// --- Imagen PNG ---------------------------------------------------------------------------
// Un <img> por ícono en vez de un SVG con un trazo por color: con grano, un dibujo tiene decenas de
// colores y una guía, cientos de dibujos. Se escribe aquí y no con un <canvas> porque algunos
// navegadores alteran a propósito lo que se lee de él.

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (const v of bytes) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function chunk(name, data) {
  const body = [...name].map((c) => c.charCodeAt(0)).concat(data);
  return [...u32(data.length), ...body, ...u32(crc32(body))];
}

/** zlib sin comprimir: son unos cientos de bytes. */
function stored(raw) {
  const out = [0x78, 0x01];
  for (let i = 0; i < raw.length; i += 65535) {
    const part = raw.slice(i, i + 65535);
    const last = i + 65535 >= raw.length ? 1 : 0;
    out.push(last, part.length & 255, part.length >> 8, ~part.length & 255, (~part.length >> 8) & 255);
    for (const b of part) out.push(b);
  }
  return [...out, ...u32(adler32(raw))];
}

/**
 * La imagen PNG de una cuadrícula, un pixel por casilla y con paleta (hasta 255 colores).
 * @param {Grid} grid
 * @returns {Uint8Array}
 */
export function pngBytes(grid) {
  const index = new Map();
  const raw = [];
  for (const row of grid) {
    raw.push(0);
    for (const c of row) {
      if (c && !index.has(c)) index.set(c, index.size + 1);
      raw.push(c ? index.get(c) : 0);
    }
  }
  if (index.size > 255) throw new Error(`Un dibujo tiene ${index.size} colores; caben 255`); // i18n: no se ve
  const palette = [0, 0, 0, ...[...index.keys()].flatMap(rgb)];
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [...u32(grid[0].length), ...u32(grid.length), 8, 3, 0, 0, 0]),
    ...chunk('PLTE', palette),
    ...chunk('tRNS', [0]),
    ...chunk('IDAT', stored(raw)),
    ...chunk('IEND', []),
  ]);
}

const urls = new WeakMap();

/** La misma imagen como dirección `data:` para un <img>; se guarda para la siguiente vez. */
export function gridUrl(grid) {
  let url = urls.get(grid);
  if (!url) {
    let text = '';
    for (const b of pngBytes(grid)) text += String.fromCharCode(b);
    url = `data:image/png;base64,${btoa(text)}`;
    urls.set(grid, url);
  }
  return url;
}
