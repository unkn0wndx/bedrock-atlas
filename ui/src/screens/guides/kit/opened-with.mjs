// Con qué se abrió una guía (params: "abre la poción de curación") se usa una sola vez. Al volver
// del mapa o de otra guía llega el mismo objeto, y entonces manda lo que la persona dejó elegido.

const used = new WeakSet();

/** true si estos params todavía no se usan. */
export const isFresh = (params) => Boolean(params) && !used.has(params);

export function markUsed(params) {
  if (params) used.add(params);
}

/**
 * El estado con el que arranca la guía.
 * @template T
 * @param {T} saved  lo guardado, ya revisado
 * @param {object|null|undefined} params
 * @param {((saved: T, params: object) => T)|undefined} openWith
 * @returns {T}
 */
export function openingState(saved, params, openWith) {
  return openWith && isFresh(params) ? openWith(saved, params) : saved;
}
