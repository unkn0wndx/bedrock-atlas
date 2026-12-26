// i18n: archivo sin textos
// El enlace con el que se abrió la versión web (core/share/link.mjs). En las demás plataformas no hay
// dirección que leer: ahí `enabled` es false.

import { useCallback, useEffect, useState } from 'react';
import { readShareLink } from '../../../core/share/link.mjs';

/** @returns {[import('../../../core/share/link.mjs').SharedMap|'broken'|null, () => void]} lo que trae, y soltarlo */
export function useSharedLink(enabled) {
  const [shared, setShared] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const read = () => {
      const found = readShareLink(window.location.hash);
      if (!found) return;
      // Ya se leyó: al recargar no se pregunta otra vez, y la semilla no se queda en el historial.
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      setShared(found);
    };
    read();
    window.addEventListener('hashchange', read); // un enlace abierto en la pestaña que ya tenía la app
    return () => window.removeEventListener('hashchange', read);
  }, [enabled]);
  return [shared, useCallback(() => setShared(null), [])];
}
