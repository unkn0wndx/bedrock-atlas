// La leyenda de abajo del mapa: plegada es un renglón (bioma, coordenadas y escala); desplegada, también los
// estados. Se recuerda en este equipo cómo la dejaste.

import { useCallback, useState } from 'react';
import { readStorage, writeStorage } from './storage.js';

const LEGEND_KEY = 'atlas.map.legend';

/** @returns {[boolean, () => void]} */
export function useLegend() {
  const [open, setOpen] = useState(() => readStorage(LEGEND_KEY) === 'open');
  const toggle = useCallback(() => {
    writeStorage(LEGEND_KEY, open ? 'closed' : 'open');
    setOpen(!open);
  }, [open]);
  return [open, toggle];
}
