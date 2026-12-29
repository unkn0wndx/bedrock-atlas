// Matemática de la vista del mapa: mundo ↔ pantalla, área visible, escala y cuadros.
// Funciones puras, sin DOM ni React, para poder probarlas con node:test.
//
// Convenciones:
// - Una vista es { cx, cz, bpp, width, height }: el bloque que queda en el centro,
//   los bloques por píxel de CSS (bpp) y el tamaño del lienzo en píxeles de CSS.
// - En pantalla, +x va a la derecha y +z hacia abajo (igual que el mapa del juego).
// - Un cuadro (tile) tiene TILE_CELLS × TILE_CELLS celdas del motor a una escala
//   (1, 4, 16, 64 o 256 bloques por celda). El cuadro (tx, tz) a escala s cubre las
//   celdas [tx·T, (tx+1)·T) en unidades de esa escala, o sea los bloques
//   [tx·T·s, (tx+1)·T·s). La celda i cubre los bloques [i·s, (i+1)·s).

import { PointGrid } from './point-grid.mjs';

export const TILE_CELLS = 128;
/** Escalas que acepta el motor (bloques por celda). */
export const SCALES = Object.freeze([1, 4, 16, 64, 256]);
/** Acercamiento máximo: 1 bloque = 16 píxeles. */
export const MIN_BPP = 1 / 16;
/** Alejamiento máximo: 1 píxel = 128 bloques. */
export const MAX_BPP = 128;
/** Tamaño mínimo de una celda en pantalla. Menos que esto gasta cálculo sin verse mejor. */
export const MIN_CELL_PX = 1.2;
/** Lado de los cuadros con los que se piden las estructuras, en bloques (de cerca: ver structureTileSize). */
export const STRUCTURE_TILE = 2048;

/**
 * @typedef {{ cx: number, cz: number, bpp: number, width: number, height: number }} View
 * @typedef {{ x0: number, z0: number, x1: number, z1: number }} Rect
 */

export function clampBpp(bpp) {
  if (!Number.isFinite(bpp)) return 1;
  return Math.min(MAX_BPP, Math.max(MIN_BPP, bpp));
}

/** Bloque (x, z) → píxel de CSS dentro del lienzo. */
export function worldToScreen(view, x, z) {
  return {
    sx: (x - view.cx) / view.bpp + view.width / 2,
    sy: (z - view.cz) / view.bpp + view.height / 2,
  };
}

/** Píxel de CSS → posición en bloques (con decimales). */
export function screenToWorld(view, sx, sy) {
  return {
    x: view.cx + (sx - view.width / 2) * view.bpp,
    z: view.cz + (sy - view.height / 2) * view.bpp,
  };
}

/** Bloque entero bajo un píxel (lo que se muestra como "X · Z"). */
export function blockAt(view, sx, sy) {
  const p = screenToWorld(view, sx, sy);
  return { x: Math.floor(p.x), z: Math.floor(p.z) };
}

/** Área visible en bloques, con un margen opcional en píxeles. x1/z1 son exclusivos. */
export function visibleRect(view, marginPx = 0) {
  const hw = (view.width / 2 + marginPx) * view.bpp;
  const hh = (view.height / 2 + marginPx) * view.bpp;
  return { x0: view.cx - hw, z0: view.cz - hh, x1: view.cx + hw, z1: view.cz + hh };
}

export function inRect(rect, x, z) {
  return x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1;
}

/**
 * El centro de lo que sí se ve si algo tapa la parte de abajo (el panel del teléfono).
 * @param {View} view
 * @param {number} [covered]  parte del alto que está tapada, de 0 a 1
 * @returns {{ cx: number, cz: number, sx: number, sy: number }}  en bloques y en pixeles
 */
export function visibleCenter(view, covered = 0) {
  const sx = view.width / 2;
  const sy = (view.height * (1 - covered)) / 2;
  return { cx: view.cx, cz: view.cz - ((view.height * covered) / 2) * view.bpp, sx, sy };
}

/** Desplaza la vista lo que se arrastró el puntero (dx, dy en píxeles). */
export function panBy(view, dx, dy) {
  return { ...view, cx: view.cx - dx * view.bpp, cz: view.cz - dy * view.bpp };
}

/**
 * Acerca (factor > 1) o aleja (factor < 1) dejando fijo el bloque que está bajo (sx, sy).
 * Sin punto, usa el centro del lienzo.
 */
export function zoomAt(view, factor, sx = view.width / 2, sy = view.height / 2) {
  const bpp = clampBpp(view.bpp / factor);
  if (bpp === view.bpp) return view;
  const p = screenToWorld(view, sx, sy);
  return {
    ...view,
    bpp,
    cx: p.x - (sx - view.width / 2) * bpp,
    cz: p.z - (sy - view.height / 2) * bpp,
  };
}

/** Centra la vista en un bloque. Usa el centro del bloque para que el pin quede justo al medio. */
export function centerOn(view, x, z, bpp = view.bpp) {
  return { ...view, cx: x + 0.5, cz: z + 0.5, bpp: clampBpp(bpp) };
}

/**
 * Centro y acercamiento para que se vean todos los bloques, con `padding` pixeles de margen.
 * `coverBottom` son los pixeles de abajo que tapa algo (el panel del teléfono): los bloques
 * quedan centrados en lo que sí se ve. El acercamiento va en potencias de 2, como los botones
 * de más y menos, entre `minBpp` y `maxBpp`.
 * @param {{x: number, z: number}[]} points
 * @param {number} width
 * @param {number} height
 * @returns {{ cx: number, cz: number, bpp: number }|null}  null sin puntos
 */
export function viewToFit(points, width, height, { padding = 72, coverBottom = 0, minBpp = 0.5, maxBpp = MAX_BPP } = {}) {
  if (!points.length) return null;
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  // Cada bloque ocupa de x a x + 1.
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs) + 1;
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs) + 1;
  const w = Math.max(1, width - 2 * padding);
  const h = Math.max(1, height - coverBottom - 2 * padding);
  const raw = Math.max((x1 - x0) / w, (z1 - z0) / h);
  const bpp = clampBpp(Math.min(maxBpp, Math.max(minBpp, 2 ** Math.ceil(Math.log2(raw)))));
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 + (coverBottom / 2) * bpp, bpp };
}

/**
 * Escala del motor para un nivel de acercamiento: la más fina cuya celda mida
 * al menos MIN_CELL_PX en pantalla. El lienzo la estira sin suavizar.
 */
export function pickScale(bpp, minCellPx = MIN_CELL_PX) {
  for (const s of SCALES) if (s / bpp >= minCellPx) return s;
  return SCALES[SCALES.length - 1];
}

/** Bloques que cubre un cuadro de lado a una escala. */
export function tileSpan(scale) {
  return TILE_CELLS * scale;
}

/** Bloques del cuadro (x1/z1 exclusivos). */
export function tileRect(scale, tx, tz) {
  const span = tileSpan(scale);
  return { x0: tx * span, z0: tz * span, x1: (tx + 1) * span, z1: (tz + 1) * span };
}

/** Esquina noroeste del cuadro en unidades de su escala: lo que recibe engine.biomes(). */
export function tileCellOrigin(tx, tz) {
  return { x: tx * TILE_CELLS, z: tz * TILE_CELLS };
}

/** Cuadros que tocan un área, del centro hacia afuera (así se pintan primero los del medio). */
export function tilesForRect(rect, scale) {
  const span = tileSpan(scale);
  const tx0 = Math.floor(rect.x0 / span);
  const tz0 = Math.floor(rect.z0 / span);
  const tx1 = Math.ceil(rect.x1 / span) - 1;
  const tz1 = Math.ceil(rect.z1 / span) - 1;
  const mx = (rect.x0 + rect.x1) / 2 / span - 0.5;
  const mz = (rect.z0 + rect.z1) / 2 / span - 0.5;
  const out = [];
  for (let tz = tz0; tz <= tz1; tz++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      out.push({ tx, tz, d: Math.hypot(tx - mx, tz - mz) });
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out;
}

/** Llave de un cuadro de biomas en la caché. worldKey ya incluye seed y generación. */
export function tileKey(worldKey, dim, scale, tx, tz) {
  return `${worldKey}|${dim}|${scale}|${tx}|${tz}`;
}

/**
 * Un área de bloques en píxeles del dispositivo, redondeada por borde para que
 * cuadros vecinos compartan el mismo borde y no queden rayas entre ellos.
 */
export function rectOnScreen(view, rect, dpr = 1) {
  const a = worldToScreen(view, rect.x0, rect.z0);
  const b = worldToScreen(view, rect.x1, rect.z1);
  const x = Math.round(a.sx * dpr);
  const y = Math.round(a.sy * dpr);
  return { x, y, w: Math.round(b.sx * dpr) - x, h: Math.round(b.sy * dpr) - y };
}

/** Lo mismo, para un cuadro. */
export const tileScreenRect = (view, scale, tx, tz, dpr = 1) => rectOnScreen(view, tileRect(scale, tx, tz), dpr);

/**
 * Más cuadros de estructuras que esto en pantalla y no se piden. Una pantalla 4K completa ocupa
 * hasta 198 a 8, 32 y 128 bloques por pixel, justo antes de que los cuadros sean más grandes.
 */
export const MAX_STRUCTURE_TILES = 200;

/** Lado de los cuadros de los tipos lentos (isSlowType): cada uno tarda alrededor de 0.1 s en la PC. */
export const SLOW_TILE = 128;
/** Solo se piden de muy cerca: una pantalla 4K completa ocupa unos 660. */
export const MAX_SLOW_TILES = 1200;

/** Lado de los cuadros según el acercamiento: de lejos, más grandes, para no pedir miles. */
export function structureTileSize(bpp) {
  if (bpp <= 8) return STRUCTURE_TILE;
  return bpp <= 32 ? STRUCTURE_TILE * 4 : STRUCTURE_TILE * 16;
}

/**
 * Cuadros de estructuras que tocan un área. Cada uno es un rectángulo de bloques
 * con bordes incluidos (así lo pide engine.structures) y sin solaparse con el vecino.
 */
export function structureTilesForRect(rect, size = STRUCTURE_TILE) {
  const sx0 = Math.floor(rect.x0 / size);
  const sz0 = Math.floor(rect.z0 / size);
  const sx1 = Math.ceil(rect.x1 / size) - 1;
  const sz1 = Math.ceil(rect.z1 / size) - 1;
  const out = [];
  for (let sz = sz0; sz <= sz1; sz++) {
    for (let sx = sx0; sx <= sx1; sx++) {
      out.push({ sx, sz, x0: sx * size, z0: sz * size, x1: sx * size + size - 1, z1: sz * size + size - 1 });
    }
  }
  return out;
}

/**
 * Barra de escala con un largo "redondo" (1, 2 o 5 × 10ⁿ bloques) que no pase de maxPx.
 * @returns {{ blocks: number, px: number }}
 */
export function niceScaleBar(bpp, maxPx = 110) {
  const maxBlocks = maxPx * bpp;
  let best = 1;
  for (let p = 1; p <= 1e7; p *= 10) {
    for (const m of [1, 2, 5]) {
      if (m * p <= maxBlocks) best = m * p;
    }
  }
  return { blocks: best, px: best / bpp };
}

/** Distancia redondeada entre dos puntos en bloques. */
export function distance(ax, az, bx, bz) {
  return Math.round(Math.hypot(ax - bx, az - bz));
}

/**
 * Separa los pines que caen casi en el mismo lugar de la pantalla (por ejemplo, una fortaleza
 * debajo de una aldea) para que se vean todos. Los acomoda en fila, centrados en el punto.
 * @param {{x: number, y: number}[]} points posiciones en pixeles, en el orden en que se dibujan
 * @returns {number[]} cuánto mover cada punto en x (pixeles); 0 si no choca con nadie
 */
export function spreadOverlaps(points, minPx = 16, stepPx = 30) {
  const dx = points.map(() => 0);
  /** @type {{x: number, y: number, members: number[], n: number}[]} */
  const groups = [];
  const grid = new PointGrid(minPx);
  points.forEach((p, i) => {
    // Si choca con varios grupos, entra al primero que se formó.
    let g = null;
    grid.near(p.x, p.y, (c) => {
      if (Math.abs(c.x - p.x) < minPx && Math.abs(c.y - p.y) < minPx && (!g || c.n < g.n)) g = c;
    });
    if (g) {
      g.members.push(i);
      return;
    }
    const c = { x: p.x, y: p.y, members: [i], n: groups.length };
    groups.push(c);
    grid.add(p.x, p.y, c);
  });
  for (const g of groups) {
    const n = g.members.length;
    if (n < 2) continue;
    g.members.forEach((i, k) => {
      dx[i] = g.x - points[i].x + (k - (n - 1) / 2) * stepPx;
    });
  }
  return dx;
}
