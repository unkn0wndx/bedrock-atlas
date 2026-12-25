// El estilo del mapa: Biomas, Relieve o Real (ADR 0031). Se guarda en dos ajustes, showTerrain y
// showRealMap; el mapa real le gana al relieve. Funciones puras (map-style.test.mjs).

/**
 * @typedef {'biomes'|'terrain'|'real'} MapStyle
 * @typedef {{ dim: 'overworld'|'nether'|'end', real: boolean }} StylePlace
 *   real: el mapa real de este mundo se puede dibujar en esa dimensión
 */

/** Los estilos entre los que se puede elegir. Con uno solo no hay nada que elegir. @param {StylePlace} place @returns {MapStyle[]} */
export function stylesFor({ dim, real }) {
  return ['biomes', ...(dim === 'overworld' ? ['terrain'] : []), ...(real ? ['real'] : [])];
}

/** El que se ve. @param {{ showTerrain?: boolean, showRealMap?: boolean }|null|undefined} settings @param {StylePlace} place @returns {MapStyle} */
export function styleOf(settings, { dim, real }) {
  if (real && settings?.showRealMap !== false) return 'real';
  return dim === 'overworld' && settings?.showTerrain ? 'terrain' : 'biomes';
}

/**
 * Qué ajustes cambian al elegir uno. Donde no hay mapa real no se toca showRealMap: vale para los otros mundos.
 * @param {MapStyle} style
 * @param {StylePlace} place
 * @returns {{ showTerrain?: boolean, showRealMap?: boolean }}
 */
export function stylePatch(style, { dim, real }) {
  if (style === 'real') return { showRealMap: true };
  return { ...(real && { showRealMap: false }), ...(dim === 'overworld' && { showTerrain: style === 'terrain' }) };
}
