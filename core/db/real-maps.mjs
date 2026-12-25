// Los mapas reales de los mundos (ADR 0031), lo que es igual en todas las plataformas: dibujarlos, ligarlos y
// borrar los que ya nadie usa. Dónde están los archivos lo pone cada una (RealMapStore de core/real-map/store.mjs).

import { isRealMapId, referenceOf } from '../real-map/format.mjs';
import { readMapIndex } from '../real-map/store.mjs';
import { t } from '../i18n/index.mjs';

/** Índices que se quedan en memoria: el mapa pide cuadros muchas veces por segundo. */
const OPEN_MAPS = 4;
/** Un mapa que ningún mundo usa se queda este tiempo: un respaldo restaurado puede volver a pedirlo. */
const UNUSED_MS = 30 * 24 * 60 * 60_000;

/** Llave de meta: desde cuándo no usa nadie cada mapa guardado aquí (JSON: { id: fecha en ms }). */
export const UNUSED_MAPS_KEY = 'real_maps.unused';

/** @returns {Record<string, number>} */
function parseUnused(text) {
  try {
    const value = JSON.parse(text ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** @typedef {import('../api/contract.mjs').RealMapIndex} RealMapIndex */

const placeKey = (dim, level, tx, tz) => `${dim}|${level}|${tx}|${tz}`;

/**
 * @param {RealMapIndex} index
 * @param {number|null} [sizeBytes]  si no se sabe, sale del índice: los archivos no tienen huecos
 */
function openMap(index, sizeBytes = null) {
  /** Dónde está cada cuadro: [archivo, desde qué byte, cuántos bytes]. */
  const places = new Map();
  const ends = new Map();
  for (const [dim, { near, far }] of Object.entries(index.dims)) {
    for (const [level, areas] of Object.entries({ near, far })) {
      for (const [tx, tz, part, offset, length] of areas) {
        places.set(placeKey(dim, level, tx, tz), [part, offset, length]);
        ends.set(part, Math.max(ends.get(part) ?? 0, offset + length));
      }
    }
  }
  return { index, places, sizeBytes: sizeBytes ?? [...ends.values()].reduce((sum, end) => sum + end, 0) };
}

/**
 * @param {{
 *   store: import('../real-map/store.mjs').RealMapStore,
 *   repos: () => import('./repositories.mjs').Repositories,
 *   exclusive: <T>(fn: () => Promise<T>) => Promise<T>,   la cola de la base
 *   now: () => Date,
 * }} options
 */
export function createRealMaps({ store, repos, exclusive, now }) {
  /** Los últimos mapas que se abrieron, del más viejo al más nuevo. @type {Map<string, Promise<ReturnType<typeof openMap>|null>>} */
  const opened = new Map();

  function remember(id, loading) {
    opened.delete(id);
    opened.set(id, loading);
    if (opened.size > OPEN_MAPS) opened.delete(opened.keys().next().value);
    return loading;
  }

  /** El mapa con su índice, o null si aquí no están todos sus archivos. No pasa por la cola de la base. */
  async function open(id) {
    if (!isRealMapId(id)) return null;
    const known = opened.get(id);
    if (known) return remember(id, known);
    const loading = remember(id, readMapIndex(store, id).then((index) => index && openMap(index)));
    // Lo que no se pudo abrir no se recuerda: los archivos pueden llegar después.
    const drop = () => opened.get(id) === loading && opened.delete(id);
    loading.then((map) => map || drop(), drop);
    return loading;
  }

  /** Olvida lo que se sabía de un mapa: llegaron sus archivos, o se borraron. */
  const forget = (id) => void opened.delete(id);

  /** Borra un mapa si ningún mundo lo usa. Supone que ya se tiene la cola: nadie lo liga mientras tanto. */
  async function removeUnused(id) {
    if (repos().worlds.realMapIds().has(id)) return;
    forget(id);
    await store.remove(id);
  }

  return {
    forget,

    /** Lo que se acaba de leer de una copia: ya está completo en el almacén. */
    keep: (index, sizeBytes) => void remember(index.id, Promise.resolve(openMap(index, sizeBytes))),

    index: async (mapId) => {
      const map = await open(mapId);
      return map && structuredClone(map.index);
    },

    tile: async (mapId, tile) => {
      const { dim, level, tx, tz } = tile ?? {};
      if (!Number.isInteger(tx) || !Number.isInteger(tz)) return null;
      const place = (await open(mapId))?.places.get(placeKey(dim, level, tx, tz));
      if (!place) return null;
      const [part, offset, length] = place;
      const bytes = await store.readPiece(mapId, part, offset, length);
      if (bytes?.length === length) return bytes;
      forget(mapId); // faltan archivos: la próxima vez, index() dice que no está completo
      return null;
    },

    link: (worldId, mapId) =>
      exclusive(async () => {
        const { worlds } = repos();
        if (!worlds.exists(worldId)) throw new Error(t('No existe ese mundo'));
        if (mapId === null) return worlds.setRealMap(worldId, null);
        const map = await open(mapId);
        if (!map) throw new Error(t('Ese mapa real ya no está en este dispositivo. Vuelve a leer la copia.'));
        return worlds.setRealMap(worldId, referenceOf(map.index, map.sizeBytes), { isCustomMap: map.index.custom ?? undefined });
      }),

    discard: (mapId) =>
      exclusive(async () => {
        if (isRealMapId(mapId)) await removeUnused(mapId);
      }),

    /** Borra los mapas que ningún mundo usa desde hace más de 30 días, y anota los que se dejaron de usar. */
    async cleanUp() {
      const stored = await store.list();
      const at = now().getTime();
      const since = await exclusive(async () => {
        const { meta, worlds } = repos();
        const used = worlds.realMapIds();
        const before = parseUnused(meta.get(UNUSED_MAPS_KEY));
        const next = Object.fromEntries(stored.filter((id) => !used.has(id)).map((id) => [id, Math.min(Number(before[id]) || at, at)]));
        const text = Object.keys(next).length ? JSON.stringify(next) : null;
        if (text !== meta.get(UNUSED_MAPS_KEY)) meta.set(UNUSED_MAPS_KEY, text);
        return next;
      });
      for (const [id, from] of Object.entries(since)) if (at - from > UNUSED_MS) await exclusive(() => removeUnused(id));
    },
  };
}
