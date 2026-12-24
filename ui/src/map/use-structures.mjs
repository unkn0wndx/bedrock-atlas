// Hooks que piden datos al motor (en el worker) para la pantalla del mapa.

import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_STRUCTURE_TILES, structureTileSize, structureTilesForRect } from './view.mjs';

/**
 * Estructuras predichas del área, pedidas por cuadros (structureTileSize) y guardadas en `cache` por
 * (generación, seed, dimensión, tipo, cuadro).
 * @param {import('./engine-client.mjs').EngineClient|null} client
 * @param {{ seed: string, genVersion: string }|null} world
 * @param {string} dim
 * @param {Set<string>} types
 * @param {import('./view.mjs').Rect|null} rect
 * @param {number} bpp  bloques por pixel: decide el tamaño de los cuadros
 * @param {import('./tile-cache.mjs').LruCache|null} cache
 * @param {(err: Error, retry: () => void) => void} [onError]  no se pudieron calcular; `retry` las pide otra vez
 * @returns {{ type: string, x: number, z: number, ship?: true }[]}  ship: una ciudad del End con barco
 */
export function useStructurePredictions(client, world, dim, types, rect, bpp, cache, onError) {
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  const worldKey = world ? `${world.genVersion}|${world.seed}` : '';
  const typeList = useMemo(() => [...types].sort(), [types]);
  const typesKey = typeList.join(',');
  const size = structureTileSize(bpp);
  const tiles = useMemo(() => {
    if (!rect) return [];
    const list = structureTilesForRect(rect, size);
    return list.length > MAX_STRUCTURE_TILES ? [] : list;
  }, [rect, size]);
  const tilesKey = `${size}:${tiles.map((t) => `${t.sx},${t.sz}`).join(';')}`;
  const placeKey = `${worldKey}|${dim}`;
  const cacheKey = (type, t) => `${placeKey}|${type}|${size}|${t.sx}|${t.sz}`;
  /** Lo último que se vio, para no quedarse sin íconos mientras llegan los cuadros de otro tamaño. */
  const shownRef = useRef({ placeKey: '', list: [] });

  useEffect(() => {
    if (!client || !cache || !worldKey || !tiles.length || !typeList.length) return;
    const worldArg = { seed: world.seed, genVersion: world.genVersion };
    for (const t of tiles) {
      const missing = typeList.filter((type) => !cache.has(cacheKey(type, t)));
      if (!missing.length) continue;
      const rectArg = { x0: t.x0, z0: t.z0, x1: t.x1, z1: t.z1 };
      client
        .call('structures', { world: worldArg, dim, types: missing, rect: rectArg, ships: missing.includes('end_city') }, {
          priority: -100,
          key: `s|${placeKey}|${size}|${t.sx}|${t.sz}|${missing.join(',')}`,
        })
        .then((res) => {
          if (!res) return;
          for (const type of missing) cache.set(cacheKey(type, t), res[type] ?? []);
          setVersion((v) => v + 1);
        })
        .catch((err) => {
          // Si el motor no arrancó, ya lo avisa client.onFailure.
          if (!client.failure) onError?.(err, () => setAttempt((n) => n + 1));
        });
    }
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
    if (!arrived && tiles.length && last.placeKey === placeKey) return last.list.filter((p) => types.has(p.type));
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
