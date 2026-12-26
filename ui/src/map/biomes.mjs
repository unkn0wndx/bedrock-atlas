// Biomas que se pueden buscar en el mapa ("Lo más cercano"), con su nombre en español.
//
// La llave es siempre el nombre del motor ("cherry_grove"), nunca su id numérico (AGENTS.md,
// regla 3). `since` es la primera generación que lo genera, comprobada contra el motor en
// biomes.test.mjs: si una versión nueva trae un bioma que no está aquí, esa prueba falla.
// Los nombres que solo existían antes de la 1.18 ("wooded_hills") no se ofrecen.

import { compareVersions } from '../../../engine/index.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/** Por encima de cualquier montaña: ahí el motor da el bioma de la superficie, sin las cuevas. */
export const SURFACE_Y = 256;
/** Altura donde más hay de casi todos los biomas de cueva. */
export const CAVE_Y = 0;
/** La Oscuridad profunda está mucho más abajo: es la altura de las ciudades antiguas. */
export const DEEP_DARK_Y = -51;
/** En el Nether y en el End el bioma no cambia con la altura. */
const FLAT_Y = 64;

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {object} BiomeInfo
 * @property {string} label
 * @property {Dim} dim
 * @property {string} [since]   primera generación que lo tiene (sin esto, todas)
 * @property {number} [caveY]   es un bioma de cueva: la altura a la que se busca
 * @property {string} [other]   otras palabras con las que se busca
 * @property {string} [note]    algo que conviene saber al encontrarlo
 */

/** @type {() => Record<string, BiomeInfo>} */
export const BIOMES = perLanguage(() => ({
  plains: { label: t('Llanuras'), dim: 'overworld', other: t('pradera planicie') },
  sunflower_plains: { label: t('Llanuras de girasoles'), dim: 'overworld', since: '1.1' },
  forest: { label: t('Bosque'), dim: 'overworld' },
  flower_forest: { label: t('Bosque de flores'), dim: 'overworld', since: '1.1', other: t('florido') },
  birch_forest: { label: t('Bosque de abedules'), dim: 'overworld' },
  old_growth_birch_forest: { label: t('Bosque de abedules altos'), dim: 'overworld', since: '1.18', other: t('antiguo') },
  dark_forest: { label: t('Bosque oscuro'), dim: 'overworld', other: t('roble oscuro') },
  pale_garden: { label: t('Jardín pálido'), dim: 'overworld', since: '1.21.50', other: t('creaking roble palido') },
  dappled_forest: { label: t('Bosque moteado'), dim: 'overworld', since: '26.40', note: t('En el juego sale desde la versión 26.50: en un mundo de una versión anterior todavía no está.') },
  cherry_grove: { label: t('Arboleda de cerezos'), dim: 'overworld', since: '1.20', other: t('cerezo rosa sakura') },
  taiga: { label: t('Taiga'), dim: 'overworld', other: t('abetos pinos') },
  snowy_taiga: { label: t('Taiga nevada'), dim: 'overworld', other: t('nieve') },
  old_growth_pine_taiga: { label: t('Taiga de pinos gigantes'), dim: 'overworld', since: '1.18', other: t('antigua podzol') },
  old_growth_spruce_taiga: { label: t('Taiga de abetos gigantes'), dim: 'overworld', since: '1.18', other: t('antigua podzol') },
  jungle: { label: t('Selva'), dim: 'overworld', other: t('jungla') },
  sparse_jungle: { label: t('Selva dispersa'), dim: 'overworld', since: '1.18', other: t('jungla') },
  bamboo_jungle: { label: t('Selva de bambú'), dim: 'overworld', since: '1.14', other: t('jungla pandas') },
  swamp: { label: t('Pantano'), dim: 'overworld', other: t('slimes cienaga') },
  mangrove_swamp: { label: t('Manglar'), dim: 'overworld', since: '1.19', other: t('pantano mangle') },
  savanna: { label: t('Sabana'), dim: 'overworld', other: t('acacia') },
  savanna_plateau: { label: t('Meseta de sabana'), dim: 'overworld', since: '1.1', other: t('acacia') },
  windswept_savanna: { label: t('Sabana ventosa'), dim: 'overworld', since: '1.18', other: t('acacia') },
  desert: { label: t('Desierto'), dim: 'overworld', other: t('arena') },
  badlands: { label: t('Tierras baldías'), dim: 'overworld', since: '1.1', other: t('mesa terracota badlands') },
  wooded_badlands: { label: t('Tierras baldías arboladas'), dim: 'overworld', since: '1.18', other: t('mesa terracota') },
  eroded_badlands: { label: t('Tierras baldías erosionadas'), dim: 'overworld', since: '1.1', other: t('mesa terracota') },
  windswept_hills: { label: t('Colinas ventosas'), dim: 'overworld', since: '1.18', other: t('montanas extremas') },
  windswept_forest: { label: t('Bosque ventoso'), dim: 'overworld', since: '1.18', other: t('montanas colinas') },
  windswept_gravelly_hills: { label: t('Colinas ventosas de grava'), dim: 'overworld', since: '1.18', other: t('montanas') },
  meadow: { label: t('Prado'), dim: 'overworld', since: '1.18', other: t('montana') },
  grove: { label: t('Arboleda nevada'), dim: 'overworld', since: '1.18', other: t('montana nieve') },
  snowy_slopes: { label: t('Laderas nevadas'), dim: 'overworld', since: '1.18', other: t('montana nieve cabras') },
  frozen_peaks: { label: t('Picos helados'), dim: 'overworld', since: '1.18', other: t('montana cumbre nieve') },
  jagged_peaks: { label: t('Picos escarpados'), dim: 'overworld', since: '1.18', other: t('montana cumbre nieve') },
  stony_peaks: { label: t('Picos rocosos'), dim: 'overworld', since: '1.18', other: t('montana cumbre calcita') },
  snowy_plains: { label: t('Llanuras nevadas'), dim: 'overworld', other: t('nieve tundra') },
  ice_spikes: { label: t('Picos de hielo'), dim: 'overworld', since: '1.1', other: t('nieve') },
  mushroom_fields: { label: t('Campos de champiñones'), dim: 'overworld', other: t('hongos setas isla mooshroom') },
  river: { label: t('Río'), dim: 'overworld', since: '1.18' },
  frozen_river: { label: t('Río congelado'), dim: 'overworld', since: '1.18', other: t('hielo') },
  beach: { label: t('Playa'), dim: 'overworld', since: '1.18', other: t('arena tortugas') },
  snowy_beach: { label: t('Playa nevada'), dim: 'overworld', since: '1.18', other: t('nieve') },
  stony_shore: { label: t('Costa rocosa'), dim: 'overworld', since: '1.18', other: t('playa piedra') },
  ocean: { label: t('Océano'), dim: 'overworld', other: t('mar') },
  deep_ocean: { label: t('Océano profundo'), dim: 'overworld', other: t('mar') },
  warm_ocean: { label: t('Océano cálido'), dim: 'overworld', since: '1.18', other: t('mar coral arrecife') },
  lukewarm_ocean: { label: t('Océano tibio'), dim: 'overworld', since: '1.18', other: t('mar') },
  deep_lukewarm_ocean: { label: t('Océano tibio profundo'), dim: 'overworld', since: '1.18', other: t('mar') },
  cold_ocean: { label: t('Océano frío'), dim: 'overworld', since: '1.18', other: t('mar') },
  deep_cold_ocean: { label: t('Océano frío profundo'), dim: 'overworld', since: '1.18', other: t('mar') },
  frozen_ocean: { label: t('Océano congelado'), dim: 'overworld', since: '1.18', other: t('mar hielo iceberg') },
  deep_frozen_ocean: { label: t('Océano congelado profundo'), dim: 'overworld', since: '1.18', other: t('mar hielo iceberg') },

  lush_caves: { label: t('Cuevas frondosas'), dim: 'overworld', since: '1.18', caveY: CAVE_Y, other: t('exuberantes ajolotes azalea') },
  dripstone_caves: { label: t('Cuevas de espeleotemas'), dim: 'overworld', since: '1.18', caveY: CAVE_Y, other: t('estalactitas estalagmitas') },
  deep_dark: { label: t('Oscuridad profunda'), dim: 'overworld', since: '1.19', caveY: DEEP_DARK_Y, other: t('sculk warden cueva ciudad antigua') },
  sulfur_caves: { label: t('Cuevas de azufre'), dim: 'overworld', since: '26.20', caveY: CAVE_Y, note: t('En el juego salen desde la versión 26.30: en un mundo de una versión anterior todavía no están.') },
  ice_caves: {
    label: t('Cuevas de hielo'),
    dim: 'overworld',
    since: '26.60',
    caveY: CAVE_Y,
    note: t('En el juego salen desde la versión 26.70: en un mundo de una versión anterior todavía no están.'),
  },

  nether_wastes: { label: t('Desierto del Nether'), dim: 'nether', other: t('paramos netherrack') },
  crimson_forest: { label: t('Bosque carmesí'), dim: 'nether', since: '1.16', other: t('rojo hoglin') },
  warped_forest: { label: t('Bosque distorsionado'), dim: 'nether', since: '1.16', other: t('azul enderman') },
  soul_sand_valley: { label: t('Valle de arena de almas'), dim: 'nether', since: '1.16', other: t('ghast fosil') },
  basalt_deltas: { label: t('Deltas de basalto'), dim: 'nether', since: '1.16', other: t('magma') },

  the_end: { label: t('Isla central del End'), dim: 'end', other: t('dragon') },
  end_highlands: { label: t('Tierras altas del End'), dim: 'end', other: t('coro ciudad') },
  end_midlands: { label: t('Tierras medias del End'), dim: 'end' },
  end_barrens: { label: t('Orillas del End'), dim: 'end', other: t('yermas') },
  small_end_islands: { label: t('Islas pequeñas del End'), dim: 'end' },
}));

/** Nombre en español de un bioma (o el del motor, si no lo conocemos). */
export function biomeLabel(id) {
  return BIOMES()[id]?.label ?? id;
}

/**
 * Los nombres de antes de la 1.18, con el que tienen ahora: el juego los cambió de nombre o los juntó con
 * otro bioma ("desert_hills" es desierto). El mapa de una versión vieja y los mundos convertidos los traen.
 * @type {Record<string, string>}
 */
const OLD_NAMES = {
  mountains: 'windswept_hills',
  mountain_edge: 'windswept_hills',
  wooded_mountains: 'windswept_forest',
  gravelly_mountains: 'windswept_gravelly_hills',
  modified_gravelly_mountains: 'windswept_gravelly_hills',
  snowy_mountains: 'snowy_plains',
  mushroom_field_shore: 'mushroom_fields',
  desert_hills: 'desert',
  desert_lakes: 'desert',
  wooded_hills: 'forest',
  taiga_hills: 'taiga',
  taiga_mountains: 'taiga',
  snowy_taiga_hills: 'snowy_taiga',
  snowy_taiga_mountains: 'snowy_taiga',
  giant_tree_taiga: 'old_growth_pine_taiga',
  giant_tree_taiga_hills: 'old_growth_pine_taiga',
  giant_spruce_taiga: 'old_growth_spruce_taiga',
  giant_spruce_taiga_hills: 'old_growth_spruce_taiga',
  jungle_hills: 'jungle',
  modified_jungle: 'jungle',
  jungle_edge: 'sparse_jungle',
  modified_jungle_edge: 'sparse_jungle',
  bamboo_jungle_hills: 'bamboo_jungle',
  birch_forest_hills: 'birch_forest',
  tall_birch_forest: 'old_growth_birch_forest',
  tall_birch_hills: 'old_growth_birch_forest',
  dark_forest_hills: 'dark_forest',
  swamp_hills: 'swamp',
  stone_shore: 'stony_shore',
  shattered_savanna: 'windswept_savanna',
  shattered_savanna_plateau: 'windswept_savanna',
  badlands_plateau: 'badlands',
  modified_badlands_plateau: 'badlands',
  wooded_badlands_plateau: 'wooded_badlands',
  modified_wooded_badlands_plateau: 'wooded_badlands',
  deep_warm_ocean: 'warm_ocean',
};

/** El bioma de la tabla que le toca a un nombre del motor o del juego, o null si no lo conocemos. */
export function shownBiome(name) {
  if (!name) return null;
  const id = OLD_NAMES[name] ?? name;
  return Object.hasOwn(BIOMES(), id) ? id : null;
}

/** Altura a la que se busca un bioma. */
export function biomeSearchY(id) {
  const b = BIOMES()[id];
  if (b?.dim !== 'overworld') return FLAT_Y;
  return b.caveY ?? SURFACE_Y;
}

/**
 * Biomas que pueden salir en una dimensión con esa generación, en el orden de la tabla.
 * @param {Dim} dim
 * @param {string} genVersion
 * @returns {string[]}
 */
export function biomesFor(dim, genVersion) {
  return Object.keys(BIOMES()).filter((id) => {
    const b = BIOMES()[id];
    return b.dim === dim && (!b.since || compareVersions(genVersion, b.since) >= 0);
  });
}

/** Los que cambiaron de nombre en la 1.18 o que antes solo se veían a la altura del mapa. */
const DRAWN_BEFORE_118 = new Set([...Object.values(OLD_NAMES), 'river', 'frozen_river', 'beach', 'snowy_beach', 'lukewarm_ocean', 'deep_lukewarm_ocean', 'cold_ocean', 'deep_cold_ocean', 'frozen_ocean', 'deep_frozen_ocean']);

/**
 * Biomas que el mapa puede pintar en una dimensión: los que se pueden buscar y, en una versión de antes de la
 * 1.18, también los que ahí tenían otro nombre. Primero los que se ven desde arriba y al final los de cueva.
 * @param {Dim} dim
 * @param {string} genVersion
 * @returns {string[]}
 */
export function drawnBiomes(dim, genVersion) {
  const found = new Set(biomesFor(dim, genVersion));
  const old = compareVersions(genVersion, '1.18') < 0;
  return Object.keys(BIOMES()).filter((id) => found.has(id) || (old && BIOMES()[id].dim === dim && DRAWN_BEFORE_118.has(id)));
}
