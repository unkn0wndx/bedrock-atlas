// "Tú" en el mapa y a dónde ibas, por mundo y en este equipo (ui/src/map/here-memory.mjs).
// La ventana compañera (ui/src/companion/) lee y escribe lo mismo: lo que cambia una se ve al
// instante en la otra, con el evento `storage`.

import { useCallback, useEffect, useRef, useState } from 'react';
import { HERE_KEY, parseHere, rememberHere } from '../../map/here-memory.mjs';
import { readStorage, writeStorage } from './storage.js';

const NOWHERE = { me: null, dest: null };
const readHere = (worldId) => parseHere(readStorage(HERE_KEY))[worldId] ?? NOWHERE;

/**
 * @typedef {{ me: import('../../map/here-memory.mjs').Here|null, dest: import('../../map/map-tools.mjs').Destination|null }} HereNow
 *
 * @param {string} worldId
 * @returns {[HereNow, (here: HereNow) => void, { current: ((here: HereNow) => void)|null }]}
 *   El tercero es para quien tenga su propia copia, como la herramienta abierta: ahí se pone qué
 *   hacer cuando otra ventana la cambia. Sin eso no se toma lo de la otra, porque la copia vieja la
 *   volvería a escribir encima.
 */
export function useHere(worldId) {
  const [here, setHere] = useState(() => readHere(worldId));
  const onElsewhere = useRef(null);

  useEffect(() => {
    const onStorage = ({ key }) => {
      if ((key !== HERE_KEY && key !== null) || !onElsewhere.current) return;
      const next = readHere(worldId);
      setHere(next);
      onElsewhere.current(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [worldId]);

  const remember = useCallback(
    ({ me, dest }) => {
      setHere({ me, dest });
      writeStorage(HERE_KEY, JSON.stringify(rememberHere(parseHere(readStorage(HERE_KEY)), worldId, { me, dest }, Date.now())));
    },
    [worldId],
  );
  return [here, remember, onElsewhere];
}
