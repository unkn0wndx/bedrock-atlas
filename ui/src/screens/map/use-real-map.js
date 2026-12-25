// El mapa real del mundo abierto (ADR 0031): si tiene, si sus datos están en este dispositivo y su índice.

import { useEffect, useState } from 'react';
import { realMapIndex } from '../../map/real-index.js';

/**
 * @typedef {'none'|'loading'|'missing'|'ready'|'error'} RealMapStatus
 *   missing: sus datos no están completos aquí; pueden llegar con la sincronización
 * @typedef {{ status: RealMapStatus, index: import('../../../../core/api/contract.mjs').RealMapIndex|null, error: string|null }} RealMapState
 */

const NONE = Object.freeze({ status: 'none', index: null, error: null });
const LOADING = Object.freeze({ status: 'loading', index: null, error: null });

/**
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @param {number} dataVersion  al subir se vuelve a preguntar, si faltaba
 * @returns {RealMapState}
 */
export function useRealMap(world, dataVersion) {
  const mapId = world.realMap?.id ?? null;
  const [asked, setAsked] = useState({ mapId: null, state: LOADING });
  const ready = asked.mapId === mapId && asked.state.status === 'ready';
  useEffect(() => {
    if (!mapId || ready) return undefined;
    let alive = true;
    const got = (state) => alive && setAsked({ mapId, state });
    realMapIndex(mapId).then(
      (index) => got({ status: index ? 'ready' : 'missing', index, error: null }),
      (err) => got({ status: 'error', index: null, error: String(err?.message ?? err) }),
    );
    return () => {
      alive = false;
    };
  }, [mapId, ready, dataVersion]);
  if (!mapId) return NONE;
  return asked.mapId === mapId ? asked.state : LOADING;
}
