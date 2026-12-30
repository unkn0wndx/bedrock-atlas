// El relieve del mapa: luz y sombra según la altura del terreno, y las costas donde de verdad
// cambia el agua por tierra (ADR 0022). Funciones puras: corren en el worker y en las pruebas.
//
// Los biomas no dicen dónde hay agua: cerca de la costa, "océano" muchas veces es tierra y un
// bosque puede estar inundado. Con la altura se pinta lo que hay.

/** Por debajo de esta altura, el terreno queda bajo el agua (el nivel del mar es 63). */
export const WATER_Y = 62;

/**
 * Cuánto se exagera la pendiente en cada escala. De lejos cada celda junta muchos bloques, las
 * pendientes salen suaves y sin esto el mapa se vería plano.
 */
const EXAGGERATION = { 1: 1.4, 4: 1.4, 16: 2.2, 64: 5, 256: 12 };
/** El fondo del mar se marca menos que las montañas. */
const UNDERWATER = 0.35;
const DARKEST = 0.5;
const LIGHTEST = 1.3;

const isWaterBiome = (name) => /(^|_)(ocean|river)$/.test(name ?? '');
/** 'grove' es la arboleda nevada; el manglar y los cerezos también llevan "grove" en el nombre y no son fríos. */
const isCold = (name) => /(^|_)(frozen|snowy|ice|jagged)_|^grove$/.test(name ?? '');

/** Hasta cuántas celdas se busca de qué color pintar una costa. */
export const COAST_REACH = 6;
/** Bloque por bloque se busca igual de lejos que a escala 4, de 4 en 4: si no, las costas cambiarían al acercarse. */
const coastStep = (scale) => (scale === 1 ? 4 : 1);
/** El borde de más, en celdas, con el que se piden los biomas para fixCoasts(). */
export const coastBorder = (scale) => COAST_REACH * coastStep(scale);
/** Las celdas de alrededor, de la más cercana a la más lejana: el mismo orden siempre, para que los cuadros casen. */
const AROUND = [];
for (let z = -COAST_REACH; z <= COAST_REACH; z++) {
  for (let x = -COAST_REACH; x <= COAST_REACH; x++) if (x || z) AROUND.push({ x, z, d: x * x + z * z });
}
AROUND.sort((a, b) => a.d - b.d);

/**
 * Qué ids de bioma son agua, y con cuál se pinta una celda si no hay otro cerca de donde tomarlo.
 * @param {(id: number) => string} nameOf  nombre de un bioma por su id
 * @returns {{ water: Uint8Array, other: Uint8Array }}
 */
export function coastKinds(nameOf) {
  const names = Array.from({ length: 256 }, (_, id) => nameOf(id));
  const water = Uint8Array.from(names, (name) => (isWaterBiome(name) ? 1 : 0));
  const other = Uint8Array.from(names, (name, id) => {
    const to = names.indexOf(water[id] ? (isCold(name) ? 'snowy_beach' : 'beach') : isCold(name) ? 'frozen_river' : 'river');
    return to < 0 ? id : to;
  });
  return { water, other };
}

/**
 * Los ids con las costas corregidas: la tierra inundada toma el agua más cercana, y el océano o el
 * río en seco, la tierra más cercana.
 * @param {Int32Array} ids       de (w + 2 × borde) × (h + 2 × borde), con el borde de coastBorder()
 * @param {ArrayLike<number>} heights  de w × h
 * @param {ReturnType<typeof coastKinds>} kinds
 * @returns {Int32Array} de w × h
 */
export function fixCoasts(ids, heights, { w, h, scale }, { water, other }) {
  const border = coastBorder(scale);
  const step = coastStep(scale);
  const row = w + 2 * border;
  const near = AROUND.map((c) => (c.z * row + c.x) * step);
  const out = new Int32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const from = (j + border) * row + i + border;
      const id = ids[from];
      const wet = heights[j * w + i] < WATER_Y ? 1 : 0;
      let to = id;
      if (id >= 0 && id < 256 && water[id] !== wet) {
        const found = near.find((n) => water[ids[from + n]] === wet);
        to = found === undefined ? other[id] : ids[from + found];
      }
      out[j * w + i] = to;
    }
  }
  return out;
}

/**
 * Luz y sombra sobre los píxeles, con el sol al noroeste. Los cambia ahí mismo.
 * @param {Uint8ClampedArray} pixels  RGBA de w × h
 * @param {Float32Array} heights      de (w + 2) × (h + 2): una celda más por lado, para que los cuadros casen
 * @param {{ w: number, h: number, scale: number }} size
 */
export function shade(pixels, heights, { w, h, scale }) {
  const row = w + 2;
  const k = (EXAGGERATION[scale] ?? 1) / (2 * scale);
  const flat = Math.SQRT1_2;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const at = (j + 1) * row + i + 1;
      const force = heights[at] < WATER_Y ? k * UNDERWATER : k;
      const dx = (heights[at + 1] - heights[at - 1]) * force;
      const dz = (heights[at + row] - heights[at - row]) * force;
      // Lo que sube hacia el sureste le da la cara al sol.
      const light = (flat + (dx + dz) / 2) / Math.sqrt(1 + dx * dx + dz * dz) / flat;
      const f = Math.min(LIGHTEST, Math.max(DARKEST, light));
      const o = (j * w + i) * 4;
      pixels[o] *= f;
      pixels[o + 1] *= f;
      pixels[o + 2] *= f;
    }
  }
}

/** Las alturas de adentro, sin el borde, en bloques enteros: para decir la Y bajo el cursor. */
export function innerHeights(heights, w, h) {
  const out = new Int16Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = Math.round(heights[(j + 1) * (w + 2) + i + 1]);
  return out;
}
