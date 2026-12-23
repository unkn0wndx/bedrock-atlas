// Mover el mapa contando lo que tapa el panel de detalle (MapSheet). El panel de al lado
// ('wide' y 'drawer') no tapa nada: el mapa se hace más angosto.

import { useMemo, useRef } from 'react';
import { SHEET_HALF_SHOWN } from './MapSheet.jsx';

/** Lo que tarda el mapa en medirse otra vez cuando se abre el panel de al lado: dos cuadros. */
const afterResize = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

/**
 * @param {import('react').RefObject<any>} mapRef   MapView
 * @param {import('react').RefObject<HTMLElement|null>} bodyRef
 * @param {import('./layout.js').MapLayout} layout
 */
export function useMapCamera(mapRef, bodyRef, layout) {
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  return useMemo(() => {
    const coverBottom = () => (layoutRef.current === 'sheet' ? (bodyRef.current?.clientHeight ?? 0) * SHEET_HALF_SHOWN : 0);
    return {
      centerOn: (x, z, bpp) => mapRef.current?.centerOn(x, z, bpp),
      /** Muestra todos los puntos, arriba de lo que tapa el panel a media pantalla. */
      fit: (points, opts = {}) => afterResize(() => mapRef.current?.fit(points, { ...opts, coverBottom: coverBottom() })),
      /** Mueve el mapa solo si el punto quedó fuera o debajo del panel. */
      reveal: (x, z) => afterResize(() => mapRef.current?.reveal(x, z, coverBottom())),
      setView: (view) => mapRef.current?.setView(view),
      getView: () => mapRef.current?.getView() ?? null,
    };
  }, [mapRef, bodyRef]);
}
