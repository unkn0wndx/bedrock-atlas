// Cómo se acomoda el detalle según el tamaño de la ventana:
// - 'wide': al lado del mapa (ventana de más de 900 px de ancho).
// - 'sheet': panel que sube desde abajo (teléfono parado, o ventana angosta y alta).
// - 'drawer': panel que se abre al lado, con una barra abajo para abrirlo (ventana chica de
//   escritorio y teléfono acostado: hay poco alto, así que el panel no puede ir abajo).
//
// Las mismas condiciones están en map.css: si cambian aquí, cámbialas allá (layout.test.mjs lo
// revisa). La navegación de la app va aparte: es
// PHONE_QUERY en ui/src/components/phone.js.

import { useEffect, useState } from 'react';

export const SHEET_QUERY = '(max-width: 599px), (max-width: 900px) and (min-height: 720.02px)';
export const DRAWER_QUERY = '(min-width: 600px) and (max-width: 900px) and (max-height: 720px), (min-width: 600px) and (pointer: coarse) and (max-height: 499px)';

/**
 * Parte del alto del mapa que tapa el panel de abajo a media pantalla. En los estilos es `--sheet-half`, y los
 * botones del mapa y la leyenda suben eso mismo.
 */
export const SHEET_HALF_SHOWN = 0.45;

/** @typedef {'wide'|'sheet'|'drawer'} MapLayout */

/** @returns {MapLayout} */
function current() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'wide';
  if (window.matchMedia(DRAWER_QUERY).matches) return 'drawer';
  return window.matchMedia(SHEET_QUERY).matches ? 'sheet' : 'wide';
}

/** @returns {MapLayout} */
export function useMapLayout() {
  const [layout, setLayout] = useState(current);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const queries = [window.matchMedia(SHEET_QUERY), window.matchMedia(DRAWER_QUERY)];
    const onChange = () => setLayout(current());
    onChange();
    queries.forEach((q) => q.addEventListener('change', onChange));
    return () => queries.forEach((q) => q.removeEventListener('change', onChange));
  }, []);
  return layout;
}
