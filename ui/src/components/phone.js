// Diseño de teléfono: mapa a pantalla completa, panel de detalle abajo y barra de
// navegación abajo. Lo decide el tamaño de la pantalla, no la plataforma, así que también
// se ve en una ventana de navegador angosta. La ventana de escritorio nunca llega a esto
// (mide al menos 720 × 520).
//
// La misma condición está en ui/src/styles/app.css y ui/src/screens/map/map.css: si
// cambia aquí, cámbiala allá.

import { useEffect, useState } from 'react';

export const PHONE_QUERY = '(max-width: 599px), (pointer: coarse) and (max-height: 499px)';

/** Más angosta que esto, la barra lateral ya va encogida o arriba (app.css): no hay nada que encoger. */
const WIDE_QUERY = '(min-width: 900.02px)';

function matches(media) {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(media).matches;
}

function useMedia(media) {
  const [match, setMatch] = useState(() => matches(media));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(media);
    const onChange = () => setMatch(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [media]);
  return match;
}

/** true mientras la pantalla tenga el diseño de teléfono. */
export const usePhoneLayout = () => useMedia(PHONE_QUERY);

/** true si la barra lateral va completa y se puede encoger. */
export function useFullSidebar() {
  const wide = useMedia(WIDE_QUERY);
  return !usePhoneLayout() && wide;
}
