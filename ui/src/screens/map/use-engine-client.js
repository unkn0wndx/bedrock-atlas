import { useEffect, useState } from 'react';
import { mapEngine } from '../../map/shared-engines.js';

const NONE = { client: null, tileStore: null, realStore: null, structures: null, error: null };

/**
 * El motor del mapa en workers y sus cachés, compartidos entre mundos. Se guardan un rato después
 * de salir del mapa (shared-engines.js): al volver, lo ya calculado se ve de inmediato.
 */
export function useEngineClient(enabled) {
  const [state, setState] = useState(NONE);
  useEffect(() => {
    if (!enabled) return undefined;
    const { value, release } = mapEngine.acquire();
    const { client } = value;
    const onError = (error) => setState((s) => (s.client === client ? { ...s, error } : s));
    setState({ ...value, error: null });
    const off = client.onFailure(onError);
    client.call('info', {}, { priority: -1000 }).catch(onError);
    return () => {
      off();
      // Lo que esperaba turno era para una pantalla que ya no está.
      client.retain('t|', new Set());
      client.retain('h|', new Set());
      client.retain('s|', new Set());
      release();
    };
  }, [enabled]);
  return state;
}
