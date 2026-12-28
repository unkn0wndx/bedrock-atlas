// i18n: archivo sin textos
// De qué mundos hay que avisar en Ajustes → Generación de mapas: los que ya se juegan en una versión
// que la app todavía no sabe calcular. Funciones puras (newer-worlds.test.mjs).

import { compareVersions } from '../../../../core/worlds/game-version.mjs';

/**
 * La versión sin sus correcciones: "26.71" y "26.72" arreglan errores de la 26.70 y su terreno es el
 * mismo, así que no cuentan como más nuevas.
 */
function releaseOf(version) {
  const parts = version.split('.').map(Number);
  const last = parts[0] === 1 ? 2 : 1; // "1.21.132" o "26.71"
  return parts.slice(0, last + 1).map((n, i) => (i === last ? n - (n % 10) : n)).join('.');
}

/**
 * Los mundos con una versión del juego más nueva que la que se sabe calcular. Los hechos a mano no
 * cuentan: su mapa no sale de la semilla.
 * @template {{ gameVersion: string|null, isCustomMap?: boolean }} W
 * @param {W[]} worlds
 * @param {string|null} upTo  gameUpTo() de la generación más nueva
 * @returns {W[]}
 */
export function newerWorlds(worlds, upTo) {
  if (!upTo) return [];
  return worlds.filter((w) => w.gameVersion && !w.isCustomMap && compareVersions(releaseOf(w.gameVersion), upTo) > 0);
}
