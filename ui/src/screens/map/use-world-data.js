// Tus datos del mundo abierto: marcas de estructuras, marcadores y cuáles marcas quedaron
// huérfanas. Las marcas se guardan con mark-saver.mjs (vuelve atrás si algo no se guardó).

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { atlas } from '../../api/atlas.js';
import { inBatches } from '../../map/batches.mjs';
import { createMarkSaver } from '../../map/mark-saver.mjs';
import { markKey, orphanMarks, toItem } from '../../map/marks.mjs';
import { useWorldMarkers } from '../tools/useWorldMarkers.js';

const NO_MARKS = new Map();
const NO_KEYS = new Set();

/** Uno por mundo mientras la app está abierta: lo que no se guardó sigue ahí al volver al mapa. */
const savers = new Map();

function saverFor(world) {
  const key = `${world.id}|${world.genVersion}`;
  let saver = savers.get(key);
  if (!saver) {
    saver = createMarkSaver({
      set: (payload) => atlas.marks.set(world.id, payload),
      clear: (mark) => atlas.marks.clear(world.id, mark),
      list: (dim) => atlas.marks.list(world.id, dim),
      setMany: (payloads) => atlas.marks.setMany(world.id, payloads),
      clearMany: (keys) => atlas.marks.clearMany(world.id, keys),
      genVersion: world.genVersion,
    });
    savers.set(key, saver);
  }
  return saver;
}

/**
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @param {'overworld'|'nether'|'end'} dim
 * @param {{ client: import('../../map/engine-client.mjs').EngineClient|null, worldArg: object, dataVersion: number }} opts
 *   Cuando sube dataVersion se vuelve a leer todo sin vaciar el mapa.
 */
export function useWorldData(world, dim, { client, worldArg, dataVersion }) {
  const saver = saverFor(world);
  const { dim: marksDim, marks: loadedMarks, failures } = useSyncExternalStore(saver.subscribe, saver.getState);
  const marks = marksDim === dim ? loadedMarks : NO_MARKS;

  const [markers, setMarkers] = useState([]);
  /** Dimensión ya leída (null mientras llega). */
  const [loadedDim, setLoadedDim] = useState(null);
  const [error, setError] = useState(null);
  const ready = loadedDim === dim;

  useEffect(() => {
    let alive = true;
    setError(null);
    Promise.all([atlas.marks.list(world.id, dim), atlas.markers.list(world.id, dim)]).then(
      ([markList, markerList]) => {
        if (!alive) return;
        saver.load(dim, markList ?? []);
        setMarkers(markerList ?? []);
        setLoadedDim(dim);
      },
      (err) => alive && setError(String(err?.message ?? err)),
    );
    return () => {
      alive = false;
    };
  }, [saver, world.id, dim, dataVersion]);

  // --- Marcadores ---------------------------------------------------------------------

  // Marcadores de todas las dimensiones, para las herramientas (los portales del Nether, por
  // ejemplo). Los de esta dimensión son los del mapa, así se ven al momento los cambios.
  const [markersRev, setMarkersRev] = useState(0);
  const { markers: fetched } = useWorldMarkers(world.id, dataVersion + markersRev);
  const dimMarkers = useMemo(() => (ready ? markers.filter((m) => m.dim === dim) : []), [ready, markers, dim]);
  const worldMarkers = useMemo(
    () => (ready ? [...fetched.filter((m) => m.dim !== dim), ...dimMarkers] : fetched),
    [fetched, dimMarkers, ready, dim],
  );

  // Todo cambio vuelve a pedir los de las otras dimensiones: al pasar a otra, esta es una de ellas.

  /** Guarda varios marcadores. Si uno falla, los de antes ya quedaron: van en `created`. */
  const createMarkers = useCallback(
    async (list) => {
      const created = [];
      let failure = null;
      try {
        for (const data of list) created.push(await atlas.markers.create(world.id, data));
      } catch (err) {
        failure = err;
      }
      if (created.length) {
        setMarkers((cur) => [...cur, ...created]);
        setMarkersRev((r) => r + 1);
      }
      return { created, error: failure };
    },
    [world.id],
  );
  /** Guarda una lista completa o nada (si pasa de MARKER_BATCH_MAX, por partes): si falla, el error sale de aquí. */
  const createMarkerBatch = useCallback(
    async (list) => {
      const all = [];
      for (const part of inBatches(list)) {
        const created = await atlas.markers.createMany(world.id, part);
        all.push(...created);
        setMarkers((cur) => [...cur, ...created]);
        setMarkersRev((r) => r + 1);
      }
      return all;
    },
    [world.id],
  );
  /** El mismo cambio en varios. */
  const updateMarkerBatch = useCallback(async (ids, patch) => {
    for (const part of inBatches(ids)) {
      const changed = new Map((await atlas.markers.updateMany(part, patch)).map((m) => [m.id, m]));
      setMarkers((cur) => cur.map((m) => changed.get(m.id) ?? m));
      setMarkersRev((r) => r + 1);
    }
  }, []);
  const removeMarkerBatch = useCallback(async (ids) => {
    for (const part of inBatches(ids)) {
      await atlas.markers.removeMany(part);
      setMarkers((cur) => cur.filter((m) => !part.includes(m.id)));
      setMarkersRev((r) => r + 1);
    }
  }, []);
  const updateMarker = useCallback(async (id, patch) => {
    const m = await atlas.markers.update(id, patch);
    setMarkers((cur) => cur.map((x) => (x.id === id ? m : x)));
    setMarkersRev((r) => r + 1);
    return m;
  }, []);
  const removeMarker = useCallback(async (id) => {
    await atlas.markers.remove(id);
    setMarkers((cur) => cur.filter((x) => x.id !== id));
    setMarkersRev((r) => r + 1);
  }, []);

  // --- Huérfanas: marcas que ya no coinciden con una predicción de world.genVersion ---------

  const markKeys = useMemo(() => [...marks].filter(([, m]) => !m.added).map(([key]) => key).sort().join(';'), [marks]);
  const [orphanKeys, setOrphanKeys] = useState(NO_KEYS);
  const marksRef = useRef(marks);
  marksRef.current = marks;
  useEffect(() => {
    // Las que agregaste no salen de una predicción: nunca son huérfanas.
    const list = [...marksRef.current.values()].filter((m) => !m.added);
    if (!client || !list.length) {
      setOrphanKeys((s) => (s.size ? NO_KEYS : s));
      return undefined;
    }
    let alive = true;
    client
      .call('checkMarks', { world: worldArg, dim, marks: list.map(({ type, predX, predZ }) => ({ type, predX, predZ })) }, { priority: -150 })
      .then((ok) => {
        if (!alive || !ok) return;
        setOrphanKeys(new Set(list.filter((_, i) => !ok[i]).map((m) => markKey(m.type, m.predX, m.predZ))));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client, worldArg, dim, markKeys]);
  const orphans = useMemo(
    () => orphanMarks(marks, orphanKeys).map((m) => ({ ...toItem(m.type, m.predX, m.predZ, m, true), dim })),
    [marks, orphanKeys, dim],
  );

  return {
    /** true cuando las marcas y los marcadores de `dim` ya llegaron. */
    ready,
    error,
    marks,
    /** Cambios de marcas que no se pudieron guardar (mark-saver.mjs), de cualquier dimensión. */
    failures,
    saveMark: saver.save,
    clearMark: saver.clear,
    /** El mismo cambio en varias a la vez, y deshacerlo: { done, error } (mark-saver.mjs). */
    saveMarks: saver.saveMany,
    restoreMarks: saver.restoreMany,
    retryMark: saver.retry,
    orphanKeys,
    orphans,
    markers: dimMarkers,
    worldMarkers,
    createMarkers,
    createMarkerBatch,
    updateMarkerBatch,
    removeMarkerBatch,
    updateMarker,
    removeMarker,
  };
}
