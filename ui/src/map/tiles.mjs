// Cálculos del mapa sobre el motor: cuadros de biomas, estructuras de un área,
// spawn y revisión de marcas huérfanas.
//
// Corre igual en el Web Worker (tile-worker.js) y en Node (pruebas y
// render-preview.mjs): recibe un motor ya cargado y no toca el DOM.

import { DIM, compareVersions } from '../../../engine/index.mjs';
import { baseCells, baseSpots } from './base-scan.mjs';
import { packBiomes } from './biome-cells.mjs';
import { biomeCells, biomeSpot } from './biome-scan.mjs';
import { SURFACE_Y } from './biomes.mjs';
import { buildPalette, paintIds } from './palette.mjs';
import { scanSeeds } from './seed-scan.mjs';
import { coastBorder, coastKinds, fixCoasts, innerHeights, shade } from './terrain.mjs';
import { TILE_CELLS, tileCellOrigin } from './view.mjs';

/**
 * Altura a la que el mapa lee los biomas. En la superficie, por encima de las montañas: a la altura del
 * mar, dentro de una montaña sale el bioma de la cueva, y casi la mitad de los cerezos y los prados se
 * pintaba del café de las cuevas de espeleotemas. En el Nether y en el End no cambia con la altura.
 * @param {{ dim: number }} gen
 */
export const mapY = (gen) => (gen.dim === DIM.overworld ? SURFACE_Y : 64);

/**
 * Pinta un cuadro de biomas.
 * @param {{ biomes: Function, dim: number }} gen  generador de engine.world()
 * @param {Uint8Array} palette        de buildPalette()
 * @returns {{ ids: Int32Array, pixels: Uint8ClampedArray, width: number, height: number }}
 */
export function renderBiomeTile(gen, palette, { scale, tx, tz, cells = TILE_CELLS }) {
  const o = tileCellOrigin(tx, tz);
  const ids = gen.biomes({ scale, x: o.x, z: o.z, w: cells, h: cells, y: mapY(gen) });
  return { ids, pixels: paintIds(ids, palette), width: cells, height: cells };
}

/**
 * Lo mismo con relieve (terrain.mjs): sombras y costas según la altura.
 * @param {ReturnType<typeof coastKinds>} kinds
 * @returns {ReturnType<typeof renderBiomeTile> & { heights: Int16Array|null }}  heights: la Y de cada
 *   celda, o null si aquí no hay superficie y el cuadro quedó sin relieve
 */
export function renderTerrainTile(gen, palette, kinds, { scale, tx, tz, cells = TILE_CELLS }) {
  const o = tileCellOrigin(tx, tz);
  const heights = gen.heights({ scale, x: o.x - 1, z: o.z - 1, w: cells + 2, h: cells + 2 });
  if (!heights) return { ...renderBiomeTile(gen, palette, { scale, tx, tz, cells }), heights: null };
  const inner = innerHeights(heights, cells, cells);
  const border = coastBorder(scale);
  const wide = cells + 2 * border;
  const around = gen.biomes({ scale, x: o.x - border, z: o.z - border, w: wide, h: wide, y: mapY(gen) });
  const ids = fixCoasts(around, inner, { w: cells, h: cells, scale }, kinds);
  const pixels = paintIds(ids, palette);
  shade(pixels, heights, { w: cells, h: cells, scale });
  return { ids, pixels, heights: inner, width: cells, height: cells };
}

/**
 * Biomas de un área cualquiera, en celdas. Hasta la 1.17 el motor no da la superficie a 8 bloques
 * por celda: ahí se calcula al doble de detalle y se toma una celda sí y una no.
 */
function areaBiomes(gen, { scale, x, z, w, h }) {
  try {
    return gen.biomes({ scale, x, z, w, h, y: mapY(gen) });
  } catch (err) {
    if (scale % 2) throw err;
    const fine = gen.biomes({ scale: scale / 2, x: x * 2, z: z * 2, w: w * 2, h: h * 2, y: mapY(gen) });
    const ids = new Int32Array(w * h);
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) ids[row * w + col] = fine[row * 2 * (w * 2) + col * 2];
    return ids;
  }
}

/**
 * Estructuras de varios tipos dentro de un rectángulo de bloques (bordes incluidos).
 * @param {{ ships?: boolean }} [opts]  ships: también cuáles ciudades del End tienen barco
 * @returns {Record<string, {x: number, z: number, ship?: true, mob?: 'zombie'|'skeleton'|'spider'}[]>}  mob: de qué es una mazmorra
 */
export function computeStructures(gen, types, rect, { ships = false } = {}) {
  const out = {};
  for (const type of types) out[type] = gen.structures(type, rect).map(({ x, z, mob }) => (mob ? { x, z, mob } : { x, z }));
  if (ships && out.end_city) {
    gen.structureDetails('end_city', out.end_city).forEach((d, i) => {
      if (d?.ship) out.end_city[i].ship = true;
    });
  }
  return out;
}

/** ¿El motor predice una estructura de este tipo justo en (x, z)? */
export function isPredicted(gen, type, x, z) {
  if (!Number.isInteger(x) || !Number.isInteger(z)) return false;
  return gen.structures(type, { x0: x, z0: z, x1: x, z1: z }).some((p) => p.x === x && p.z === z);
}

const DIM_IDS = { overworld: DIM.overworld, nether: DIM.nether, end: DIM.end };

/**
 * Servicio con caché de generadores. El worker le pasa cada mensaje; en Node se
 * llama directo. `world` es { seed: string, genVersion: string } y `dim` el nombre
 * ('overworld' | 'nether' | 'end').
 */
export function createMapService(engine, { maxGenerators = 6 } = {}) {
  // Un id es el mismo bioma en todas las versiones, así que una paleta sirve para todas.
  const newest = engine.versions.at(-1).name;
  const palette = buildPalette(engine.biomeColors, (id) => engine.biomeName(newest, id));
  const gens = new Map();

  function gen(world, dim) {
    const key = `${world.genVersion}|${world.seed}|${dim}`;
    let g = gens.get(key);
    if (g) {
      gens.delete(key);
      gens.set(key, g);
      return g;
    }
    const d = DIM_IDS[dim];
    if (d === undefined) throw new Error(`Dimensión desconocida: ${dim}`); // i18n: no se ve
    g = engine.world({ version: world.genVersion, seed: world.seed, dim: d });
    gens.set(key, g);
    while (gens.size > maxGenerators) {
      const [k, old] = gens.entries().next().value;
      gens.delete(k);
      old.dispose();
    }
    return g;
  }

  // "Lo más cercano": los biomas viajan por su nombre, nunca por su id (AGENTS.md, regla 3).
  const biomeIds = new Map();
  function biomeId(genVersion, name) {
    if (!biomeIds.has(genVersion)) {
      const ids = new Map();
      for (let id = 0; id < 256; id++) {
        const n = engine.biomeName(genVersion, id);
        if (n && !ids.has(n)) ids.set(n, id);
      }
      biomeIds.set(genVersion, ids);
    }
    const id = biomeIds.get(genVersion).get(name);
    if (id === undefined) throw new Error(`Bioma desconocido: ${name}`); // i18n: no se ve
    return id;
  }

  // Dónde no se puede construir ("Dónde hacer mi base"): mares y ríos, por versión.
  const waters = new Map();
  function waterOf(genVersion) {
    if (!waters.has(genVersion)) waters.set(genVersion, Uint8Array.from({ length: 256 }, (_, id) => (/ocean|river/.test(engine.biomeName(genVersion, id) ?? '') ? 1 : 0)));
    return waters.get(genVersion);
  }
  const idsOf = (genVersion, names) => new Set(names.map((name) => biomeId(genVersion, name)));

  // Las costas del relieve, por versión: los ids de los biomas dependen de ella.
  const kinds = new Map();
  function kindsOf(genVersion) {
    if (!kinds.has(genVersion)) kinds.set(genVersion, coastKinds((id) => engine.biomeName(genVersion, id)));
    return kinds.get(genVersion);
  }

  const ops = {
    info() {
      return {
        bridgeVersion: engine.bridgeVersion,
        versions: engine.versions.map((v) => v.name),
        structureTypes: engine.structureTypes.map((type) => type.name),
      };
    },
    tile({ world, dim, scale, tx, tz, terrain = false }) {
      const g = gen(world, dim);
      const { ids, pixels, width, height, heights } = terrain
        ? renderTerrainTile(g, palette, kindsOf(world.genVersion), { scale, tx, tz })
        : { ...renderBiomeTile(g, palette, { scale, tx, tz }), heights: null };
      const biomes = packBiomes(ids, (id) => engine.biomeName(world.genVersion, id));
      const transfer = [pixels.buffer, biomes.cells.buffer];
      return { result: { pixels, width, height, heights, biomes }, transfer: heights ? [...transfer, heights.buffer] : transfer };
    },
    /** Los biomas de un cuadro a otra altura, para resaltar uno de cueva. */
    biomesAt({ world, dim, scale, tx, tz, y }) {
      const o = tileCellOrigin(tx, tz);
      const ids = gen(world, dim).biomes({ scale, x: o.x, z: o.z, w: TILE_CELLS, h: TILE_CELLS, y });
      const biomes = packBiomes(ids, (id) => engine.biomeName(world.genVersion, id));
      return { result: biomes, transfer: [biomes.cells.buffer] };
    },
    /** Una imagen fija de biomas (image-areas.mjs): x0 y z0 en bloques, el tamaño en píxeles. */
    image({ world, dim, x0, z0, width, height, scale }) {
      const ids = areaBiomes(gen(world, dim), { scale, x: Math.floor(x0 / scale), z: Math.floor(z0 / scale), w: width, h: height });
      const pixels = paintIds(ids, palette);
      return { result: { pixels, width, height }, transfer: [pixels.buffer] };
    },
    structures({ world, dim, types, rect, ships }) {
      return computeStructures(gen(world, dim), types, rect, { ships });
    },
    /** Qué hay adentro de unas estructuras de un tipo (ADR 0024), en el mismo orden. */
    details({ world, dim, type, positions }) {
      return gen(world, dim).structureDetails(type, positions);
    },
    typesHere({ world, dim }) {
      return gen(world, dim).structureTypesHere();
    },
    spawn({ world }) {
      return gen(world, 'overworld').estimateSpawn();
    },
    /** Devuelve, para cada marca, si todavía coincide con una predicción. */
    checkMarks({ world, dim, marks }) {
      const g = gen(world, dim);
      const known = new Set(engine.structureTypes.map((type) => type.name));
      return marks.map((m) => known.has(m.type) && isPredicted(g, m.type, m.predX, m.predZ));
    },
    /** Celdas donde está un bioma (biome-scan.mjs), para "Lo más cercano". */
    biomeCells({ world, dim, biome, y, rect, fine, origin }) {
      const cells = biomeCells(gen(world, dim), { id: biomeId(world.genVersion, biome), y, rect, fine, origin });
      return { result: cells, transfer: [cells.buffer] };
    },
    /** El punto más cercano de un bioma ya encontrado y si el mapa lo muestra con su color. */
    biomeSpot({ world, dim, biome, y, near, origin }) {
      const g = gen(world, dim);
      const id = biomeId(world.genVersion, biome);
      const spot = biomeSpot(g, { id, y, near, origin });
      return { ...spot, onMap: g.biomeAt(spot.x, spot.z, mapY(g)) === id };
    },
    /** Una parte de la cuadrícula de "Dónde hacer mi base" (base-scan.mjs). */
    baseCells({ world, dim, rect, layers }) {
      const scan = layers.map((l) => ({ y: l.y, bit: l.bit, ids: idsOf(world.genVersion, l.biomes) }));
      const mask = baseCells(gen(world, dim), { rect, layers: scan, water: waterOf(world.genVersion), old: compareVersions(world.genVersion, '1.18') < 0 });
      return { result: mask, transfer: [mask.buffer] };
    },
    /** Los lugares, con todo lo que ya se vio. */
    baseSpots({ world, dim, wishes, ...args }) {
      const list = wishes.map((w) => (w.points ? w : { ...w, ids: idsOf(world.genVersion, w.biomes) }));
      const found = baseSpots(gen(world, dim), { ...args, wishes: list, water: waterOf(world.genVersion) });
      return { ...found, spots: found.spots.map((s) => ({ ...s, biome: engine.biomeName(world.genVersion, s.biome) })) };
    },
    /** Prueba semillas para "Buscar una semilla" (seed-scan.mjs). */
    seedScan({ genVersion, wishes, island, ...args }) {
      return scanSeeds((seed) => engine.world({ version: genVersion, seed, dim: DIM_IDS.overworld }), {
        ...args,
        wishes: wishes.map((w) => (w.kind === 'biome' ? { ...w, ids: idsOf(genVersion, w.biomes) } : w)),
        island: island && { ...island, seas: idsOf(genVersion, island.seas) },
      });
    },
    /** Color de cada bioma en el mapa: { cherry_grove: '#c98fb0', … }. */
    biomeColors({ genVersion, biomes }) {
      const hex = (v) => v.toString(16).padStart(2, '0');
      return Object.fromEntries(
        biomes.map((name) => {
          const o = biomeId(genVersion, name) * 4;
          return [name, `#${hex(palette[o])}${hex(palette[o + 1])}${hex(palette[o + 2])}`];
        }),
      );
    },
  };

  return {
    palette,
    ops,
    /**
     * Atiende un mensaje del worker.
     * @returns {{ result: any, transfer: Transferable[] }}
     */
    handle(op, args) {
      const fn = ops[op];
      if (!fn) throw new Error(`Operación desconocida: ${op}`); // i18n: no se ve
      const r = fn(args);
      if (r && typeof r === 'object' && 'transfer' in r && 'result' in r) return r;
      return { result: r, transfer: [] };
    },
    dispose() {
      for (const g of gens.values()) g.dispose();
      gens.clear();
    },
  };
}
