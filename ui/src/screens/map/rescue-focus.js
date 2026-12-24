import { isTouch } from './is-touch.js';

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

/** Cada cuánto se intenta y cuántas veces, mientras el panel termina de abrirse. */
const RETRY_MS = 40;
const RETRIES = 12;

/**
 * Deja listo para escribir un campo del panel que se acaba de abrir. En una ventana chica el
 * panel todavía está cerrado en ese momento y no se puede enfocar: se intenta hasta que abra.
 * Con el dedo no hace nada, porque el teclado taparía el panel. Va en un useEffect.
 * @param {() => HTMLElement|null|undefined} find
 * @returns {() => void}  deja de intentarlo
 */
export function focusToType(find) {
  if (isTouch()) return () => {};
  let timer = 0;
  let left = RETRIES;
  const attempt = () => {
    const el = find();
    el?.focus({ preventScroll: true });
    left -= 1;
    if (left > 0 && document.activeElement !== el) timer = window.setTimeout(attempt, RETRY_MS);
  };
  attempt();
  return () => clearTimeout(timer);
}
