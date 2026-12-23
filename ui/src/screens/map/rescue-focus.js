/**
 * Si el botón que se tocó ya no existe, el foco se queda en ningún lado: pasa al título del
 * panel o, con el panel cerrado, a su manija.
 */
export function rescueFocus() {
  if (document.activeElement && document.activeElement !== document.body) return;
  for (const selector of ['.map-panel h2', '.map-sheet-handle']) {
    document.querySelector(selector)?.focus({ preventScroll: true });
    if (document.activeElement !== document.body) return;
  }
}
