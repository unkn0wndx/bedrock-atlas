// Menú de un punto del mapa (clic derecho o mantener el dedo): dónde se abre y cuándo
// cuenta como "mantener presionado". Funciones puras (point-menu.test.mjs).

/** Lo que hay que dejar el dedo quieto sobre el mapa para abrir el menú. */
export const LONG_PRESS_MS = 500;

/**
 * Esquina de arriba a la izquierda del menú: abajo a la derecha del punto; si no cabe,
 * del otro lado; y siempre dentro del área con un margen.
 * @param {{x: number, y: number}} anchor  el punto, en pixeles del área
 * @param {{width: number, height: number}} menu
 * @param {{width: number, height: number}} area
 * @returns {{left: number, top: number}}
 */
export function placeMenu(anchor, menu, area, { gap = 12, margin = 8 } = {}) {
  let left = anchor.x + gap;
  if (left + menu.width > area.width - margin) left = anchor.x - gap - menu.width;
  let top = anchor.y + gap;
  if (top + menu.height > area.height - margin) top = anchor.y - gap - menu.height;
  const clamp = (v, max) => Math.max(margin, Math.min(v, Math.max(margin, max - margin)));
  return { left: Math.round(clamp(left, area.width - menu.width)), top: Math.round(clamp(top, area.height - menu.height)) };
}

/**
 * Coordenadas del pin que está bajo el puntero, si hay uno (lee data-x y data-z del pin).
 * Así el menú sobre una estructura o un marcador usa su lugar exacto. Sobre un marcador
 * (data-marker-id) también dice cuál es, para que una herramienta use su nombre; `grouped`, si es
 * un grupo: ahí no se sabe a cuál de sus estructuras se refiere.
 * @param {{ closest?: (sel: string) => any }|null} target
 * @returns {{x: number, z: number, markerId?: string, grouped?: true}|null}
 */
export function pinPointOf(target) {
  const pin = target?.closest?.('[data-x][data-z]');
  if (!pin) return null;
  const x = Number(pin.dataset?.x ?? pin.getAttribute?.('data-x'));
  const z = Number(pin.dataset?.z ?? pin.getAttribute?.('data-z'));
  if (!Number.isInteger(x) || !Number.isInteger(z)) return null;
  const markerId = pin.dataset?.markerId ?? pin.getAttribute?.('data-marker-id') ?? null;
  if (markerId) return { x, z, markerId };
  return (pin.dataset?.grouped ?? pin.getAttribute?.('data-grouped')) ? { x, z, grouped: true } : { x, z };
}
