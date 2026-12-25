// Mundos de Bedrock en esta PC, listos para la pantalla "Mis mundos" (solo lectura).

import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { WORLD_NAME_MAX } from '../../core/db/validate.mjs';
import { listBedrockWorlds } from './bedrock-worlds.mjs';

/** Tamaño total de una carpeta en bytes (recorre subcarpetas). */
export async function folderSize(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  let total = 0;
  const files = entries.filter((e) => e.isFile());
  // De a poco para no abrir miles de operaciones a la vez en mundos grandes.
  for (let i = 0; i < files.length; i += 64) {
    const sizes = await Promise.all(
      files.slice(i, i + 64).map((e) =>
        stat(join(e.parentPath ?? /** @type {any} */ (e).path, e.name)).then(
          (s) => s.size,
          () => 0,
        ),
      ),
    );
    for (const size of sizes) total += size;
  }
  return total;
}

/** Cuánto se espera al comparar los mundos con su semilla (ms): cada uno, y la lista entera. */
const CHECK_TIMING = Object.freeze({ each: 4_000, all: 10_000 });
/** Cuántos se comparan a la vez: cada uno ocupa un hilo y lee del disco. */
const CHECKS_AT_ONCE = 2;

/**
 * ¿Lo guardado en estos mundos no se parece a su semilla? (ADR 0031). Es una ayuda al agregarlos: el que tarda
 * o no se puede leer se deja pasar, y lo que ya se comparó se recuerda mientras el mundo no cambie.
 * @param {(folder: string, options: { signal: AbortSignal }) => Promise<boolean|null>} checkWorldCopy
 * @param {Partial<typeof CHECK_TIMING>} [timing]  para las pruebas
 * @returns {(folders: string[]) => Promise<Set<string>>}  los que no se parecen
 */
export function createCopyChecks(checkWorldCopy, timing = {}) {
  const { each, all } = { ...CHECK_TIMING, ...timing };
  /** @type {Map<string, { stamp: string, custom: boolean|null }>} */
  const known = new Map();

  async function check(folder, limit) {
    const st = await stat(join(folder, 'level.dat'));
    const stamp = `${st.size}|${st.mtimeMs}`;
    const before = known.get(folder);
    if (before?.stamp === stamp) return before.custom;
    const stop = new AbortController();
    let timer;
    const late = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('tarda demasiado')), limit); // i18n: no se ve
    });
    try {
      const custom = await Promise.race([checkWorldCopy(folder, { signal: stop.signal }), late]);
      known.set(folder, { stamp, custom });
      return custom;
    } finally {
      clearTimeout(timer);
      stop.abort();
    }
  }

  return async (folders) => {
    const end = Date.now() + all;
    const queue = [...folders];
    const custom = new Set();
    const work = async () => {
      for (let folder = queue.shift(); folder !== undefined; folder = queue.shift()) {
        const left = end - Date.now();
        if (left <= 0) return;
        if ((await check(folder, Math.min(each, left)).catch(() => null)) === true) custom.add(folder);
      }
    };
    await Promise.all(Array.from({ length: CHECKS_AT_ONCE }, work));
    return custom;
  };
}

/**
 * @param {Record<string, string|undefined>} env
 * @param {(folder: string) => boolean} isAdded
 * @param {{ sizes?: boolean, findCustom?: ReturnType<typeof createCopyChecks>|null }} [options]
 *   - sizes: false no mide las carpetas (sizeBytes queda en 0) ni compara los mundos con su semilla: al abrir la app solo importan las versiones
 *   - findCustom: createCopyChecks(); sin ella solo cuenta la marca de plantilla
 * @returns {Promise<import('../../core/api/contract.mjs').DetectedWorld[]>}
 */
export async function detectLocalWorlds(env, isAdded, { sizes = true, findCustom = null } = {}) {
  const found = await listBedrockWorlds(env);
  // Primero los que faltan por agregar: a esos les sirve. Los que traen la marca ya se sabe.
  const doubtful = found.filter((w) => !w.error && !w.fromTemplate).map((w) => w.folder);
  const ordered = [...doubtful.filter((folder) => !isAdded(folder)), ...doubtful.filter(isAdded)];
  const checking = sizes && findCustom ? findCustom(ordered) : Promise.resolve(new Set());
  const worlds = await Promise.all(
    found.map(async (w) => ({
      sourceFolder: w.folder,
      name: w.name || basename(w.folder).slice(0, WORLD_NAME_MAX),
      seed: w.seed ?? null,
      gameVersion: w.gameVersion ?? null,
      sizeBytes: sizes ? await folderSize(w.folder).catch(() => 0) : 0,
      lastPlayedAt: w.lastPlayed ? w.lastPlayed.toISOString() : null,
      alreadyAdded: isAdded(w.folder),
      isCustomMap: Boolean(w.fromTemplate),
      error: w.error ?? null,
    })),
  );
  const custom = await checking;
  return worlds.map((w) => (custom.has(w.sourceFolder) ? { ...w, isCustomMap: true } : w));
}
