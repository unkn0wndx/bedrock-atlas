// Marcadores propios: bases, cofres, portales, granjas...

import {
  DIMENSIONS,
  MARKER_BATCH_MAX,
  MARKER_CATEGORIES,
  bool,
  checkKeys,
  int,
  oneOf,
  optionalInt,
  optionalText,
  requireObject,
  requiredText,
} from './validate.mjs';
import { inputPhotos, photosText, storedPhotos } from '../photos/format.mjs';
import { areaColumn, parseArea, sameArea, storedArea } from '../zones/area.mjs';
import { photosOf } from './photos.mjs';
import { transaction } from './sql.mjs';
import { formatNumber, t } from '../i18n/index.mjs';

const COLUMNS = 'id, world_id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photos_at, area, created_at, updated_at';
// Cada campo del contrato se llama igual que su columna.
const FIELDS = ['dim', 'category', 'name', 'x', 'y', 'z', 'color', 'icon', 'note', 'contents', 'hidden', 'photos', 'area'];

/** Valida un campo del marcador y lo deja listo para guardar. */
const PARSERS = {
  dim: (v) => oneOf(v, DIMENSIONS, t('Dimensión')),
  category: (v) => oneOf(v, MARKER_CATEGORIES, t('Categoría')),
  name: (v) => requiredText(v, t('Nombre del marcador'), 100),
  x: (v) => int(v, 'X'),
  y: (v) => optionalInt(v, 'Y'),
  z: (v) => int(v, 'Z'),
  color: (v) => optionalText(v, t('Color'), 32),
  icon: (v) => optionalText(v, t('Ícono'), 32),
  note: (v) => optionalText(v, t('Nota')),
  contents: (v) => optionalText(v, t('Contenido')),
  hidden: (v) => v != null && bool(v, t('Oculto')),
  photos: (v) => inputPhotos(v),
  area: (v) => parseArea(v),
};

/** Un marcador nuevo, con todos sus campos validados. */
export function parseMarker(input) {
  requireObject(input, t('Marcador'));
  checkKeys(input, FIELDS, t('Marcador'));
  return Object.fromEntries(FIELDS.map((f) => [f, PARSERS[f](input[f])]));
}

/** Lo que se guarda, se cambia o se borra de una vez: una lista que no pasa del límite. */
function requireBatch(list) {
  if (!Array.isArray(list)) throw new Error(t('Marcadores: falta la lista'));
  if (list.length > MARKER_BATCH_MAX) throw new Error(t('Son demasiados marcadores juntos: se pueden {max} a la vez', { max: formatNumber(MARKER_BATCH_MAX) }));
}

/** Varios marcadores nuevos, validados. */
export function parseMarkers(inputs) {
  requireBatch(inputs);
  return inputs.map(parseMarker);
}

/** Los marcadores que se cambian o se borran juntos. */
export function parseMarkerIds(ids) {
  requireBatch(ids);
  if (!ids.every((id) => typeof id === 'string')) throw new Error(t('Marcadores: falta la lista'));
  return ids;
}

/** Un cambio parcial: solo los campos que vienen, validados. `null` borra un campo opcional. */
export function parseMarkerPatch(patch) {
  requireObject(patch, t('Cambios del marcador'));
  checkKeys(patch, FIELDS, t('Marcador'));
  return Object.fromEntries(FIELDS.filter((f) => patch[f] !== undefined).map((f) => [f, PARSERS[f](patch[f])]));
}

/** @returns {import('../api/contract.mjs').Marker} */
function toMarker(row) {
  return {
    id: row.id,
    worldId: row.world_id,
    dim: row.dim,
    category: row.category,
    name: row.name,
    x: row.x,
    y: row.y,
    z: row.z,
    color: row.color,
    icon: row.icon,
    note: row.note,
    contents: row.contents,
    hidden: row.hidden === 1,
    photos: storedPhotos(row).photos,
    area: storedArea(row.area),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ now: (...seen: Array<string|null|undefined>) => string, newId: () => string, worldExists: (id: string) => boolean,
 *   tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 */
export function createMarkerRepository(q, db, { now, newId, worldExists, tombstones }) {
  return {
    list(worldId, dim) {
      if (dim == null) {
        return q(`SELECT ${COLUMNS} FROM marker WHERE world_id = ? ORDER BY created_at, seq`).all(worldId).map(toMarker);
      }
      oneOf(dim, DIMENSIONS, t('Dimensión'));
      return q(`SELECT ${COLUMNS} FROM marker WHERE world_id = ? AND dim = ? ORDER BY created_at, seq`)
        .all(worldId, dim)
        .map(toMarker);
    },

    get(id) {
      const row = q(`SELECT ${COLUMNS} FROM marker WHERE id = ?`).get(id);
      return row ? toMarker(row) : null;
    },

    create(worldId, input) {
      if (!worldExists(worldId)) throw new Error(t('No existe ese mundo'));
      const m = parseMarker(input);
      const id = newId();
      const at = now();
      q(`INSERT INTO marker (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        id,
        worldId,
        m.dim,
        m.category,
        m.name,
        m.x,
        m.y,
        m.z,
        m.color,
        m.icon,
        m.note,
        m.contents,
        m.hidden ? 1 : 0,
        photosText(m.photos) || null,
        m.photos.length ? at : null,
        areaColumn(m.area),
        at,
        at,
      );
      return this.get(id);
    },

    /** Varios de una vez: si uno no se puede guardar, no queda ninguno. */
    createMany(worldId, inputs) {
      const markers = parseMarkers(inputs);
      return transaction(db, () => markers.map((m) => this.create(worldId, m)));
    },

    /** Cambio parcial (ver parseMarkerPatch). Sin campos no cambia ni la fecha. */
    update(id, patch) {
      const current = this.get(id);
      if (!current) throw new Error(t('No existe ese marcador'));
      const changes = parseMarkerPatch(patch);
      const { photos, area, ...plain } = changes;
      const sets = Object.keys(plain).map((field) => `${field} = ?`);
      const args = Object.values(plain).map((v) => (typeof v === 'boolean' ? Number(v) : v));
      if (photos && photosText(photos) !== photosText(current.photos)) {
        // Llevan su propia fecha: las versiones de antes no las conocen y no deben borrarlas al editar (ADR 0036).
        sets.push('photos = ?', 'photos_at = ?');
        args.push(photosText(photos) || null, now(q('SELECT photos_at FROM marker WHERE id = ?').get(id).photos_at));
      }
      if (area !== undefined && !sameArea(area, current.area)) {
        // Guardar «sin área» donde no se sabe la borraría en el dispositivo que sí la tiene.
        sets.push('area = ?');
        args.push(areaColumn(area));
      }
      if (sets.length) {
        sets.push('updated_at = ?');
        args.push(now(current.updatedAt));
        q(`UPDATE marker SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
      }
      return this.get(id);
    },

    /** Las fotos que usa algún marcador, de cualquier mundo: id → lo que pesa. */
    usedPhotos: () => photosOf(q('SELECT photos FROM marker WHERE photos IS NOT NULL').all().map((row) => row.photos)),

    /** El mismo cambio en varios: todos o ninguno. Los que ya no están se saltan. Da los que quedaron. */
    updateMany(ids, patch) {
      const list = parseMarkerIds(ids);
      const changes = parseMarkerPatch(patch);
      return transaction(db, () => list.filter((id) => this.get(id)).map((id) => this.update(id, changes)));
    },

    /** Borra el marcador y deja su lápida (para que el borrado viaje al sincronizar). */
    remove(id) {
      const current = this.get(id);
      if (!current) return;
      tombstones.putMarker(id, now(current.updatedAt), current.worldId);
      q('DELETE FROM marker WHERE id = ?').run(id);
    },

    /** Borra varios de una vez: todos o ninguno. */
    removeMany(ids) {
      const list = parseMarkerIds(ids);
      transaction(db, () => list.forEach((id) => this.remove(id)));
    },
  };
}
