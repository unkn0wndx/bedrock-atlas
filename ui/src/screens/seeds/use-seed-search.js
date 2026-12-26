// i18n: archivo sin textos
// Corre la búsqueda de semillas (ui/src/map/seed-search.mjs) en todos los workers del mapa, que aquí no se
// está viendo. Se para al salir de la pantalla; lo encontrado se queda mientras la app está abierta.

import { useCallback, useEffect, useRef, useState } from 'react';
import { closestFirst, searchSeeds } from '../../map/seed-search.mjs';
import { mapEngine } from '../../map/shared-engines.js';

/** Cada cuánto se actualiza la pantalla, en milisegundos. */
const REFRESH_MS = 200;
const EMPTY = Object.freeze({ query: null, found: [], checked: 0, end: null, error: null });

/** Lo último que se buscó: sigue ahí al volver de ver un mapa. */
let kept = EMPTY;

/**
 * @returns {{ query: object|null, found: import('../../map/seed-scan.mjs').FoundSeed[], checked: number,
 *   end: 'found'|'time'|'stopped'|null, error: string|null, running: boolean,
 *   start: (query: import('../../map/seed-search.mjs').SeedQuery) => void, more: () => void, stop: () => void }}
 *   query: con lo que se buscó lo que se ve. more: sigue con lo mismo.
 */
export function useSeedSearch() {
  const [state, setState] = useState(kept);
  const [running, setRunning] = useState(false);
  const runRef = useRef(null);

  const show = useCallback((next) => {
    kept = next;
    setState(next);
  }, []);
  const stop = useCallback(() => {
    if (runRef.current) runRef.current.live = false;
  }, []);
  useEffect(() => stop, [stop]);

  const run = useCallback(
    async (query, from) => {
      stop();
      const mine = { live: true };
      runRef.current = mine;
      let { found, checked } = from;
      show({ ...EMPTY, query, found, checked });
      setRunning(true);
      const { value, release } = mapEngine.acquire();
      const { client } = value;
      const timer = setInterval(() => mine.live && show({ ...EMPTY, query, found, checked }), REFRESH_MS);
      let end = null;
      let error = null;
      try {
        end = await searchSeeds(query, {
          call: (op, args) => client.call(op, args),
          lanes: client.slots.length,
          live: () => mine.live,
          onProgress: (step) => {
            checked += step.checked;
            if (step.found.length) found = closestFirst([...found, ...step.found]);
          },
        });
      } catch (err) {
        error = String(err?.message ?? err);
      } finally {
        clearInterval(timer);
        release();
      }
      if (runRef.current !== mine) return; // ya empezó otra
      show({ query, found, checked, end, error });
      setRunning(false);
    },
    [show, stop],
  );

  const start = useCallback((query) => run(query, EMPTY), [run]);
  const more = useCallback(() => state.query && run(state.query, state), [run, state]);
  return { ...state, running, start, more, stop };
}
