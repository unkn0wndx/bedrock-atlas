// Junta todos los repositorios sobre una conexión ya abierta y migrada.

import { createMarkRepository } from './marks.mjs';
import { createMarkerRepository } from './markers.mjs';
import { createMetaRepository } from './meta.mjs';
import { photosIn } from './photos.mjs';
import { createSearchRepository } from './search.mjs';
import { createSettingsRepository } from './settings.mjs';
import { createSnapshotRepository } from './snapshots.mjs';
import { statementCache } from './sql.mjs';
import { createSyncRepository } from './sync.mjs';
import { createTombstones } from './tombstones.mjs';
import { createTransferRepository } from './transfer.mjs';
import { createWorldRepository } from './worlds.mjs';

/**
 * @param {any} db conexión con la forma de DatabaseSync (node:sqlite u otra implementación)
 * @param {{
 *   now?: () => Date,
 *   newId?: () => string,
 *   settingsDefaults?: Partial<import('../api/contract.mjs').Settings>,
 * }} [options]
 */
export function createRepositories(db, { now = () => new Date(), newId = () => globalThis.crypto.randomUUID(), settingsDefaults = {} } = {}) {
  const q = statementCache(db);
  const tombstones = createTombstones(q);
  /**
   * Fecha de un cambio: ahora, o un milisegundo después de lo que se reemplaza si eso trae una
   * fecha más nueva (lo escribió un dispositivo con el reloj adelantado). Sin esto, lo que se
   * edita o se borra aquí perdería contra la versión que se tenía a la vista (ADR 0014).
   * @param {...(string|null|undefined)} seen fechas de lo que se reemplaza
   */
  const stamp = (...seen) => {
    const after = seen.map((s) => (s == null ? NaN : Date.parse(s) + 1)).filter(Number.isFinite);
    return new Date(Math.max(now().getTime(), ...after)).toISOString();
  };
  const ctx = { now: stamp, newId, tombstones };
  const worlds = createWorldRepository(q, db, ctx);
  const withWorld = { ...ctx, worldExists: (id) => worlds.exists(id) };
  return {
    worlds,
    marks: createMarkRepository(q, db, withWorld),
    markers: createMarkerRepository(q, db, withWorld),
    search: createSearchRepository(q),
    snapshots: createSnapshotRepository(q, withWorld),
    settings: createSettingsRepository(q, db, settingsDefaults),
    meta: createMetaRepository(q),
    transfer: createTransferRepository(q, db, ctx, worlds),
    sync: createSyncRepository(q, db, ctx),
    /** Las fotos que usa algún marcador o estructura, de cualquier mundo: id → lo que pesa. */
    usedPhotos: () => photosIn({ prepare: q }),
  };
}

/** @typedef {ReturnType<typeof createRepositories>} Repositories */
