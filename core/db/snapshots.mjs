// Fotos del mapa. El PNG se guarda dentro de la base (BLOB): así un respaldo es un solo archivo.

import { DIMENSIONS, checkKeys, genVersionText, int, oneOf, requireObject } from './validate.mjs';
import { t } from '../i18n/index.mjs';

const COLUMNS = 'id, world_id, dim, gen_version, x0, z0, x1, z1, scale, created_at';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const MAX_SNAPSHOT_BYTES = 32 * 1024 * 1024;

/** @returns {import('../api/contract.mjs').Snapshot} */
function toSnapshot(row) {
  return {
    id: row.id,
    worldId: row.world_id,
    dim: row.dim,
    genVersion: row.gen_version,
    x0: row.x0,
    z0: row.z0,
    x1: row.x1,
    z1: row.z1,
    scale: row.scale,
    createdAt: row.created_at,
  };
}

/** Acepta Uint8Array (también Buffer) o ArrayBuffer y revisa que sea un PNG. */
function pngBytes(value) {
  let bytes = null;
  if (value instanceof Uint8Array) bytes = value;
  else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
  if (!bytes || bytes.length < PNG_SIGNATURE.length) throw new Error(t('La foto del mapa debe ser una imagen PNG'));
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) throw new Error(t('La foto del mapa debe ser una imagen PNG'));
  if (bytes.length > MAX_SNAPSHOT_BYTES) throw new Error(t('La foto del mapa es demasiado grande (máximo 32 MB)'));
  return bytes;
}

/** Una foto nueva, con todos sus campos validados. */
export function parseSnapshot(input) {
  requireObject(input, t('Foto del mapa'));
  checkKeys(input, ['dim', 'genVersion', 'x0', 'z0', 'x1', 'z1', 'scale', 'png'], t('Foto del mapa'));
  const scale = input.scale;
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
    throw new Error(t('La escala de la foto debe ser un número mayor que cero'));
  }
  return {
    dim: oneOf(input.dim, DIMENSIONS, t('Dimensión')),
    genVersion: genVersionText(input.genVersion),
    x0: int(input.x0, 'x0'),
    z0: int(input.z0, 'z0'),
    x1: int(input.x1, 'x1'),
    z1: int(input.z1, 'z1'),
    scale,
    png: pngBytes(input.png),
  };
}

/**
 * @param {(sql: string) => any} q
 * @param {{ now: () => string, newId: () => string, worldExists: (id: string) => boolean }} ctx
 */
export function createSnapshotRepository(q, { now, newId, worldExists }) {
  return {
    /** Fotos de un mundo, de la más nueva a la más vieja (sin el PNG). */
    list(worldId) {
      return q(`SELECT ${COLUMNS} FROM snapshot WHERE world_id = ? ORDER BY created_at DESC, rowid DESC`)
        .all(worldId)
        .map(toSnapshot);
    },

    get(id) {
      const row = q(`SELECT ${COLUMNS} FROM snapshot WHERE id = ?`).get(id);
      return row ? toSnapshot(row) : null;
    },

    save(worldId, input) {
      if (!worldExists(worldId)) throw new Error(t('No existe ese mundo'));
      const snap = parseSnapshot(input);
      const id = newId();
      q(`INSERT INTO snapshot (${COLUMNS}, png) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        id,
        worldId,
        snap.dim,
        snap.genVersion,
        snap.x0,
        snap.z0,
        snap.x1,
        snap.z1,
        snap.scale,
        now(),
        snap.png,
      );
      return this.get(id);
    },

    /** El PNG de una foto. */
    read(id) {
      const row = q('SELECT png FROM snapshot WHERE id = ?').get(id);
      if (!row) throw new Error(t('No existe esa foto del mapa'));
      return row.png;
    },

    remove(id) {
      q('DELETE FROM snapshot WHERE id = ?').run(id);
    },
  };
}
