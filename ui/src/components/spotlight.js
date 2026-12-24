// Señala un botón o una parte de la pantalla recién abierta: lo que "Probar" enseña en la Guía.
// La pantalla marca el lugar con data-spot="…" (uno o varios nombres, separados por espacios), y una ficha lo pide con open.spot
// (core/guide/features.mjs). Estilos: [data-spotlight] en app.css.


const LOOK_EVERY_MS = 80;
/** Una pantalla puede tardar en tener sus datos; pasado esto, se deja como abrió. */
const GIVE_UP_MS = 4000;
const SHOWN_MS = 2600;

const FOCUSABLE = 'button, input, select, textarea, a[href], summary';

/** El que se ve. Si hay varios (uno por mundo), el del mundo actual. */
function findSpot(id) {
  const seen = [...document.querySelectorAll(`[data-spot~="${id}"]`)].filter((el) => el.getClientRects().length > 0);
  return seen.find((el) => el.closest('[data-current]')) ?? seen[0] ?? null;
}

/**
 * @param {string} id
 * @returns {() => void}  deja de buscarlo y quita la señal
 */
export function spotlight(id) {
  let timer = 0;
  let shown = null;
  const until = Date.now() + GIVE_UP_MS;
  const clear = () => {
    clearTimeout(timer);
    shown?.removeAttribute('data-spotlight');
  };
  const look = () => {
    const el = findSpot(id);
    if (!el) {
      if (Date.now() < until) timer = setTimeout(look, LOOK_EVERY_MS);
      return;
    }
    shown = el;
    el.scrollIntoView({ block: 'center' });
    const target = el.matches(FOCUSABLE) ? el : el.querySelector(FOCUSABLE);
    target?.focus({ preventScroll: true });
    el.setAttribute('data-spotlight', '');
    timer = setTimeout(clear, SHOWN_MS);
  };
  look();
  return clear;
}
