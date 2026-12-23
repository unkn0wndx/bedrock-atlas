// Cálculos del mapa sobre el motor: cuadros de biomas, estructuras de un área,
// spawn y revisión de marcas huérfanas.
//
// Corre igual en el Web Worker (tile-worker.js) y en Node (pruebas y
// render-preview.mjs): recibe un motor ya cargado y no toca el DOM.

import { DIM } from '../../../engine/index.mjs';
import { biomeCells, biomeSpot } from './biome-scan.mjs';
import { buildPalette, paintIds } from './palette.mjs';
import { TILE_CELLS, tileCellOrigin } from './view.mjs';

/** Altura a la que se leen los biomas (nivel del mar, como el mapa del diseño). */
export const BIOME_Y = 64;

/**
 * Pinta un cuadro de biomas.
 * @param {{ biomes: Function }} gen  generador de engine.world()
 * @param {Uint8Array} palette        de buildPalette()
 * @returns {{ ids: Int32Array, pixels: Uint8ClampedArray, width: number, height: number }}
 */
export function renderBiomeTile(gen, palette, { scale, tx, tz, cells = TILE_CELLS }) {
  const o = tileCellOrigin(tx, tz);
  const ids = gen.biomes({ scale, x: o.x, z: o.z, w: cells, h: cells, y: BIOME_Y });
  return { ids, pixels: paintIds(ids, palette), width: cells, height: cells };
}

const villageStrongholdCache = new WeakMap();

/** Fortalezas que Bedrock pone junto a aldeas (se calculan una vez por generador). */
function villageStrongholds(gen) {
  let list = villageStrongholdCache.get(gen);
  if (!list) {
    list = gen.dim === DIM.overworld ? gen.villageStrongholds().map(({ x, z }) => ({ x, z })) : [];
    villageStrongholdCache.set(gen, list);
  }
  return list;
}

/**
 * Estructuras de varios tipos dentro de un rectángulo de bloques (bordes incluidos).
 * @returns {Record<string, {x: number, z: number}[]>}
 */
export function computeStructures(gen, types, rect) {
  const out = {};
  for (const type of types) {
    const list = gen.structures(type, rect).map(({ x, z }) => ({ x, z }));
    if (type === 'stronghold') {
      const seen = new Set(list.map((p) => `${p.x},${p.z}`));
      for (const p of villageStrongholds(gen)) {
        if (p.x < rect.x0 || p.x > rect.x1 || p.z < rect.z0 || p.z > rect.z1 || seen.has(`${p.x},${p.z}`)) continue;
        list.push(p);
      }
    }
    out[type] = list;
  }
  return out;
}

/** ¿El motor predice una estructura de este tipo justo en (x, z)? */
export function isPredicted(gen, type, x, z) {
  if (!Number.isInteger(x) || !Number.isInteger(z)) return false;
  const hit = gen.structures(type, { x0: x, z0: z, x1: x, z1: z }).some((p) => p.x === x && p.z === z);
  if (hit) return true;
  return type === 'stronghold' && villageStrongholds(gen).some((p) => p.x === x && p.z === z);
}

const DIM_IDS = { overworld: DIM.overworld, nether: DIM.nether, end: DIM.end };

/**
 * Servicio con caché de generadores. El worker le pasa cada mensaje; en Node se
 * llama directo. `world` es { seed: string, genVersion: string } y `dim` el nombre
 * ('overworld' | 'nether' | 'end').
 */
export function createMapService(engine, { maxGenerators = 6 } = {}) {
  const palette = buildPalette(engine.biomeColors);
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
    if (d === undefined) throw new Error(`Dimensión desconocida: ${dim}`);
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
    if (id === undefined) throw new Error(`Bioma desconocido: ${name}`);
    return id;
  }

  const ops = {
    info() {
      return {
        bridgeVersion: engine.bridgeVersion,
        versions: engine.versions.map((v) => v.name),
        structureTypes: engine.structureTypes.map((t) => t.name),
      };
    },
    tile({ world, dim, scale, tx, tz }) {
      const { pixels, width, height } = renderBiomeTile(gen(world, dim), palette, { scale, tx, tz });
      return { result: { pixels, width, height }, transfer: [pixels.buffer] };
    },
    structures({ world, dim, types, rect }) {
      return computeStructures(gen(world, dim), types, rect);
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
      const known = new Set(engine.structureTypes.map((t) => t.name));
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
      return { ...spot, onMap: g.biomeAt(spot.x, spot.z, BIOME_Y) === id };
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
      if (!fn) throw new Error(`Operación desconocida: ${op}`);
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
