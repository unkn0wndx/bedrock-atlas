// Hasta dónde se ve cada tipo de estructura al alejar el mapa. Funciones puras
// (structure-density.test.mjs).
//
// Los íconos no se encogen hasta desaparecer ni se juntan en bolitas: se enciman, como en otros mapas
// del juego. Pero a cada paso hacia afuera caben cuatro veces más, y llega un punto en que tapan todo.
// Entonces se dejan de pedir los tipos que más hay, y los demás siguen: con todo prendido, las
// cámaras de desafío se ocultan primero y los templos y mansiones al último. Si el usuario solo deja
// prendidas las aldeas, se ven desde mucho más lejos.

/**
 * Cuántas hay, en promedio, en cada millón de bloques cuadrados (1000×1000). Contadas con el motor en
 * unos 1000 km² de cada una de dos semillas, en la generación 26.60. Solo sirven para esto: no son la rareza oficial.
 */
export const PER_MILLION_BLOCKS = Object.freeze({
  trial_chambers: 3.25,
  ocean_ruin: 2.85,
  ruined_portal: 2.45,
  shipwreck: 1.33,
  abandoned_camp: 0.99,
  village: 0.79,
  trail_ruins: 0.41,
  monument: 0.3,
  ancient_city: 0.22,
  pillager_outpost: 0.18,
  igloo: 0.15,
  desert_well: 0.13,
  jungle_pyramid: 0.07,
  desert_pyramid: 0.05,
  swamp_hut: 0.04,
  stronghold: 0.03,
  mansion: 0.005,
  mineshaft: 15.7,
  buried_treasure: 7.8,
  dungeon: 28, // solo en unos 5 km²
  amethyst_geode: 163,
  ravine: 39,
  lavalake: 8.2,
  ruined_portal_nether: 6.25,
  bastion_remnant: 2.4,
  fortress: 1.43,
  end_city: 1.42,
});
/** Un tipo nuevo del motor, mientras no se cuente. */
const UNKNOWN = 1;

/** Íconos que caben en un millón de pixeles (una pantalla de 1200×800) sin tapar el mapa. */
export const ICONS_PER_MILLION_PX = 1100;

/**
 * ¿Es de los que hay que pedir por pedacitos? Las mazmorras salen de calcular las cuevas bloque por
 * bloque: más de 1 ms por chunk, contra nada en los demás tipos. Solo se ven muy de cerca, en el mapa
 * se piden aparte (use-structures.mjs) y no se buscan en "Dónde hacer mi base" ni al buscar semillas.
 */
export const isSlowType = (type) => type === 'dungeon';

/** Más alejado que esto no se piden aunque quepan: el motor tarda mucho en calcularlas. */
const SLOW_MAX_BPP = Object.freeze({ desert_well: 8, end_city: 16, mineshaft: 8, buried_treasure: 8, amethyst_geode: 4, ravine: 4, lavalake: 4, dungeon: 1 });

const perMillion = (type) => PER_MILLION_BLOCKS[type] ?? UNKNOWN;

/** Lo más lejos que se ve un tipo, en bloques por pixel, si es el único prendido. */
export function maxBppOf(type) {
  return Math.min(SLOW_MAX_BPP[type] ?? Infinity, Math.sqrt(ICONS_PER_MILLION_PX / perMillion(type)));
}

/** Al ir a un lugar, el mapa se acerca al menos a esto (bloques por pixel). */
export const PLACE_BPP = 2;

/** Al ir a una estructura: igual, o más cerca si su tipo solo se ve así (las mazmorras). Si ya está más cerca, no cambia. */
export const placeBpp = (type, bpp) => Math.min(bpp, PLACE_BPP, maxBppOf(type));

/**
 * De estos tipos, los que caben a este acercamiento.
 * @param {Iterable<string>} types  los prendidos en la dimensión que se ve
 * @param {number} bpp
 * @returns {Set<string>}
 */
export function typesThatFit(types, bpp) {
  const order = [...types].filter((type) => bpp <= maxBppOf(type)).sort((a, b) => perMillion(a) - perMillion(b));
  let total = order.reduce((sum, type) => sum + perMillion(type) * bpp * bpp, 0);
  while (total > ICONS_PER_MILLION_PX) total -= perMillion(order.pop()) * bpp * bpp;
  return new Set(order);
}
