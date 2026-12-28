// Mover el mapa contando lo que tapa el panel de detalle (MapSheet). El panel de al lado
// ('wide' y 'drawer') no tapa nada: el mapa se hace más angosto.

import { useMemo, useRef } from 'react';
import { SHEET_HALF_SHOWN } from './MapSheet.jsx';

/**
 * @param {import('react').RefObject<any>} mapRef   MapView
 * @param {import('react').RefObject<HTMLElement|null>} bodyRef
 * @param {import('./layout.js').MapLayout} layout
 */
export function useMapCamera(mapRef, bodyRef, layout) {
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  return useMemo(() => {
    // El mapa se mide otra vez al final del cuadro en que se abre el panel de al lado: se espera al que
    // sigue. Si antes de eso se pide otro movimiento, solo cuenta el último: los dos juntos dejarían la
    // vista en otro lado.
    let pending = 0;
    const cancel = () => cancelAnimationFrame(pending);
    const afterResize = (fn) => {
      cancel();
      pending = requestAnimationFrame(() => {
        pending = requestAnimationFrame(fn);
      });
    };
    const coverBottom = () => (layoutRef.current === 'sheet' ? (bodyRef.current?.clientHeight ?? 0) * SHEET_HALF_SHOWN : 0);
    return {
      centerOn: (x, z, bpp) => {
        cancel();
        mapRef.current?.centerOn(x, z, bpp);
      },
      /** Muestra todos los puntos, arriba de lo que tapa el panel a media pantalla (o de `opts.coverBottom`). */
      fit: (points, opts = {}) => afterResize(() => mapRef.current?.fit(points, { coverBottom: coverBottom(), ...opts })),
      /** Mueve el mapa solo si el punto quedó fuera o debajo del panel. */
      reveal: (x, z) => afterResize(() => mapRef.current?.reveal(x, z, coverBottom())),
      setView: (view) => {
        cancel();
        mapRef.current?.setView(view);
      },
      getView: () => mapRef.current?.getView() ?? null,
    };
  }, [mapRef, bodyRef]);
}
