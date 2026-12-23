// Junta todos los repositorios sobre una conexión ya abierta y migrada.

import { createMarkRepository } from './marks.mjs';
import { createMarkerRepository } from './markers.mjs';
import { createMetaRepository } from './meta.mjs';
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
  const ctx = { now: () => now().toISOString(), newId, tombstones };
  const worlds = createWorldRepository(q, db, ctx);
  const withWorld = { ...ctx, worldExists: (id) => worlds.exists(id) };
  return {
    worlds,
    marks: createMarkRepository(q, withWorld),
    markers: createMarkerRepository(q, withWorld),
    search: createSearchRepository(q),
    snapshots: createSnapshotRepository(q, withWorld),
    settings: createSettingsRepository(q, db, settingsDefaults),
    meta: createMetaRepository(q),
    transfer: createTransferRepository(q, db, ctx, worlds),
    sync: createSyncRepository(q, db, ctx),
  };
}

/** @typedef {ReturnType<typeof createRepositories>} Repositories */
