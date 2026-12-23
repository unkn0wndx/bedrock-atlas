import { useEffect, useState } from 'react';

/**
 * Marcadores del mundo, pedidos a `window.atlas.markers.list(worldId)`.
 * Si `window.atlas` no existe (navegador sin la app) o la llamada falla, devuelve una lista vacía.
 * @param {string} worldId
 * @param {number} [dataVersion] si sube, se vuelven a pedir (una sincronización trajo cambios)
 * @returns {{ markers: import('../../../../core/api/contract.mjs').Marker[], loaded: boolean }}
 */
export function useWorldMarkers(worldId, dataVersion = 0) {
  const [state, setState] = useState({ worldId: null, markers: [] });

  useEffect(() => {
    let cancelled = false;
    const api = globalThis.atlas?.markers;
    Promise.resolve()
      .then(() => (typeof api?.list === 'function' ? api.list(worldId) : []))
      .then(
        (markers) => (Array.isArray(markers) ? markers : []),
        () => [],
      )
      .then((markers) => {
        if (!cancelled) setState({ worldId, markers });
      });
    return () => {
      cancelled = true;
    };
  }, [worldId, dataVersion]);

  return state.worldId === worldId ? { markers: state.markers, loaded: true } : { markers: [], loaded: false };
}
