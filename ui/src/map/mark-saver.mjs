// Guardar cambios de las marcas sin engañar: un cambio se ve al momento, pero si no se pudo
// guardar, el mapa vuelve a lo último guardado y el cambio queda anotado para reintentarlo.
// No depende de React ni de window.atlas (mark-saver.test.mjs); lo usa
// screens/map/use-world-data.js.
//
// - Los cambios de una misma estructura se mandan de uno en uno y cada uno parte de lo
//   último que sí se guardó. Así una nota que no se pudo guardar no arrastra al estado, y al
//   revés.
// - Lo que no se guardó queda en `failures` con lo que escribió el usuario (patch). Un cambio
//   nuevo del mismo campo lo reemplaza.
// - Vive fuera de la pantalla: si un cambio falla al salir del mapa, al volver sigue anotado.

import { indexMarks, markPayload } from './marks.mjs';

const REAL_FIELDS = ['realX', 'realY', 'realZ'];

/**
 * @typedef {import('../../../core/api/contract.mjs').StructureMark} StructureMark
 * @typedef {{ status?: string, note?: string|null, realX?: number|null, realY?: number|null, realZ?: number|null }} MarkPatch
 * @typedef {import('./marks.mjs').StructureItem & { dim: string }} DimItem
 * @typedef {{ id: string, item: DimItem, patch: MarkPatch, clear: boolean, error: string }} MarkFailure
 * @typedef {{ dim: string|null, marks: Map<string, StructureMark>, failures: MarkFailure[] }} MarkState
 *   marks: lo guardado más los cambios que van en camino, de la dimensión `dim`.
 */

/** Lo que queda sin guardar de `failed` después de un cambio nuevo. */
function withoutReplaced(failed, patch) {
  const replaced = new Set(Object.keys(patch));
  if (replaced.has('status')) REAL_FIELDS.forEach((f) => replaced.add(f));
  return Object.fromEntries(Object.entries(failed).filter(([k]) => !replaced.has(k)));
}

/** Id de una estructura entre las tres dimensiones. */
export function editId(dim, key) {
  return `${dim}|${key}`;
}

/**
 * @param {{
 *   set: (payload: object) => Promise<StructureMark|null|undefined>,
 *   clear: (key: { dim: string, type: string, predX: number, predZ: number }) => Promise<void>,
 *   genVersion: string,
 *   now?: () => string,
 * }} deps
 */
export function createMarkSaver({ set, clear, genVersion, now = () => new Date().toISOString() }) {
  let dim = null;
  let saved = new Map();
  /** Estructuras con cambios en camino o sin guardar. */
  const edits = new Map();
  /** @type {MarkState} */
  let state = { dim: null, marks: new Map(), failures: [] };
  const listeners = new Set();

  const payloadOf = (edit, mark, patch) => markPayload({ ...edit.item, mark }, patch, { dim: edit.dim, genVersion });

  function emit() {
    const marks = new Map(saved);
    const failures = [];
    for (const e of edits.values()) {
      if (e.failure) failures.push(e.failure);
      if (e.dim !== dim || !e.sending.length) continue;
      let mark = marks.get(e.item.key) ?? null;
      for (const patch of e.sending) mark = { ...(mark ?? {}), ...payloadOf(e, mark, patch), updatedAt: now() };
      marks.set(e.item.key, mark);
    }
    state = { dim, marks, failures };
    for (const fn of [...listeners]) fn();
  }

  function editOf(item) {
    const id = editId(item.dim, item.key);
    let e = edits.get(id);
    if (!e) {
      e = { id, dim: item.dim, item, saved: null, sending: [], failure: null, busy: 0, chain: Promise.resolve() };
      e.saved = item.dim === dim ? saved.get(item.key) ?? null : item.mark ?? null;
      edits.set(id, e);
    }
    e.item = item;
    return e;
  }

  const lastSaved = (e) => (e.dim === dim ? saved.get(e.item.key) ?? null : e.saved);

  function setSaved(e, mark) {
    e.saved = mark;
    if (e.dim !== dim) return;
    if (mark) saved.set(e.item.key, mark);
    else saved.delete(e.item.key);
  }

  function setFailure(e, patch, isClear, err) {
    e.failure = isClear || Object.keys(patch).length
      ? { id: e.id, item: e.item, patch, clear: isClear, error: String(err?.message ?? err) }
      : null;
  }

  /** Corre `job` cuando terminen los anteriores de la misma estructura. */
  function enqueue(e, job) {
    e.busy++;
    const run = e.chain.then(job).finally(() => {
      e.busy--;
      if (!e.busy && !e.failure) edits.delete(e.id);
      emit();
    });
    e.chain = run.catch(() => {});
    return run;
  }

  /**
   * Guarda un cambio. Se ve de inmediato en `marks`.
   * @param {DimItem} item
   * @param {MarkPatch} patch
   * @returns {Promise<boolean>}  false si no se pudo (queda en `failures`)
   */
  function save(item, patch) {
    const e = editOf(item);
    if (e.failure) setFailure(e, withoutReplaced(e.failure.patch, patch), false, e.failure.error);
    e.sending.push(patch);
    const run = enqueue(e, async () => {
      const before = lastSaved(e);
      const payload = payloadOf(e, before, patch);
      try {
        const mark = await set(payload);
        setSaved(e, mark ?? { ...(before ?? {}), ...payload, updatedAt: now() });
        if (e.failure) setFailure(e, withoutReplaced(e.failure.patch, patch), false, e.failure.error);
        return true;
      } catch (err) {
        setFailure(e, { ...(e.failure ? withoutReplaced(e.failure.patch, patch) : {}), ...patch }, false, err);
        return false;
      } finally {
        e.sending.splice(e.sending.indexOf(patch), 1);
      }
    });
    emit();
    return run;
  }

  /**
   * Borra la marca. Se sigue viendo hasta que de verdad se borró.
   * @param {DimItem} item
   * @returns {Promise<boolean>}
   */
  function clearMark(item) {
    const e = editOf(item);
    return enqueue(e, async () => {
      try {
        await clear({ dim: item.dim, type: item.type, predX: item.predX, predZ: item.predZ });
        setSaved(e, null);
        e.failure = null;
        return true;
      } catch (err) {
        setFailure(e, e.failure?.patch ?? {}, true, err);
        return false;
      }
    });
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Lo que hay en la base para una dimensión. Los cambios en camino se conservan encima. */
    load(nextDim, list) {
      dim = nextDim;
      saved = indexMarks(list);
      emit();
    },
    save,
    clear: clearMark,
    /** Vuelve a intentar un cambio que no se guardó (failure.id). */
    retry(id) {
      const f = edits.get(id)?.failure;
      if (!f) return Promise.resolve(true);
      return f.clear ? clearMark(f.item) : save(f.item, f.patch);
    },
    /** Lo que escribió el usuario en una estructura y no se pudo guardar, o null. */
    failureOf(itemDim, key) {
      return edits.get(editId(itemDim, key))?.failure ?? null;
    },
  };
}
