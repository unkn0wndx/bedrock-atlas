// A dónde se fue dentro de la app y cómo se regresa. Cada regreso guarda el suyo: de Inicio a
// una guía, de ahí a otra y al mapa, "Volver a …" y el botón Atrás deshacen el camino paso a paso.

/**
 * @typedef {{ screen: string, page?: string|null, params?: object|null, label: string, returnTo?: ReturnTo|null }} ReturnTo
 * @typedef {{ page: string|null, params: object|null, spot: string|null, intent: import('../map/map-intent.mjs').MapIntent|null, returnTo: ReturnTo|null }} Route
 */

/** @type {Route} */
export const NO_ROUTE = Object.freeze({ page: null, params: null, spot: null, intent: null, returnTo: null });

/** Pasos que se recuerdan. Más atrás ya nadie regresa uno por uno. */
export const MAX_STEPS = 20;

function shorten(returnTo, steps) {
  if (!returnTo || steps === 0) return null;
  return { ...returnTo, returnTo: shorten(returnTo.returnTo, steps - 1) };
}

/**
 * La ruta nueva. Con `to.returnTo`, el regreso de donde estabas queda debajo; sin él, se empieza
 * de cero (la barra lateral). Con `sameReturn` se regresa al mismo lugar que ahora: es pasar a la
 * página de al lado, no entrar más adentro.
 * @param {Route} current
 * @param {Partial<Route> & { sameReturn?: boolean }} [to]
 * @returns {Route}
 */
export function routeTo(current, { sameReturn = false, ...to } = {}) {
  if (sameReturn) return { ...NO_ROUTE, ...to, returnTo: current.returnTo };
  const returnTo = to.returnTo ? shorten({ ...to.returnTo, returnTo: current.returnTo }, MAX_STEPS) : null;
  return { ...NO_ROUTE, ...to, returnTo };
}

/**
 * Los regresos con el nombre de su pantalla: al cambiar de idioma, los que se anotaron ya no sirven.
 * @param {Route} current
 * @param {(screen: string) => string} titleOf
 * @returns {Route}
 */
export function relabelReturns(current, titleOf) {
  const relabel = (r) => (r ? { ...r, label: titleOf(r.screen), returnTo: relabel(r.returnTo) } : null);
  return current.returnTo ? { ...current, returnTo: relabel(current.returnTo) } : current;
}

/**
 * El regreso, o null si no hay. `params` es el mismo objeto con el que se abrió esa página: las
 * guías lo usan para saber que ya lo aplicaron.
 * @param {Route} current
 * @returns {{ screen: string, route: Route }|null}
 */
export function routeBack({ returnTo }) {
  if (!returnTo) return null;
  const { screen, page = null, params = null } = returnTo;
  return { screen, route: { ...NO_ROUTE, page, params, returnTo: returnTo.returnTo ?? null } };
}
