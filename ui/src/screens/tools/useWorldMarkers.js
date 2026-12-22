import { useEffect, useState } from 'react';

/**
 * Marcadores del mundo, pedidos a `window.atlas.markers.list(worldId)`.
 * Si `window.atlas` no existe (navegador sin la app) o la llamada falla, devuelve una lista vacía.
 * @param {string} worldId
 * @returns {{ markers: import('../../../../core/api/contract.mjs').Marker[], loaded: boolean }}
 */
export function useWorldMarkers(worldId) {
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
  }, [worldId]);

  return state.worldId === worldId ? { markers: state.markers, loaded: true } : { markers: [], loaded: false };
}
