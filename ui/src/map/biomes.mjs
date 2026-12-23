// Biomas que se pueden buscar en el mapa ("Lo más cercano"), con su nombre en español.
//
// La llave es siempre el nombre del motor ("cherry_grove"), nunca su id numérico (AGENTS.md,
// regla 3). `since` es la primera generación que lo genera, comprobada contra el motor en
// biomes.test.mjs: si una versión nueva trae un bioma que no está aquí, esa prueba falla.
// Los nombres que solo existían antes de la 1.18 ("wooded_hills") no se ofrecen.

import { compareVersions } from '../../../engine/index.mjs';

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

/** @type {Record<string, BiomeInfo>} */
export const BIOMES = {
  plains: { label: 'Llanuras', dim: 'overworld', other: 'pradera planicie' },
  sunflower_plains: { label: 'Llanuras de girasoles', dim: 'overworld', since: '1.1' },
  forest: { label: 'Bosque', dim: 'overworld' },
  flower_forest: { label: 'Bosque de flores', dim: 'overworld', since: '1.1', other: 'florido' },
  birch_forest: { label: 'Bosque de abedules', dim: 'overworld' },
  old_growth_birch_forest: { label: 'Bosque de abedules altos', dim: 'overworld', since: '1.18', other: 'antiguo' },
  dark_forest: { label: 'Bosque oscuro', dim: 'overworld', other: 'roble hongos gigantes' },
  pale_garden: { label: 'Jardín pálido', dim: 'overworld', since: '1.21.50', other: 'creaking roble palido' },
  dappled_forest: { label: 'Bosque moteado', dim: 'overworld', since: '26.40' },
  cherry_grove: { label: 'Arboleda de cerezos', dim: 'overworld', since: '1.20', other: 'cerezo rosa sakura' },
  taiga: { label: 'Taiga', dim: 'overworld', other: 'abetos pinos' },
  snowy_taiga: { label: 'Taiga nevada', dim: 'overworld', other: 'nieve' },
  old_growth_pine_taiga: { label: 'Taiga de pinos gigantes', dim: 'overworld', since: '1.18', other: 'antigua podzol' },
  old_growth_spruce_taiga: { label: 'Taiga de abetos gigantes', dim: 'overworld', since: '1.18', other: 'antigua podzol' },
  jungle: { label: 'Selva', dim: 'overworld', other: 'jungla' },
  sparse_jungle: { label: 'Selva dispersa', dim: 'overworld', since: '1.18', other: 'jungla' },
  bamboo_jungle: { label: 'Selva de bambú', dim: 'overworld', since: '1.14', other: 'jungla pandas' },
  swamp: { label: 'Pantano', dim: 'overworld', other: 'slimes cienaga' },
  mangrove_swamp: { label: 'Manglar', dim: 'overworld', since: '1.19', other: 'pantano mangle' },
  savanna: { label: 'Sabana', dim: 'overworld', other: 'acacia' },
  savanna_plateau: { label: 'Meseta de sabana', dim: 'overworld', since: '1.1', other: 'acacia' },
  windswept_savanna: { label: 'Sabana ventosa', dim: 'overworld', since: '1.18', other: 'acacia' },
  desert: { label: 'Desierto', dim: 'overworld', other: 'arena' },
  badlands: { label: 'Tierras baldías', dim: 'overworld', since: '1.1', other: 'mesa terracota badlands' },
  wooded_badlands: { label: 'Tierras baldías arboladas', dim: 'overworld', since: '1.18', other: 'mesa terracota' },
  eroded_badlands: { label: 'Tierras baldías erosionadas', dim: 'overworld', since: '1.1', other: 'mesa terracota' },
  windswept_hills: { label: 'Colinas ventosas', dim: 'overworld', since: '1.18', other: 'montanas extremas' },
  windswept_forest: { label: 'Bosque ventoso', dim: 'overworld', since: '1.18', other: 'montanas colinas' },
  windswept_gravelly_hills: { label: 'Colinas ventosas de grava', dim: 'overworld', since: '1.18', other: 'montanas' },
  meadow: { label: 'Prado', dim: 'overworld', since: '1.18', other: 'montana' },
  grove: { label: 'Arboleda nevada', dim: 'overworld', since: '1.18', other: 'montana nieve' },
  snowy_slopes: { label: 'Laderas nevadas', dim: 'overworld', since: '1.18', other: 'montana nieve cabras' },
  frozen_peaks: { label: 'Picos helados', dim: 'overworld', since: '1.18', other: 'montana cumbre nieve' },
  jagged_peaks: { label: 'Picos escarpados', dim: 'overworld', since: '1.18', other: 'montana cumbre nieve' },
  stony_peaks: { label: 'Picos rocosos', dim: 'overworld', since: '1.18', other: 'montana cumbre calcita' },
  snowy_plains: { label: 'Llanuras nevadas', dim: 'overworld', other: 'nieve tundra' },
  ice_spikes: { label: 'Picos de hielo', dim: 'overworld', since: '1.1', other: 'nieve' },
  mushroom_fields: { label: 'Campos de champiñones', dim: 'overworld', other: 'hongos setas isla mooshroom' },
  river: { label: 'Río', dim: 'overworld', since: '1.18' },
  frozen_river: { label: 'Río congelado', dim: 'overworld', since: '1.18', other: 'hielo' },
  beach: { label: 'Playa', dim: 'overworld', since: '1.18', other: 'arena tortugas' },
  snowy_beach: { label: 'Playa nevada', dim: 'overworld', since: '1.18', other: 'nieve' },
  stony_shore: { label: 'Costa rocosa', dim: 'overworld', since: '1.18', other: 'playa piedra' },
  ocean: { label: 'Océano', dim: 'overworld', other: 'mar' },
  deep_ocean: { label: 'Océano profundo', dim: 'overworld', other: 'mar' },
  warm_ocean: { label: 'Océano cálido', dim: 'overworld', since: '1.18', other: 'mar coral arrecife' },
  lukewarm_ocean: { label: 'Océano tibio', dim: 'overworld', since: '1.18', other: 'mar' },
  deep_lukewarm_ocean: { label: 'Océano tibio profundo', dim: 'overworld', since: '1.18', other: 'mar' },
  cold_ocean: { label: 'Océano frío', dim: 'overworld', since: '1.18', other: 'mar' },
  deep_cold_ocean: { label: 'Océano frío profundo', dim: 'overworld', since: '1.18', other: 'mar' },
  frozen_ocean: { label: 'Océano congelado', dim: 'overworld', since: '1.18', other: 'mar hielo iceberg' },
  deep_frozen_ocean: { label: 'Océano congelado profundo', dim: 'overworld', since: '1.18', other: 'mar hielo iceberg' },

  lush_caves: { label: 'Cuevas frondosas', dim: 'overworld', since: '1.18', caveY: CAVE_Y, other: 'exuberantes ajolotes azalea' },
  dripstone_caves: { label: 'Cuevas de espeleotemas', dim: 'overworld', since: '1.18', caveY: CAVE_Y, other: 'estalactitas estalagmitas' },
  deep_dark: { label: 'Oscuridad profunda', dim: 'overworld', since: '1.19', caveY: DEEP_DARK_Y, other: 'sculk warden cueva ciudad antigua' },
  sulfur_caves: { label: 'Cuevas de azufre', dim: 'overworld', since: '26.20', caveY: CAVE_Y },
  ice_caves: {
    label: 'Cuevas de hielo',
    dim: 'overworld',
    since: '26.60',
    caveY: CAVE_Y,
    note: 'En el juego salen desde la versión 26.70: en un mundo de una versión anterior todavía no están.',
  },

  nether_wastes: { label: 'Desierto del Nether', dim: 'nether', other: 'paramos netherrack' },
  crimson_forest: { label: 'Bosque carmesí', dim: 'nether', since: '1.16', other: 'rojo hoglin' },
  warped_forest: { label: 'Bosque distorsionado', dim: 'nether', since: '1.16', other: 'azul enderman' },
  soul_sand_valley: { label: 'Valle de arena de almas', dim: 'nether', since: '1.16', other: 'ghast fosil' },
  basalt_deltas: { label: 'Deltas de basalto', dim: 'nether', since: '1.16', other: 'magma' },

  the_end: { label: 'Isla central del End', dim: 'end', other: 'dragon' },
  end_highlands: { label: 'Tierras altas del End', dim: 'end', other: 'coro ciudad' },
  end_midlands: { label: 'Tierras medias del End', dim: 'end' },
  end_barrens: { label: 'Orillas del End', dim: 'end', other: 'yermas' },
  small_end_islands: { label: 'Islas pequeñas del End', dim: 'end' },
};

/** Nombre en español de un bioma (o el del motor, si no lo conocemos). */
export function biomeLabel(id) {
  return BIOMES[id]?.label ?? id;
}

/** Altura a la que se busca un bioma. */
export function biomeSearchY(id) {
  const b = BIOMES[id];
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
  return Object.keys(BIOMES).filter((id) => {
    const b = BIOMES[id];
    return b.dim === dim && (!b.since || compareVersions(genVersion, b.since) >= 0);
  });
}
