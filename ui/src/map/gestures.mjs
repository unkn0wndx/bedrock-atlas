// Cuentas de los gestos táctiles: pellizcar el mapa, tocar dos veces y deslizar el panel
// de abajo en el teléfono. Sin DOM, para poder probarlas (gestures.test.mjs).

/** Un dedo que se mueve menos que esto sigue siendo un toque. */
export const TAP_SLOP_PX = 8;
/** Dos toques seguidos con menos de este tiempo y distancia acercan el mapa. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 30;

/**
 * Punto medio y distancia entre dos dedos.
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 */
export function pinchFrame(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(b.x - a.x, b.y - a.y) };
}

/**
 * Un paso de un gesto con dos dedos, de un cuadro al siguiente. Se aplica así: mover el mapa
 * (dx, dy) y luego acercar `factor` veces alrededor de (x, y). Así el punto que estaba entre
 * los dedos sigue entre los dedos.
 * @param {{x: number, y: number, dist: number}} prev
 * @param {{x: number, y: number, dist: number}} next
 * @returns {{factor: number, dx: number, dy: number, x: number, y: number}} factor > 1 acerca
 */
export function pinchStep(prev, next) {
  const factor = prev.dist > 0 && next.dist > 0 ? next.dist / prev.dist : 1;
  return { factor, dx: next.x - prev.x, dy: next.y - prev.y, x: next.x, y: next.y };
}

/** true si el dedo ya se alejó lo suficiente del punto donde tocó para ser un arrastre. */
export function movedBeyond(start, point, slop = TAP_SLOP_PX) {
  return Math.hypot(point.x - start.x, point.y - start.y) > slop;
}

/**
 * true si `tap` es el segundo toque de un doble toque.
 * @param {{t: number, x: number, y: number}|null} prev
 * @param {{t: number, x: number, y: number}} tap
 */
export function isDoubleTap(prev, tap, { maxMs = DOUBLE_TAP_MS, maxPx = DOUBLE_TAP_PX } = {}) {
  if (!prev) return false;
  const dt = tap.t - prev.t;
  return dt >= 0 && dt <= maxMs && Math.hypot(tap.x - prev.x, tap.y - prev.y) <= maxPx;
}

// --- Panel de abajo (teléfono) ------------------------------------------------------

/** Cerrado (solo la manija), a media pantalla o completo. */
export const SHEET_STATES = /** @type {const} */ (['peek', 'half', 'full']);
/** Lo que hay que deslizar la manija para cambiar de estado. */
export const SHEET_SWIPE_PX = 48;

/**
 * Estado del panel después de deslizar la manija `dy` píxeles (negativo = hacia arriba).
 * @param {'peek'|'half'|'full'} state
 * @param {number} dy
 */
export function sheetAfterDrag(state, dy, threshold = SHEET_SWIPE_PX) {
  const i = Math.max(0, SHEET_STATES.indexOf(state));
  if (dy <= -threshold) return SHEET_STATES[Math.min(i + 1, SHEET_STATES.length - 1)];
  if (dy >= threshold) return SHEET_STATES[Math.max(i - 1, 0)];
  return SHEET_STATES[i];
}

/** Tocar la manija abre el panel a media pantalla, o lo cierra si ya estaba abierto. */
export function sheetAfterTap(state) {
  return state === 'peek' ? 'half' : 'peek';
}

/**
 * Cómo queda el panel al cerrar una herramienta: como estaba antes de abrirla. Si estaba abierto
 * por lo que tenías elegido, se cierra: al abrir la herramienta eso se dejó de elegir.
 * @param {{ sheet: 'peek'|'half'|'full', selected: boolean }} before
 */
export const sheetAfterTool = ({ sheet, selected }) => (selected ? 'peek' : sheet);

/** Lo que el panel sigue al dedo mientras se arrastra: no sube más allá de completo ni baja de cerrado. */
export function clampSheetDrag(state, dy) {
  if (state === 'full') return Math.max(0, dy);
  if (state === 'peek') return Math.min(0, dy);
  return dy;
}
