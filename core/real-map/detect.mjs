// ¿La superficie de un mundo sale de su semilla? Se compara una muestra de los biomas guardados con los que
// calcula el motor. Medido con mundos reales: coincide el 97 % en uno normal y el 3 % en uno hecho a mano.

import { BIOMES } from './biomes.mjs';
import { chunksAt, createChunkView } from './chunks.mjs';

/** Con menos puntos que estos no se decide. */
const MIN_POINTS = 40;
const NORMAL = 0.5;
const CUSTOM = 0.3;
/** Generaciones con las que se prueba: un mundo viejo se generó con la de entonces, no con la de ahora. */
const FIRST_VERSION = '1.14';
/** Generador «plano» en level.dat. */
const FLAT = 2;

/**
 * Biomas guardados de unos cuantos chunks repartidos por el mundo.
 * @param {ReturnType<typeof import('./leveldb.mjs').createReader>} reader
 * @param {number[]} xs     las x que hay, en orden
 * @param {{ columns?: number, perColumn?: number }} [size]
 * @returns {{ x: number, z: number, biome: string }[]}
 */
export function sampleBiomes(reader, xs, { columns = 12, perColumn = 20 } = {}) {
  const view = createChunkView();
  const out = [];
  const step = Math.max(1, xs.length / columns);
  for (let i = 0; i < xs.length; i += step) {
    let left = perColumn;
    for (const chunk of chunksAt(reader, xs[Math.floor(i)], { blocks: false })) {
      if (chunk.dim !== 'overworld' || !chunk.biomes) continue;
      view.read([], chunk.biomes);
      for (const [x, z] of [[0, 0], [2, 0], [0, 2], [2, 2]]) {
        const biome = BIOMES[view.biomes[z * 4 + x]];
        if (biome) out.push({ x: chunk.x * 16 + x * 4 + 2, z: chunk.z * 16 + z * 4 + 2, biome });
      }
      if (--left <= 0) break;
    }
  }
  return out;
}

/**
 * @param {any} engine  de engine/index.mjs
 * @param {{ seed: string|null, generator: number|null, samples: { x: number, z: number, biome: string }[] }} world
 * @returns {boolean|null}  null si no se puede saber
 */
export function looksCustom(engine, { seed, generator, samples }) {
  if (generator === FLAT) return true;
  if (seed === null || samples.length < MIN_POINTS) return null;
  const names = engine.versions.map((v) => v.name);
  const newest = names[names.length - 1];
  let best = 0;
  for (const version of names.slice(names.indexOf(FIRST_VERSION))) {
    const world = engine.world({ version, seed });
    try {
      let same = 0;
      // Los números de los biomas son los mismos en todas las versiones; los nombres no.
      for (const p of samples) if (engine.biomeName(newest, world.biomeAt(p.x, p.z, 64)) === p.biome) same++;
      best = Math.max(best, same / samples.length);
    } finally {
      world.dispose();
    }
    if (best >= NORMAL) return false;
  }
  return best < CUSTOM ? true : null;
}

