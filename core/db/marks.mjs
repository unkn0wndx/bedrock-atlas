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
import { transaction } from './sql.mjs';
import { formatNumber, t } from '../i18n/index.mjs';

const COLUMNS = 'dim, type, pred_x, pred_z, status, real_x, real_y, real_z, note, added, gen_version, updated_at';
const KEY_FIELDS = ['dim', 'type', 'predX', 'predZ'];
const SET_FIELDS = [...KEY_FIELDS, 'status', 'realX', 'realY', 'realZ', 'note', 'added', 'genVersion'];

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
 * lo que tenía `previous`; `null` los borra. Así cambiar solo el estado no borra la nota ni las
 * coordenadas reales. `added` no se quita: la que agregó el usuario lo es hasta que la borra.
 * @param {any} input
 * @param {import('../api/contract.mjs').StructureMark|null} previous  lo guardado con esa llave
 */
export function mergeMark(input, previous) {
  requireObject(input, t('Estructura'));
  checkKeys(input, SET_FIELDS, t('Estructura'));
  const field = (name, parse) => (input[name] === undefined ? (previous?.[name] ?? null) : parse(input[name]));
  const added = input.added !== undefined && bool(input.added, t('Agregada por ti'));
  const mark = {
    ...markKey(input),
    status: oneOf(input.status, STRUCTURE_STATUS, t('Estado')),
    realX: field('realX', (v) => optionalInt(v, t('X real'))),
    realY: field('realY', (v) => optionalInt(v, t('Y real'))),
    realZ: field('realZ', (v) => optionalInt(v, t('Z real'))),
    note: field('note', (v) => optionalText(v, t('Nota'))),
    added: added || Boolean(previous?.added),
    genVersion: genVersionText(input.genVersion),
  };
  if (mark.status === 'moved' && (mark.realX == null || mark.realZ == null)) {
    throw new Error(t('Para una estructura movida escribe las coordenadas X y Z reales'));
  }
  return mark;
}

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {{ now: (...seen: Array<string|null|undefined>) => string, worldExists: (id: string) => boolean,
 *   tombstones: ReturnType<typeof import('./tombstones.mjs').createTombstones> }} ctx
 */
export function createMarkRepository(q, db, { now, worldExists, tombstones }) {
  function get(worldId, key) {
    const row = q(
      `SELECT ${COLUMNS} FROM structure_mark WHERE world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?`,
    ).get(worldId, key.dim, key.type, key.predX, key.predZ);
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

      // Más nueva que lo que reemplaza: la marca de antes, o su lápida si se había quitado.
      const at = now(previous?.updatedAt, tombstones.markAt(worldId, key));
      q(
        `INSERT INTO structure_mark (world_id, ${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (world_id, dim, type, pred_x, pred_z) DO UPDATE SET
           status = excluded.status, real_x = excluded.real_x, real_y = excluded.real_y, real_z = excluded.real_z,
           note = excluded.note, added = excluded.added, gen_version = excluded.gen_version, updated_at = excluded.updated_at`,
      ).run(worldId, key.dim, key.type, key.predX, key.predZ, mark.status, mark.realX, mark.realY, mark.realZ, mark.note, mark.added ? 1 : 0, mark.genVersion, at);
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
     * Quita la marca: la estructura vuelve a "sin revisar" y se pierde su nota.
     * Deja una lápida para que el borrado viaje al sincronizar.
     */
    clear(worldId, input) {
      const key = markKey(input);
      const current = get(worldId, key);
      if (!current) return;
      tombstones.putMark(worldId, key, now(current.updatedAt));
      q('DELETE FROM structure_mark WHERE world_id = ? AND dim = ? AND type = ? AND pred_x = ? AND pred_z = ?').run(
        worldId,
        key.dim,
        key.type,
        key.predX,
        key.predZ,
      );
    },

    /** Quita varias de una vez: todas o ninguna. */
    clearMany(worldId, keys) {
      const list = parseMarkBatch(keys).map(markKey);
      transaction(db, () => list.forEach((key) => this.clear(worldId, key)));
    },
  };
}
