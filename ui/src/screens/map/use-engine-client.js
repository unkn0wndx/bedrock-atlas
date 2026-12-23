import { useEffect, useState } from 'react';
import { createEngineClient } from '../../map/engine-client.mjs';
import { createTileStore } from '../../map/MapView.jsx';

/** Motor en workers y caché de cuadros, compartidos entre mundos mientras la pantalla esté abierta. */
export function useEngineClient(enabled) {
  const [state, setState] = useState({ client: null, tileStore: null, error: null });
  useEffect(() => {
    if (!enabled) return undefined;
    const client = createEngineClient();
    const tileStore = createTileStore();
    setState({ client, tileStore, error: null });
    const off = client.onFailure((error) => setState((s) => (s.client === client ? { ...s, error } : s)));
    client
      .call('info', {}, { priority: -1000 })
      .catch((error) => setState((s) => (s.client === client ? { ...s, error } : s)));
    return () => {
      off();
      client.dispose();
      tileStore.clear();
    };
  }, [enabled]);
  return state;
}
