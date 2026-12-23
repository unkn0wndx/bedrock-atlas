// Cerrar un panel o menú de encima del mapa tocando afuera, sin que ese toque haga algo más
// en el mapa. Lo usan los filtros (StructureFilter.jsx) y el menú "Herramientas".

/** Un toque sobre el mapa mismo (pines incluidos), no sobre sus botones flotantes. */
export function pressIsOnMap(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('.map-section')) && !target.closest('[data-map-overlay]');
}

/**
 * El toque que cierra el panel no llega al mapa: así no quita la selección (eso pasa al soltar
 * sobre el mapa vacío) ni abre el pin que esté debajo (su clic se descarta).
 * Corre en la fase de captura del documento, antes de que React lo reparta.
 */
export function dismissPress(e) {
  e.stopPropagation();
  const swallowClick = (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  const stop = () => {
    // El clic llega justo después de soltar; se deja de descartar en la siguiente vuelta.
    setTimeout(() => document.removeEventListener('click', swallowClick, true), 0);
    document.removeEventListener('pointerup', stop, true);
    document.removeEventListener('pointercancel', stop, true);
  };
  document.addEventListener('click', swallowClick, true);
  document.addEventListener('pointerup', stop, true);
  document.addEventListener('pointercancel', stop, true);
}
