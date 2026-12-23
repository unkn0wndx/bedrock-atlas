// Lo anotado en una guía, por mundo y en este equipo (core/guides/memory.mjs).

import { useCallback, useState } from 'react';
import { GUIDES_KEY, NO_WORLD, guideData, parseGuides, rememberGuide } from '../../../../../core/guides/memory.mjs';
import { readStorage, writeStorage } from '../../map/storage.js';

const readAll = () => parseGuides(readStorage(GUIDES_KEY));

/**
 * @template T
 * @param {string|null|undefined} worldId  null: sin un mundo abierto
 * @param {import('../../../../../core/guides/registry.mjs').GuideId} guideId
 * @param {(saved: unknown) => T} clean  revisa lo guardado; con null da el estado inicial
 * @returns {[T, (change: T | ((prev: T) => T)) => void]}  como useState, y lo guarda
 */
export function useGuideMemory(worldId, guideId, clean) {
  const world = worldId ?? NO_WORLD;
  const [data, setData] = useState(() => clean(guideData(readAll(), world, guideId)));
  const change = useCallback(
    (next) =>
      setData((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        writeStorage(GUIDES_KEY, JSON.stringify(rememberGuide(readAll(), world, guideId, value, Date.now())));
        return value;
      }),
    [world, guideId],
  );
  return [data, change];
}
