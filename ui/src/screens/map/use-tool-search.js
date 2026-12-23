// La búsqueda por partes de una herramienta ("Lo más cercano"): va pidiendo anillos al motor
// (ui/src/map/nearest-search.mjs) mientras hagan falta, uno a la vez y detrás de lo que el mapa
// necesita para dibujarse. Se para al cancelar, al cambiar lo que se busca y al cerrar.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { advance, requestKey, startSearch } from '../../map/nearest-search.mjs';

/** Después de las estructuras y el spawn del mapa (-100 o menos), antes de los cuadros de biomas. */
const PRIORITY = -50;
const PREFIX = 'near|';
const NONE = new Set();
let seq = 0;

/**
 * @param {import('../../map/engine-client.mjs').EngineClient|null} client
 * @param {import('../../map/nearest-search.mjs').SearchRequest|null} request
 * @param {(search: import('../../map/nearest-search.mjs').NearestSearch) => boolean} more
 *   si hace falta otro anillo con lo encontrado hasta ahora
 */
export function useToolSearch(client, request, more) {
  const key = requestKey(request);
  const [state, setState] = useState({ key: null, search: null, stopped: false, error: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fresh = useMemo(() => (request ? startSearch(request) : null), [key]);
  const mine = state.key === key;
  const search = mine ? state.search : fresh;
  const stopped = mine && state.stopped;
  const error = mine ? state.error : null;
  const running = Boolean(client && search && !search.done && !stopped && !error && more(search));

  useEffect(() => {
    if (!running) return undefined;
    let live = true;
    const call = (op, args) => (live ? client.call(op, args, { priority: PRIORITY, key: `${PREFIX}${++seq}` }) : Promise.resolve(null));
    advance(search, call).then(
      (next) => live && next && setState({ key, search: next, stopped: false, error: null }),
      (err) => live && setState({ key, search, stopped: false, error: String(err?.message ?? err) }),
    );
    return () => {
      live = false;
      client.retain(PREFIX, NONE);
    };
  }, [client, key, search, running]);

  const stop = useCallback(() => setState({ key, search, stopped: true, error: null }), [key, search]);
  const resume = useCallback(() => setState({ key, search, stopped: false, error: null }), [key, search]);
  return { search, running, stopped, error, stop, resume };
}
