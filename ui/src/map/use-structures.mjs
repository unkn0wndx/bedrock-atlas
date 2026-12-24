// Hooks que piden datos al motor (en el worker) para la pantalla del mapa.

import { useEffect, useMemo, useState } from 'react';
import { structureTilesForRect } from './view.mjs';

/**
 * Más cuadros de estructuras que esto en pantalla y no se piden (vista demasiado alejada). Una
 * pantalla 4K completa ocupa hasta 198 a 8 bloques por pixel, lo más alejado en que se predicen.
 */
const MAX_STRUCTURE_TILES = 200;

/**
 * Estructuras predichas del área, pedidas por cuadros de STRUCTURE_TILE bloques y
 * guardadas en `cache` por (generación, seed, dimensión, tipo, cuadro).
 * @param {import('./engine-client.mjs').EngineClient|null} client
 * @param {{ seed: string, genVersion: string }|null} world
 * @param {string} dim
 * @param {Set<string>} types
 * @param {import('./view.mjs').Rect|null} rect
 * @param {import('./tile-cache.mjs').LruCache|null} cache
 * @param {(err: Error, retry: () => void) => void} [onError]  no se pudieron calcular; `retry` las pide otra vez
 * @returns {{ type: string, x: number, z: number, ship?: true }[]}  ship: una ciudad del End con barco
 */
export function useStructurePredictions(client, world, dim, types, rect, cache, onError) {
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  const worldKey = world ? `${world.genVersion}|${world.seed}` : '';
  const typeList = useMemo(() => [...types].sort(), [types]);
  const typesKey = typeList.join(',');
  const tiles = useMemo(() => {
    if (!rect) return [];
    const list = structureTilesForRect(rect);
    return list.length > MAX_STRUCTURE_TILES ? [] : list;
  }, [rect]);
  const tilesKey = tiles.map((t) => `${t.sx},${t.sz}`).join(';');

  useEffect(() => {
    if (!client || !cache || !worldKey || !tiles.length || !typeList.length) return;
    const worldArg = { seed: world.seed, genVersion: world.genVersion };
    for (const t of tiles) {
      const missing = typeList.filter((type) => !cache.has(`${worldKey}|${dim}|${type}|${t.sx}|${t.sz}`));
      if (!missing.length) continue;
      const rectArg = { x0: t.x0, z0: t.z0, x1: t.x1, z1: t.z1 };
      client
        .call('structures', { world: worldArg, dim, types: missing, rect: rectArg, ships: missing.includes('end_city') }, {
          priority: -100,
          key: `s|${worldKey}|${dim}|${t.sx}|${t.sz}|${missing.join(',')}`,
        })
        .then((res) => {
          if (!res) return;
          for (const type of missing) cache.set(`${worldKey}|${dim}|${type}|${t.sx}|${t.sz}`, res[type] ?? []);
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
    for (const t of tiles) {
      for (const type of typeList) {
        const list = cache.get(`${worldKey}|${dim}|${type}|${t.sx}|${t.sz}`);
        if (list) for (const p of list) out.push({ type, ...p });
      }
    }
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
