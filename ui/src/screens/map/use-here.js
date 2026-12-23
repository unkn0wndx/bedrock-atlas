// "Tú" en el mapa y a dónde ibas, por mundo y en este equipo (ui/src/map/here-memory.mjs).

import { useCallback, useState } from 'react';
import { HERE_KEY, parseHere, rememberHere } from '../../map/here-memory.mjs';
import { readStorage, writeStorage } from './storage.js';

const NOWHERE = { me: null, dest: null };

/**
 * @param {string} worldId
 * @returns {[{ me: import('../../map/map-tools.mjs').Place|null, dest: import('../../map/map-tools.mjs').Destination|null }, (here: object) => void]}
 */
export function useHere(worldId) {
  const [here, setHere] = useState(() => parseHere(readStorage(HERE_KEY))[worldId] ?? NOWHERE);
  const remember = useCallback(
    ({ me, dest }) => {
      setHere({ me, dest });
      writeStorage(HERE_KEY, JSON.stringify(rememberHere(parseHere(readStorage(HERE_KEY)), worldId, { me, dest }, Date.now())));
    },
    [worldId],
  );
  return [here, remember];
}
