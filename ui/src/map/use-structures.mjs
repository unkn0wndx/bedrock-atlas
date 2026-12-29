// Hooks que piden datos al motor (en el worker) para la pantalla del mapa.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isSlowType } from './structure-density.mjs';
import { MAX_SLOW_TILES, MAX_STRUCTURE_TILES, SLOW_TILE, structureTileSize, structureTilesForRect } from './view.mjs';

/** Los comunes van antes que los biomas, que empiezan en 0; los lentos, después de todo lo que se ve. */
const PRIORITY = -100;
const SLOW_PRIORITY = 500;
/** Los cuadros lentos llegan de a uno: el mapa se vuelve a dibujar cuando mucho cada tanto. */
const SLOW_SHOW_MS = 200;
const NONE = new Set();

/**
 * Estructuras predichas del área, pedidas por cuadros y guardadas en `cache` por (generación, seed,
 * dimensión, tipo, cuadro). Los tipos lentos (isSlowType) van aparte: en cuadros chicos, del centro
 * hacia afuera, y los que ya no se ven se dejan de pedir.
 * @param {import('./engine-client.mjs').EngineClient|null} client
 * @param {{ seed: string, genVersion: string }|null} world
 * @param {string} dim
 * @param {Set<string>} types
 * @param {import('./view.mjs').Rect|null} rect
 * @param {number} bpp  bloques por pixel: decide el tamaño de los cuadros
 * @param {import('./tile-cache.mjs').LruCache|null} cache
 * @param {(err: Error, retry: () => void) => void} [onError]  no se pudieron calcular; `retry` las pide otra vez
 * @returns {{ type: string, x: number, z: number, ship?: true, mob?: 'zombie'|'skeleton'|'spider' }[]}
 *   ship: una ciudad del End con barco. mob: de qué monstruo es una mazmorra
 */
export function useStructurePredictions(client, world, dim, types, rect, bpp, cache, onError) {
  const [quick, slow] = useMemo(() => [[...types].filter((type) => !isSlowType(type)), [...types].filter(isSlowType)], [types]);
  const most = useTiles(client, world, dim, quick, rect, structureTileSize(bpp), cache, onError, false);
  const rest = useTiles(client, world, dim, slow, rect, SLOW_TILE, cache, onError, true);
  return useMemo(() => (rest.length ? [...most, ...rest] : most), [most, rest]);
}

function useTiles(client, world, dim, types, rect, size, cache, onError, slow) {
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  const worldKey = world ? `${world.genVersion}|${world.seed}` : '';
  const typeList = useMemo(() => [...types].sort(), [types]);
  const id = useId();
  /** Lo lento se quita de la cola, y cada mapa solo quita lo suyo. */
  const prefix = slow ? `lento|${id}|` : 's|';
  const typesKey = typeList.join(',');
  const tiles = useMemo(() => {
    if (!rect) return [];
    const list = structureTilesForRect(rect, size);
    return list.length > (slow ? MAX_SLOW_TILES : MAX_STRUCTURE_TILES) ? [] : list;
  }, [rect, size, slow]);
  const tilesKey = `${size}:${tiles.map((t) => `${t.sx},${t.sz}`).join(';')}`;
  const placeKey = `${worldKey}|${dim}`;
  const cacheKey = (type, t) => `${placeKey}|${type}|${size}|${t.sx}|${t.sz}`;
  /** Lo último que se vio, para no quedarse sin íconos mientras llegan los cuadros de otro tamaño. */
  const shownRef = useRef({ placeKey: '', list: [] });

  // Lo lento que llega junto se dibuja junto.
  const timerRef = useRef(0);
  const show = () => {
    if (!slow) setVersion((v) => v + 1);
    else
      timerRef.current ||= window.setTimeout(() => {
        timerRef.current = 0;
        setVersion((v) => v + 1);
      }, SLOW_SHOW_MS);
  };
  useEffect(() => {
    if (!slow || !client) return undefined;
    return () => {
      client.retain(prefix, NONE);
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    };
  }, [client, slow, prefix]);

  useEffect(() => {
    const asked = new Set();
    const keepAsked = () => {
      if (slow) client?.retain(prefix, asked);
    };
    if (!client || !cache || !worldKey || !tiles.length || !typeList.length) {
      keepAsked();
      return;
    }
    const worldArg = { seed: world.seed, genVersion: world.genVersion };
    const far = (t) => Math.hypot(t.x0 + t.x1 - rect.x0 - rect.x1, t.z0 + t.z1 - rect.z0 - rect.z1);
    const order = slow ? [...tiles].sort((a, b) => far(a) - far(b)) : tiles;
    order.forEach((t, i) => {
      const missing = typeList.filter((type) => !cache.has(cacheKey(type, t)));
      if (!missing.length) return;
      const key = `${prefix}${placeKey}|${size}|${t.sx}|${t.sz}|${missing.join(',')}`;
      const priority = slow ? SLOW_PRIORITY + i : PRIORITY;
      asked.add(key);
      client.reprioritize(key, priority);
      const rectArg = { x0: t.x0, z0: t.z0, x1: t.x1, z1: t.z1 };
      client
        .call('structures', { world: worldArg, dim, types: missing, rect: rectArg, ships: missing.includes('end_city') }, {
          priority,
          key,
        })
        .then((res) => {
          if (!res) return;
          for (const type of missing) cache.set(cacheKey(type, t), res[type] ?? []);
          show();
        })
        .catch((err) => {
          // Si el motor no arrancó, ya lo avisa client.onFailure.
          if (!client.failure) onError?.(err, () => setAttempt((n) => n + 1));
        });
    });
    keepAsked();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, cache, worldKey, dim, typesKey, tilesKey, attempt]);

  return useMemo(() => {
    const out = [];
    if (!cache) return out;
    let arrived = false;
    for (const t of tiles) {
      for (const type of typeList) {
        const list = cache.get(cacheKey(type, t));
        if (!list) continue;
        arrived = true;
        for (const p of list) out.push({ type, ...p });
      }
    }
    const last = shownRef.current;
    if (!arrived && tiles.length && last.placeKey === placeKey) return last.list.filter((p) => typeList.includes(p.type));
    shownRef.current = { placeKey, list: out };
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, cache, worldKey, dim, typesKey, tilesKey]);
}

/**
 * Resultado de una llamada al motor que depende de unas llaves. Mientras llega el
 * nuevo se conserva el anterior (así las capas no parpadean al cambiar de dimensión).
 * @template T
 * @param {() => Promise<T>|null} fn
 * @param {any[]} deps
 * @returns {{ value: T|null, error: Error|null }}
 */
export function useEngineValue(fn, deps) {
  const [state, setState] = useState({ value: null, error: null });
  useEffect(() => {
    let alive = true;
    const p = fn();
    if (!p) return undefined;
    p.then(
      (value) => alive && setState({ value, error: null }),
      (error) => alive && setState({ value: null, error }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
