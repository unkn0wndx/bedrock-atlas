// API de JavaScript del motor. La app, los tests y cualquier otra plataforma
// (escritorio, web, teléfono) usan solo este archivo, nunca dist/ directo.
//
// Seeds: siempre BigInt o string (son de 64 bits; un Number pierde precisión).

import { compareVersions, normalizeGameVersion } from '../core/worlds/game-version.mjs';
import createEngineModule from './dist/cubiomes.mjs';

export { compareVersions };

export const DIM = Object.freeze({ overworld: 0, nether: -1, end: 1 });

/**
 * De una lista de versiones del motor (de la más vieja a la más nueva), la que le toca a una
 * versión del juego: la más nueva que no la pase. "1.26.60" y "26.60" son la misma.
 * Las "Beta 1.x" de Java que también conoce el motor no cuentan: ningún mundo de Bedrock las usa.
 * @param {string[]} names
 * @param {string} gameVersion
 * @returns {string|null}  null si no hay versiones
 */
export function newestVersionFor(names, gameVersion) {
  const numbered = names.filter((name) => /^\d/.test(name));
  const game = normalizeGameVersion(gameVersion);
  let best = numbered[0] ?? null;
  for (const name of numbered) {
    if (compareVersions(name, game) <= 0) best = name;
  }
  return best;
}

/**
 * Convierte cualquier seed (número, texto numérico o BigInt) a BigInt de 64 bits con signo.
 * Una seed de texto ("mi mundo") se convierte antes con seedFromInput() de core/worlds/seed.mjs.
 */
export function toSeed(value) {
  if (typeof value === 'bigint') return BigInt.asIntN(64, value);
  const s = String(value).trim();
  if (/^-?\d+$/.test(s)) return BigInt.asIntN(64, BigInt(s));
  throw new Error(`Seed no numérica: "${s}". Si es una seed de texto, conviértela antes con seedFromInput() (core/worlds/seed.mjs).`);
}

/** Compila el motor sin arrancarlo. Sirve para compilarlo una vez y repartirlo entre varios Workers. */
export async function compileEngine() {
  const response = await fetch(new URL('./dist/cubiomes.wasm', import.meta.url));
  if (!response.ok) throw new Error(`cubiomes.wasm: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
}

/** @param {WebAssembly.Module} [compiled]  de compileEngine(); sin él, el motor carga su propio archivo */
export async function loadEngine(compiled) {
  const M = await createEngineModule(compiled && { instantiateWasm: (imports, done) => done(new WebAssembly.Instance(compiled, imports)) });
  return new BedrockEngine(M);
}

class BedrockEngine {
  constructor(M) {
    this.M = M;
    this.bridgeVersion = M._eng_bridge_version();

    // Versiones de generación que conoce el motor, de la más vieja a la más nueva.
    this.versions = [];
    for (let mc = 0; mc <= M._eng_newest_mc(); mc++) {
      const name = M.UTF8ToString(M._eng_mc2str(mc));
      if (name && name !== '?') this.versions.push({ id: mc, name });
    }

    // Tipos de estructura (el id es el enum del motor; NO guardes ids en la base
    // de datos, guarda el nombre, porque el enum puede cambiar al actualizar).
    this.structureTypes = [];
    for (let i = 0; i < M._eng_feature_num(); i++) {
      const name = M.UTF8ToString(M._eng_struct2str(i));
      if (name) this.structureTypes.push({ id: i, name });
    }

    const rgb = M.HEAPU8.slice(M._eng_biome_colors(), M._eng_biome_colors() + 768);
    this.biomeColors = rgb;
  }

  /** Versión del motor para una versión del juego: la más nueva que no la pase. */
  versionForGame(gameVersion) {
    return this.versionByName(newestVersionFor(this.versions.map((v) => v.name), gameVersion));
  }

  versionByName(name) {
    const v = this.versions.find((x) => x.name === name);
    if (!v) throw new Error(`El motor no conoce la versión "${name}"`);
    return v;
  }

  structureId(name) {
    const t = this.structureTypes.find((x) => x.name === name);
    return t ? t.id : -1;
  }

  biomeName(versionName, id) {
    const mc = this.versionByName(versionName).id;
    return this.M.UTF8ToString(this.M._eng_biome2str(mc, id));
  }

  /**
   * Generador para un mundo y una dimensión.
   * @param {{version: string, seed: bigint|string|number, dim?: number}} opts
   *   version: nombre de versión del motor (p. ej. "1.21.60"), ver versionForGame().
   */
  world({ version, seed, dim = DIM.overworld }) {
    return new WorldGen(this, this.versionByName(version), toSeed(seed), dim);
  }
}

/**
 * Cuánto pesa cada una de las 4 alturas vecinas para un bloque, según su lugar entre dos muestras.
 * Es una curva de Catmull-Rom: pasa por las alturas del motor y no deja escalones cada 4 bloques.
 */
const BLOCK_WEIGHTS = [0.125, 0.375, 0.625, 0.875].map((t) => [
  (-t + 2 * t * t - t * t * t) / 2,
  (2 - 5 * t * t + 3 * t * t * t) / 2,
  (t + 4 * t * t - 3 * t * t * t) / 2,
  (t * t * t - t * t) / 2,
]);

/** Las alturas bloque por bloque. Cada muestra del motor está en el centro de su celda de 4. */
function blockHeights(gen, { x, z, w, h }) {
  const before = (b) => Math.floor((b - 2) / 4); // la muestra anterior al centro del bloque
  const x0 = before(x) - 1;
  const z0 = before(z) - 1;
  const cw = before(x + w - 1) + 3 - x0;
  const ch = before(z + h - 1) + 3 - z0;
  const cells = gen.heights({ scale: 4, x: x0, z: z0, w: cw, h: ch });
  const rows = new Float64Array(w * ch); // ya por bloque a lo ancho, todavía por celda a lo alto
  for (let i = 0; i < w; i++) {
    const cell = before(x + i);
    const k = BLOCK_WEIGHTS[x + i - 2 - cell * 4];
    for (let j = 0; j < ch; j++) {
      const at = j * cw + cell - 1 - x0;
      rows[j * w + i] = k[0] * cells[at] + k[1] * cells[at + 1] + k[2] * cells[at + 2] + k[3] * cells[at + 3];
    }
  }
  const out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const cell = before(z + j);
    const k = BLOCK_WEIGHTS[z + j - 2 - cell * 4];
    for (let i = 0; i < w; i++) {
      const at = (cell - 1 - z0) * w + i;
      out[j * w + i] = k[0] * rows[at] + k[1] * rows[at + w] + k[2] * rows[at + 2 * w] + k[3] * rows[at + 3 * w];
    }
  }
  return out;
}

/** Tipos de bastión, por el número que da el motor. */
const BASTION_KINDS = ['housing', 'hoglin_stable', 'treasure', 'bridge'];

/** Monstruos de las mazmorras, por el número que da el motor. */
const DUNGEON_MOBS = /** @type {const} */ (['zombie', 'skeleton', 'spider']);

/** Cómo se lee lo que escribe eng_structure_details para cada tipo (ver bridge.c). */
const DETAIL_READERS = {
  end_city: (d) => ({ ship: d.at(1) ? { x: d.at(2), z: d.at(3) } : null }),
  village: (d) => ({
    zombie: d.at(1) === 1,
    buildings: d.at(2),
    weaponsmiths: d.list(3, ['x', 'z', 'chest']).map((h) => ({ ...h, chest: h.chest === 1 })),
    armorers: d.list(3 + d.listSize(3), ['x', 'z']),
    toolsmiths: d.list(3 + d.listSize(3) + d.listSize(2), ['x', 'z']),
  }),
  igloo: (d) => ({ basement: d.at(1) === 1 }),
  stronghold: (d) => ({ eyes: d.at(1) < 0 ? null : d.at(1) }),
  fortress: (d) => ({
    blazeSpawners: d.list(1, ['x', 'y', 'z']),
    wartRooms: d.list(1 + d.listSize(3), ['x', 'z']),
  }),
  bastion_remnant: (d) => ({ kind: BASTION_KINDS[d.at(1)] }),
};

class WorldGen {
  constructor(engine, version, seed, dim) {
    this.engine = engine;
    this.version = version;
    this.seed = seed;
    this.dim = dim;
    const M = engine.M;
    this.ptr = M._eng_create(version.id);
    if (!this.ptr) throw new Error('No se pudo crear el generador');
    M._eng_apply_seed(this.ptr, dim, BigInt.asUintN(64, seed));
  }

  dispose() {
    if (this.ptr) this.engine.M._eng_destroy(this.ptr);
    this.ptr = 0;
  }

  /** Biomas de un área: Int32Array de w*h, fila por fila (z luego x). */
  biomes({ scale = 4, x, z, w, h, y = 64 }) {
    const M = this.engine.M;
    const yy = scale === 1 ? y : Math.floor(y / 4);
    const buf = M._malloc(4 * w * h);
    try {
      const err = M._eng_gen_biomes(this.ptr, buf, scale, x, z, w, h, yy);
      if (err) throw new Error(`genBiomes falló (${err})`);
      return M.HEAP32.slice(buf >> 2, (buf >> 2) + w * h);
    } finally {
      M._free(buf);
    }
  }

  /**
   * Altura aproximada del terreno en un área: Float32Array de w*h, fila por fila, con las mismas
   * celdas que biomes() en esa escala. Es la altura base del juego: no cuenta cuevas ni picos, y
   * cerca del nivel del mar (63) puede errar unos bloques. El motor la da cada 4 bloques: a escala
   * 1, la de cada bloque sale de las de alrededor.
   * @returns {Float32Array|null} null fuera del Overworld.
   */
  heights({ scale = 4, x, z, w, h }) {
    if (this.dim !== DIM.overworld) return null;
    if (scale === 1) return blockHeights(this, { x, z, w, h });
    const M = this.engine.M;
    const buf = M._malloc(4 * w * h);
    try {
      const err = M._eng_heights(this.ptr, buf, scale, x, z, w, h);
      if (err) throw new Error(`No se pudo calcular la altura a escala ${scale} (${err})`);
      return M.HEAPF32.slice(buf >> 2, (buf >> 2) + w * h);
    } finally {
      M._free(buf);
    }
  }

  biomeAt(x, z, y = 64) {
    return this.engine.M._eng_biome_at(this.ptr, 1, x, y, z);
  }

  /**
   * Estructuras de un tipo dentro de un rectángulo de bloques (bordes incluidos).
   * Para 'stronghold' devuelve todas las fortalezas, igual que strongholds(), y para 'dungeon' lo mismo
   * que dungeons(): es mucho más lento que los demás tipos.
   * @returns {{type: string, x: number, z: number}[]} o [] si no aplica a esta dimensión/versión.
   */
  structures(typeName, { x0, z0, x1, z1 }, maxOut = 4096) {
    if (typeName === 'stronghold') return this.strongholds({ x0, z0, x1, z1 }, maxOut);
    if (typeName === 'dungeon') return this.dungeons({ x0, z0, x1, z1 }, maxOut);
    const M = this.engine.M;
    const id = this.engine.structureId(typeName);
    if (id < 0) return [];
    const buf = M._malloc(8 * maxOut);
    try {
      const n = M._eng_structures(this.ptr, id, x0, z0, x1, z1, buf, maxOut);
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push({ type: typeName, x: M.HEAP32[(buf >> 2) + 2 * i], z: M.HEAP32[(buf >> 2) + 2 * i + 1] });
      }
      return out;
    } finally {
      M._free(buf);
    }
  }

  /** Tipos de estructura que existen en esta versión y dimensión. */
  structureTypesHere() {
    const M = this.engine.M;
    return this.engine.structureTypes
      .filter((t) => M._eng_struct_dim(t.id, this.version.id) === this.dim)
      .map((t) => t.name);
  }

  /**
   * Todas las fortalezas de un rectángulo de bloques (bordes incluidos), solo en el Overworld.
   * Bedrock las pone de dos formas y `source` dice cuál:
   *  - 'village': las 3 que busca junto a aldeas, en espiral desde unos 640-880 bloques del origen.
   *  - 'grid': una por celda de 200×200 chunks (3200 bloques) con 25 % de probabilidad,
   *    dentro de los 100×100 chunks del centro de la celda.
   * @returns {{type: 'stronghold', x: number, z: number, source: 'village'|'grid'}[]}
   */
  strongholds({ x0, z0, x1, z1 }, maxOut = 4096) {
    const M = this.engine.M;
    const buf = M._malloc(12 * maxOut);
    try {
      const n = M._eng_strongholds(this.ptr, x0, z0, x1, z1, buf, maxOut);
      const out = [];
      for (let i = 0; i < n; i++) {
        const k = (buf >> 2) + 3 * i;
        out.push({ type: 'stronghold', x: M.HEAP32[k], z: M.HEAP32[k + 1], source: M.HEAP32[k + 2] === 0 ? 'village' : 'grid' });
      }
      return out;
    } finally {
      M._free(buf);
    }
  }

  /**
   * Las mazmorras de un rectángulo de bloques (bordes incluidos): dónde está el generador, de qué
   * monstruo es y sus cofres. Solo en el Overworld y desde la generación 1.18.
   *
   * Tarda más de 1 ms por chunk, porque calcula las cuevas bloque por bloque: pide áreas chicas. Y es
   * poco confiable: comparada con un mundo guardado, existen unas 7 de cada 10 que da y solo da 3 de
   * cada 10 que hay (ADR 0043).
   * @returns {{type: 'dungeon', x: number, y: number, z: number, mob: 'zombie'|'skeleton'|'spider', chests: {x: number, y: number, z: number}[]}[]}
   */
  dungeons({ x0, z0, x1, z1 }, maxOut = 4096) {
    const M = this.engine.M;
    const stride = M._eng_dungeon_stride();
    const buf = M._malloc(4 * stride * maxOut);
    if (!buf) throw new Error('No hay memoria para calcular las mazmorras');
    try {
      const n = M._eng_dungeons(this.ptr, x0, z0, x1, z1, buf, maxOut);
      const heap = M.HEAP32; // después de la llamada: la memoria pudo crecer
      return Array.from({ length: n }, (_, i) => {
        const k = (buf >> 2) + i * stride;
        const place = (at) => ({ x: heap[at], y: heap[at + 1], z: heap[at + 2] });
        return {
          type: /** @type {const} */ ('dungeon'),
          ...place(k),
          mob: DUNGEON_MOBS[heap[k + 3]],
          chests: Array.from({ length: heap[k + 4] }, (__, c) => place(k + 5 + 3 * c)),
        };
      });
    } finally {
      M._free(buf);
    }
  }

  /**
   * Altura (Y) de una estructura ya predicha en (x, z), solo donde sale del RNG y no
   * del terreno: 'trial_chambers' (pieza inicial) y 'stronghold' (portal del End).
   * `x` y `z` del resultado son el punto al que se refiere la altura: en las fortalezas,
   * el centro del portal, que puede quedar a decenas de bloques de la marca del mapa.
   * El portal coincide con Chunkbase en las seis fortalezas revisadas (ADR 0024); la de
   * trial_chambers no se ha comparado. Ninguna se comparó dentro del juego.
   * @returns {{x: number, y: number, z: number, ref: 'start_piece'|'end_portal'} | null}
   *   null si el tipo no se sabe calcular o (x, z) no es una predicción del motor.
   */
  structureY(typeName, x, z) {
    const M = this.engine.M;
    const id = this.engine.structureId(typeName);
    if (id < 0) return null;
    const buf = M._malloc(12);
    try {
      const kind = M._eng_structure_y(this.ptr, id, x, z, buf);
      if (!kind) return null;
      const k = buf >> 2;
      return { x: M.HEAP32[k], y: M.HEAP32[k + 1], z: M.HEAP32[k + 2], ref: kind === 2 ? 'end_portal' : 'start_piece' };
    } finally {
      M._free(buf);
    }
  }

  /**
   * Qué hay adentro de varias estructuras de un tipo, ya predichas por structures().
   * Pídelas juntas: una sola llamada sirve para cientos.
   *
   * Cada resultado, según el tipo (todas las coordenadas son bloques del mundo):
   *  - 'end_city':        { ship: {x, z} | null }  centro del barco, o null si no tiene
   *  - 'village':         { zombie: boolean, buildings: number, weaponsmiths: {x, z, chest: boolean}[],
   *                         armorers: {x, z}[], toolsmiths: {x, z}[] }  centro de cada casa;
   *                         buildings no cuenta granjas ni corrales
   *  - 'igloo':           { basement: boolean }
   *  - 'stronghold':      { eyes: number | null }  ojos ya puestos en el portal (0 a 12);
   *                         null si depende del orden en que se generó el terreno
   *  - 'fortress':        { blazeSpawners: {x, y, z}[], wartRooms: {x, z}[] }
   *  - 'bastion_remnant': { kind: 'housing' | 'hoglin_stable' | 'treasure' | 'bridge' }
   *  - 'dungeon':         { mob: 'zombie' | 'skeleton' | 'spider', x, y, z, chests: {x, y, z}[] }  x, y, z: su generador
   *
   * Son predicciones, no lo que hay en la partida. Qué tan confiable es cada dato:
   * docs/decisions/0024-que-hay-adentro.md.
   * @param {string} typeName
   * @param {{x: number, z: number}[]} positions
   * @returns {(object|null)[]} En el mismo orden. null si no se sabe: otro tipo, otra dimensión,
   *   una generación anterior a la 1.18, una posición que el motor no predice o una
   *   fortaleza sin cuarto del portal (pasa en generaciones anteriores a la 1.21).
   */
  structureDetails(typeName, positions) {
    if (typeName === 'dungeon') {
      return positions.map(({ x, z }) => {
        const [d] = this.dungeons({ x0: x, z0: z, x1: x, z1: z }, 1);
        return d ? { mob: d.mob, x: d.x, y: d.y, z: d.z, chests: d.chests } : null;
      });
    }
    const M = this.engine.M;
    const read = Object.hasOwn(DETAIL_READERS, typeName) ? DETAIL_READERS[typeName] : null;
    const id = this.engine.structureId(typeName);
    const n = positions.length;
    if (!read || id < 0 || n === 0) return positions.map(() => null);
    const stride = M._eng_detail_stride();
    const max = M._eng_detail_list_max();
    const buf = M._malloc(4 * n * (2 + stride));
    if (!buf) throw new Error('No hay memoria para ver qué hay adentro de las estructuras');
    try {
      const res = buf + 8 * n;
      positions.forEach((p, i) => M.HEAP32.set([p.x, p.z], (buf >> 2) + 2 * i));
      if (!M._eng_structure_details(this.ptr, id, buf, n, res)) return positions.map(() => null);
      const heap = M.HEAP32; // después de la llamada: la memoria pudo crecer
      return positions.map((_, i) => {
        const base = (res >> 2) + i * stride;
        const at = (k) => heap[base + k];
        const listSize = (fields) => 1 + fields * max;
        const list = (from, keys) => Array.from({ length: Math.min(at(from), max) }, (__, j) =>
          Object.fromEntries(keys.map((key, k) => [key, at(from + 1 + j * keys.length + k)])));
        return at(0) ? read({ at, list, listSize }) : null;
      });
    } finally {
      M._free(buf);
    }
  }

  /** Las 3 fortalezas que Bedrock coloca junto a aldeas, en el orden en que las busca. */
  villageStrongholds(maxOut = 8) {
    const M = this.engine.M;
    const buf = M._malloc(8 * maxOut);
    try {
      const n = M._eng_village_strongholds(this.ptr, buf, maxOut);
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push({ type: 'stronghold', x: M.HEAP32[(buf >> 2) + 2 * i], z: M.HEAP32[(buf >> 2) + 2 * i + 1] });
      }
      return out;
    } finally {
      M._free(buf);
    }
  }

  estimateSpawn() {
    const M = this.engine.M;
    const buf = M._malloc(8);
    try {
      M._eng_estimate_spawn(this.ptr, buf);
      return { x: M.HEAP32[buf >> 2], z: M.HEAP32[(buf >> 2) + 1] };
    } finally {
      M._free(buf);
    }
  }
}
