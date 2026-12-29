// Guardar cambios de las marcas sin engañar: un cambio se ve al momento, pero si no se pudo
// guardar, el mapa vuelve a lo último guardado y el cambio queda anotado para reintentarlo.
// No depende de React ni de window.atlas (mark-saver.test.mjs); lo usa
// screens/map/use-world-data.js.
//
// - Los cambios de una misma estructura se mandan de uno en uno y cada uno parte de lo
//   último que sí se guardó. Así una nota que no se pudo guardar no arrastra al estado ni a la
//   posición corregida, y al revés.
// - Lo que no se guardó queda en `failures` con lo que escribió el usuario (patch). Un cambio
//   nuevo del mismo campo lo reemplaza.
// - Vive fuera de la pantalla: si un cambio falla al salir del mapa, al volver sigue anotado.
// - Varias a la vez (saveMany, restoreMany) esperan los cambios que esas estructuras tenían en
//   camino, y los que lleguen después las esperan a ellas: ninguno pisa a otro. Si el lote no se
//   guarda no queda en `failures`, que sería un aviso por estructura: el error lo recibe quien lo
//   pidió, con las que sí alcanzaron a guardarse.
// - Un cambio puede ser de otra dimensión que la que se ve ("Deshacer" o "Reintentar" después de
//   pasar a otra). De esa no se sabe lo último: se lee antes de cambiarla, para no pisar una nota.

import { inBatches } from './batches.mjs';
import { indexMarks, markPayload } from './marks.mjs';

/**
 * @typedef {import('../../../core/api/contract.mjs').StructureMark} StructureMark
 * @typedef {{ status?: string, note?: string|null, realX?: number|null, realY?: number|null, realZ?: number|null,
 *   photos?: import('../../../core/api/contract.mjs').MarkerPhoto[] }} MarkPatch
 * @typedef {import('./marks.mjs').StructureItem & { dim: string }} DimItem
 * @typedef {{ id: string, item: DimItem, patch: MarkPatch, clear: boolean, error: string }} MarkFailure
 * @typedef {{ done: DimItem[], error: Error|null }} ManyResult  done: las que sí quedaron guardadas
 * @typedef {{ dim: string|null, marks: Map<string, StructureMark>, failures: MarkFailure[] }} MarkState
 *   marks: lo guardado más los cambios que van en camino, de la dimensión `dim`.
 */

/** Lo que queda sin guardar de `failed` después de un cambio nuevo. */
function withoutReplaced(failed, patch) {
  const replaced = new Set(Object.keys(patch));
  return Object.fromEntries(Object.entries(failed).filter(([k]) => !replaced.has(k)));
}

/** Lo que se escribió y no se pudo guardar, sin el estado: sigue pendiente aunque la marca se quite. */
const writtenIn = (patch) => Object.fromEntries(Object.entries(patch).filter(([k, v]) => (k === 'photos' ? v.length > 0 : ['note', 'realX', 'realY', 'realZ'].includes(k) && v != null)));

/** ¿La marca tiene algo escrito por el usuario, además de su estado? */
const hasDetails = (mark) => Boolean(mark && (mark.note || mark.realX != null || mark.photos?.length));

const keyOf = ({ dim, type, predX, predZ }) => ({ dim, type, predX, predZ });

/** Id de una estructura entre las tres dimensiones. */
export function editId(dim, key) {
  return `${dim}|${key}`;
}

/**
 * @param {{
 *   set: (payload: object) => Promise<StructureMark|null|undefined>,
 *   clear: (key: { dim: string, type: string, predX: number, predZ: number }) => Promise<void>,
 *   list: (dim: string) => Promise<StructureMark[]>,
 *   setMany?: (payloads: object[]) => Promise<StructureMark[]>,
 *   clearMany?: (keys: { dim: string, type: string, predX: number, predZ: number }[]) => Promise<void>,
 *   genVersion: string,
 *   now?: () => string,
 * }} deps  setMany y clearMany: todas o ninguna, hasta MARKER_BATCH_MAX (las parte inBatches)
 */
export function createMarkSaver({ set, clear, list: listMarks, setMany, clearMany, genVersion, now = () => new Date().toISOString() }) {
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

  /** Lo que hay guardado de las que no son de la dimensión que se ve. */
  async function refresh(list) {
    const away = list.filter((e) => e.dim !== dim);
    for (const d of new Set(away.map((e) => e.dim))) {
      const fresh = indexMarks((await listMarks(d)) ?? []);
      for (const e of away) if (e.dim === d) setSaved(e, fresh.get(e.item.key) ?? null);
    }
  }

  function setFailure(e, patch, isClear, err) {
    e.failure = isClear || Object.keys(patch).length
      ? { id: e.id, item: e.item, patch, clear: isClear, error: String(err?.message ?? err) }
      : null;
  }

  /** Corre `job` cuando terminen los anteriores de esas estructuras; los que lleguen después esperan a este. */
  function enqueue(list, job) {
    for (const e of list) e.busy++;
    const run = Promise.all(list.map((e) => e.chain)).then(job).finally(() => {
      for (const e of list) {
        e.busy--;
        if (!e.busy && !e.failure) edits.delete(e.id);
      }
      emit();
    });
    const settled = run.catch(() => {});
    for (const e of list) e.chain = settled;
    return run;
  }

  /** Lo que devolvió la base para un cambio. Lo que ese cambio reemplaza ya no queda por reintentar. */
  function accept(e, patch, payload, mark) {
    setSaved(e, mark ?? { ...(lastSaved(e) ?? {}), ...payload, updatedAt: now() });
    if (e.failure) setFailure(e, withoutReplaced(e.failure.patch, patch), false, e.failure.error);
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
    const run = enqueue([e], async () => {
      try {
        await refresh([e]);
        const payload = payloadOf(e, lastSaved(e), patch);
        accept(e, patch, payload, await set(payload));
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
    return enqueue([e], async () => {
      try {
        await clear(keyOf(item));
        setSaved(e, null);
        e.failure = null;
        return true;
      } catch (err) {
        setFailure(e, e.failure?.patch ?? {}, true, err);
        return false;
      }
    });
  }

  /**
   * Un cambio en cada una, por tandas. Con `patch` null se quita la marca; si mientras tanto le
   * escribiste una nota o corregiste su lugar, solo vuelve a "sin revisar".
   * @param {{ item: DimItem, patch: MarkPatch|null }[]} changes
   * @returns {Promise<ManyResult>}
   */
  function changeMany(changes) {
    const steps = changes.map(({ item, patch }) => ({ e: editOf(item), item, patch }));
    for (const { e, patch } of steps) if (patch) e.sending.push(patch);
    const run = enqueue(steps.map((s) => s.e), async () => {
      /** @type {DimItem[]} */
      const done = [];
      try {
        await refresh(steps.map((s) => s.e));
        const kept = steps.map((s) => (s.patch || !hasDetails(lastSaved(s.e)) ? s : { ...s, patch: { status: 'unchecked' } }));
        for (const part of inBatches(kept.filter((s) => s.patch))) {
          const payloads = part.map(({ e, patch }) => payloadOf(e, lastSaved(e), patch));
          const marks = await setMany(payloads);
          part.forEach(({ e, patch }, i) => accept(e, patch, payloads[i], marks?.[i]));
          done.push(...part.map((s) => s.item));
        }
        for (const part of inBatches(kept.filter((s) => !s.patch))) {
          await clearMany(part.map((s) => keyOf(s.item)));
          for (const { e } of part) {
            setSaved(e, null);
            if (e.failure) setFailure(e, writtenIn(e.failure.patch), false, e.failure.error);
          }
          done.push(...part.map((s) => s.item));
        }
        return { done, error: null };
      } catch (err) {
        return { done, error: err instanceof Error ? err : new Error(String(err)) };
      } finally {
        for (const { e, patch } of steps) if (patch) e.sending.splice(e.sending.indexOf(patch), 1);
      }
    });
    emit();
    return run;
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
    /** El mismo cambio en varias, de una vez. Se ve de inmediato en `marks`. @param {DimItem[]} items @param {MarkPatch} patch */
    saveMany: (items, patch) => changeMany(items.map((item) => ({ item, patch }))),
    /**
     * Deshace saveMany: cada una vuelve al estado que tenía en `items`, y la que no tenía marca la
     * pierde. Lo que se haya escrito después se conserva.
     * @param {DimItem[]} items  como estaban antes del cambio
     */
    restoreMany: (items) => changeMany(items.map((item) => ({ item, patch: item.mark ? { status: item.mark.status, genVersion: item.mark.genVersion } : null }))),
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
