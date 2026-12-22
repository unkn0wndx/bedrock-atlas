// API de JavaScript del motor. La app, los tests y cualquier otra plataforma
// (escritorio, web, teléfono) usan solo este archivo, nunca dist/ directo.
//
// Seeds: siempre BigInt o string (son de 64 bits; un Number pierde precisión).

import createEngineModule from './dist/cubiomes.mjs';

export const DIM = Object.freeze({ overworld: 0, nether: -1, end: 1 });

/** Compara versiones "1.21.132" y "26.20" como listas de números. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Convierte cualquier seed (número, texto numérico o BigInt) a BigInt de 64 bits con signo. */
export function toSeed(value) {
  if (typeof value === 'bigint') return BigInt.asIntN(64, value);
  const s = String(value).trim();
  if (/^-?\d+$/.test(s)) return BigInt.asIntN(64, BigInt(s));
  throw new Error(`Seed no numérica: "${s}". Las seeds de texto aún no están soportadas.`);
}

export async function loadEngine() {
  const M = await createEngineModule();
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
    let best = this.versions[0];
    for (const v of this.versions) {
      if (compareVersions(v.name, gameVersion) <= 0) best = v;
    }
    return best;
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

  biomeAt(x, z, y = 64) {
    return this.engine.M._eng_biome_at(this.ptr, 1, x, y, z);
  }

  /**
   * Estructuras de un tipo dentro de un rectángulo de bloques.
   * @returns {{type: string, x: number, z: number}[]} o [] si no aplica a esta dimensión/versión.
   */
  structures(typeName, { x0, z0, x1, z1 }, maxOut = 4096) {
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

  /** Fortalezas que Bedrock coloca junto a aldeas (las más cercanas al origen). */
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
