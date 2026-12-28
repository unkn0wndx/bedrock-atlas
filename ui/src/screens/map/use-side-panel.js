// El panel de al lado del mapa en una ventana grande ('wide' en layout.js): se puede esconder para
// que el mapa llegue hasta la orilla. Se recuerda en este equipo cómo lo dejaste. Escondido, se abre
// solo mientras tengas algo elegido o una herramienta abierta. En una ventana chica no aplica: ahí
// manda MapSheet.jsx.

import { useCallback, useEffect, useState } from 'react';
import { readStorage, writeStorage } from './storage.js';

const PANEL_KEY = 'atlas.map.panel';

/**
 * @param {import('./layout.js').MapLayout} layout
 * @param {string|null} showing  lo que el panel muestra (lo elegido o la herramienta), o null
 * @returns {{ open: boolean, passing: boolean, toggle: () => void, show: () => void }}
 *   passing: está abierto solo por lo que muestra. show: abrirlo, y que se quede abierto.
 */
export function useSidePanel(layout, showing) {
  const [kept, setKept] = useState(() => readStorage(PANEL_KEY) !== 'closed');
  const [open, setOpen] = useState(kept || Boolean(showing));
  const wide = layout === 'wide';

  useEffect(() => {
    setOpen(kept || Boolean(showing));
    // Solo cuando cambia lo que muestra: si lo escondes con algo elegido, se queda escondido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  const keep = useCallback((next) => {
    setOpen(next);
    setKept(next);
    writeStorage(PANEL_KEY, next ? 'open' : 'closed');
  }, []);
  const toggle = useCallback(() => keep(!open), [keep, open]);
  const show = useCallback(() => keep(true), [keep]);
  return { open: !wide || open, passing: wide && open && !kept, toggle, show };
}
