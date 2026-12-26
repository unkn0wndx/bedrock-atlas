// i18n: archivo sin textos
// La ruta que armaste, por mundo y dimensión, en este equipo (ui/src/map/route-memory.mjs).

import { useCallback } from 'react';
import { ROUTE_KEY, parseRoutes, rememberRoute } from '../../map/route-memory.mjs';
import { readStorage, writeStorage } from './storage.js';

/**
 * @param {string} worldKey  mundo, generación y semilla
 * @returns {{ routeOf: (dim: string) => { stops: object[], back: boolean }|undefined, keepRoute: (dim: string, route: object) => void }}
 */
export function useRoute(worldKey) {
  const routeOf = useCallback((dim) => parseRoutes(readStorage(ROUTE_KEY))[`${worldKey}|${dim}`], [worldKey]);
  const keepRoute = useCallback(
    (dim, { stops, back }) => writeStorage(ROUTE_KEY, JSON.stringify(rememberRoute(parseRoutes(readStorage(ROUTE_KEY)), `${worldKey}|${dim}`, { stops, back }, Date.now()))),
    [worldKey],
  );
  return { routeOf, keepRoute };
}
