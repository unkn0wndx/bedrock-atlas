// Lo anotado en una guía, por mundo y en este equipo (core/guides/memory.mjs).

import { useCallback, useEffect, useState } from 'react';
import { GUIDES_KEY, NO_WORLD, guideData, parseGuides, rememberGuide } from '../../../../../core/guides/memory.mjs';
import { readStorage, writeStorage } from '../../map/storage.js';
import { isFresh, markUsed, openingState } from './opened-with.mjs';

const readAll = () => parseGuides(readStorage(GUIDES_KEY));

/**
 * @template T
 * @param {string|null|undefined} worldId  null: sin un mundo abierto
 * @param {import('../../../../../core/guides/registry.mjs').GuideId} guideId
 * @param {(saved: unknown) => T} clean  revisa lo guardado; con null da el estado inicial
 * @param {object|null} [params]  con qué se abrió la guía (GuideProps)
 * @param {(saved: T, params: object) => T} [openWith]  cómo cambia el estado con esos params; se usa
 *   solo la primera vez, y queda guardado
 * @returns {[T, (change: T | ((prev: T) => T)) => void]}  como useState, y lo guarda
 */
export function useGuideMemory(worldId, guideId, clean, params, openWith) {
  const world = worldId ?? NO_WORLD;
  const [data, setData] = useState(() => openingState(clean(guideData(readAll(), world, guideId)), params, openWith));
  const change = useCallback(
    (next) =>
      setData((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        writeStorage(GUIDES_KEY, JSON.stringify(rememberGuide(readAll(), world, guideId, value, Date.now())));
        return value;
      }),
    [world, guideId],
  );
  useEffect(() => {
    if (openWith && isFresh(params)) change((prev) => prev); // lo que trajo el enlace queda guardado
    markUsed(params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  return [data, change];
}
