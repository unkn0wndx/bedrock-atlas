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

/**
 * @param {Record<string, string|undefined>} env
 * @param {(folder: string) => boolean} isAdded
 * @param {{ sizes?: boolean }} [options]  sizes: false no mide las carpetas (sizeBytes queda en 0): al abrir la app solo importan las versiones
 * @returns {Promise<import('../../core/api/contract.mjs').DetectedWorld[]>}
 */
export async function detectLocalWorlds(env, isAdded, { sizes = true } = {}) {
  const found = await listBedrockWorlds(env);
  return Promise.all(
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
}
