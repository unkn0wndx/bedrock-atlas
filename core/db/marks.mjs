// Marcas de estructuras: lo que el usuario sabe de cada estructura predicha.
//
// La llave es (mundo, dimensión, tipo, X predicha, Z predicha). Las marcas nunca se
// borran porque cambie la predicción (regla 5): si una versión nueva del motor ya
// no predice esa estructura, la marca sigue aquí y la interfaz la muestra como huérfana.
//
// Una estructura que agregó el usuario (`added`, ADR 0037) es una marca más: su llave es dónde la puso.

import {
  DIMENSIONS,
  MARKER_BATCH_MAX,
  STRUCTURE_STATUS,
  bool,
  checkKeys,
  genVersionText,
  int,
  oneOf,
  optionalInt,
  optionalText,
  requireObject,
  requiredText,
} from './validate.mjs';
import { inputPhotos, photosText, storedPhotos } from '../photos/format.mjs';
import { transaction } from './sql.mjs';
import { formatNumber, t } from '../i18n/index.mjs';

const FIELDS = 'dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, gen_version, updated_at';
const COLUMNS = `${FIELDS}, photos, photos_at`;
const WHERE = 'world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?';
const KEY_FIELDS = ['dim', 'type', 'predX', 'predZ'];
const SET_FIELDS = [...KEY_FIELDS, 'status', 'realX', 'realY', 'realZ', 'note', 'photos', 'added', 'genVersion'];

/** @returns {import('../api/contract.mjs').StructureMark} */
function toMark(row) {
  return {
    dim: row.dim,
    type: row.type,
    predX: row.pred_x,
    predZ: row.pred_z,
    status: row.status,
    realX: row.real_x,
    realY: row.real_y,
    realZ: row.real_z,
    note: row.note,
    added: row.added === 1,
    photos: storedPhotos(row).photos,
    genVersion: row.gen_version,
    updatedAt: row.updated_at,
  };
}

/** Valida la llave de una estructura. */
export function markKey(input) {
  requireObject(input, t('Estructura'));
  return {
    dim: oneOf(input.dim, DIMENSIONS, t('Dimensión')),
    type: requiredText(input.type, t('Tipo de estructura'), 64),
    predX: int(input.predX, t('X predicha')),
    predZ: int(input.predZ, t('Z predicha')),
  };
}

/** Lo que se marca o se quita de una vez: una lista que no pasa del límite. @returns {any[]} */
export function parseMarkBatch(list) {
  if (!Array.isArray(list)) throw new Error(t('Estructuras: falta la lista'));
  if (list.length > MARKER_BATCH_MAX) throw new Error(t('Son demasiadas estructuras juntas: se pueden {max} a la vez', { max: formatNumber(MARKER_BATCH_MAX) }));
  return list;
}

/**
 * La marca como se guarda, sin su fecha. Los campos opcionales que no vienen (`undefined`) conservan
 * lo que tenía `previous`; `null` los borra. Así cambiar solo el estado no borra la nota, las fotos ni las
 * coordenadas reales. `added` no se quita: la que agregó el usuario lo es hasta que la borra.
 * @param {any} input
 * @param {import('../api/contract.mjs').StructureMark|null} previous  lo guardado con esa llave
 */
export function mergeMark(input, previous) {
  requireObject(input, t('Estructura'));
  checkKeys(input, SET_FIELDS, t('Estructura'));
  const field = (name, parse) => (input[name] === undefined ? (previous?.[name] ?? null) : parse(input[name]));
  const added = input.added !== undefined && bool(input.added, t('Agregada por ti'));
  return {
    ...markKey(input),
    status: oneOf(input.status, STRUCTURE_STATUS, t('Estado')),
    realX: field('realX', (v) => optionalInt(v, t('X real'))),
    realY: field('realY', (v) => optionalInt(v, t('Y real'))),
    realZ: field('realZ', (v) => optionalInt(v, t('Z real'))),
    note: field('note', (v) => optionalText(v, t('Nota'))),
    photos: input.photos === undefined ? (previous?.photos ?? []) : inputPhotos(input.photos),
    added: added || Boolean(previous?.added),
    genVersion: genVersionText(input.genVersion),
  };
}

/**
 * Cuándo cambiaron las fotos de una marca que se va a guardar, o null si siguen como estaban. Llevan su propia fecha,
 * como las de un marcador (ADR 0036). Una marca que vuelve después de quitarla empieza de cero también en eso: sin la
 * fecha, otro dispositivo le devolvería las fotos de la que se quitó.
 * @param {{ photos: import('../api/contract.mjs').MarkerPhoto[] }} mark
 * @param {{ photos?: import('../api/contract.mjs').MarkerPhoto[], photosAt?: string|null }|null} previous
 * @param {string|null|undefined} deletedAt  la lápida que tenía, si se había quitado
 * @param {(...seen: Array<string|null|undefined>) => string} now
 */
export function photosChangedAt(mark, previous, deletedAt, now) {
  const changed = photosText(mark.photos) !== photosText(previous?.photos) || (!previous && deletedAt != null);
  return changed ? now(previous?.photosAt, deletedAt) : null;
}

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ now: (...seen: Array<string|null|undefined>) => string, worldExists: (id: string) => boolean,
 *   tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 */
export function createMarkRepository(q, db, { now, worldExists, tombstones }) {
  function get(worldId, key) {
    const row = q(`SELECT ${COLUMNS} FROM structure_mark WHERE ${WHERE}`).get(worldId, key.dim, key.type, key.predX, key.predZ);
    return row ? toMark(row) : null;
  }

  return {
    /** Marcas de un mundo en una dimensión (o en todas si `dim` no se pasa). */
    list(worldId, dim) {
      if (dim == null) {
        return q(`SELECT ${COLUMNS} FROM structure_mark WHERE world_id = ? ORDER BY dim, type, pred_x, pred_z`)
          .all(worldId)
          .map(toMark);
      }
      oneOf(dim, DIMENSIONS, t('Dimensión'));
      return q(`SELECT ${COLUMNS} FROM structure_mark WHERE world_id = ? AND dim = ? ORDER BY type, pred_x, pred_z`)
        .all(worldId, dim)
        .map(toMark);
    },

    get(worldId, key) {
      return get(worldId, markKey(key));
    },

    /** Crea o cambia la marca de una estructura (ver mergeMark). */
    set(worldId, input) {
      if (!worldExists(worldId)) throw new Error(t('No existe ese mundo'));
      const key = markKey(input);
      const previous = get(worldId, key);
      const mark = mergeMark(input, previous);

      const where = [worldId, key.dim, key.type, key.predX, key.predZ];
      const deletedAt = tombstones.markAt(worldId, key);
      const photosAt = previous && q(`SELECT photos_at FROM structure_mark WHERE ${WHERE}`).get(...where).photos_at;
      const newPhotosAt = photosChangedAt(mark, previous && { photos: previous.photos, photosAt }, deletedAt, now);

      // Más nueva que lo que reemplaza: la marca de antes, o su lápida si se había quitado.
      const at = now(previous?.updatedAt, deletedAt);
      q(
        `INSERT INTO structure_mark (world_id, ${FIELDS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (world_id, dim, type, pred_x, pred_z) DO UPDATE SET
           status = excluded.status, real_x = excluded.real_x, real_y = excluded.real_y, real_z = excluded.real_z,
           note = excluded.note, added = excluded.added, gen_version = excluded.gen_version, updated_at = excluded.updated_at`,
      ).run(worldId, key.dim, key.type, key.predX, key.predZ, mark.status, mark.realX, mark.realY, mark.realZ, mark.note, mark.added ? 1 : 0, mark.genVersion, at);
      if (newPhotosAt) q(`UPDATE structure_mark SET photos = ?, photos_at = ? WHERE ${WHERE}`).run(photosText(mark.photos) || null, newPhotosAt, ...where);
      // Si se había borrado antes, esta marca es más nueva: la lápida ya no sirve.
      tombstones.removeMark(worldId, key);
      return get(worldId, key);
    },

    /** Varias de una vez, en ese orden: si una no se puede guardar, no cambia ninguna. */
    setMany(worldId, inputs) {
      const list = parseMarkBatch(inputs);
      if (!worldExists(worldId)) throw new Error(t('No existe ese mundo'));
      return transaction(db, () => list.map((input) => this.set(worldId, input)));
    },

    /**
     * Quita la marca: la estructura vuelve a "sin revisar" y se pierden su nota y sus fotos.
     * Deja una lápida para que el borrado viaje al sincronizar.
     */
    clear(worldId, input) {
      const key = markKey(input);
      const current = get(worldId, key);
      if (!current) return;
      tombstones.putMark(worldId, key, now(current.updatedAt));
      q(`DELETE FROM structure_mark WHERE ${WHERE}`).run(worldId, key.dim, key.type, key.predX, key.predZ);
    },

    /** Quita varias de una vez: todas o ninguna. */
    clearMany(worldId, keys) {
      const list = parseMarkBatch(keys).map(markKey);
      transaction(db, () => list.forEach((key) => this.clear(worldId, key)));
    },
  };
}
