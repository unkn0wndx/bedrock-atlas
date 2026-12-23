// Diseño de teléfono: mapa a pantalla completa, panel de detalle abajo y barra de
// navegación abajo. Lo decide el tamaño de la pantalla, no la plataforma, así que también
// se ve en una ventana de navegador angosta. La ventana de escritorio nunca llega a esto
// (mide al menos 720 × 520).
//
// La misma condición está en ui/src/styles/app.css y ui/src/screens/map/map.css: si
// cambia aquí, cámbiala allá.

import { useEffect, useState } from 'react';

export const PHONE_QUERY = '(max-width: 599px), (pointer: coarse) and (max-height: 499px)';

function matches() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches;
}

/** true mientras la pantalla tenga el diseño de teléfono. */
export function usePhoneLayout() {
  const [phone, setPhone] = useState(matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return phone;
}
