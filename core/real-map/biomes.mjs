// Los biomas como los guarda Bedrock en cada chunk: números propios, distintos de los del motor.
// Aquí se pasan a los nombres que usa el motor. Los que falten quedan sin nombre: el mapa se ve igual.

/** @type {Record<number, string>} */
const NAMES = {
  0: 'ocean', 1: 'plains', 2: 'desert', 3: 'windswept_hills', 4: 'forest', 5: 'taiga', 6: 'swamp', 7: 'river', 9: 'the_end',
  10: 'frozen_ocean', 11: 'frozen_river', 12: 'snowy_plains', 13: 'snowy_mountains', 14: 'mushroom_fields', 15: 'mushroom_field_shore',
  16: 'beach', 17: 'desert_hills', 18: 'wooded_hills', 19: 'taiga_hills', 20: 'mountain_edge', 21: 'jungle', 22: 'jungle_hills',
  23: 'sparse_jungle', 24: 'deep_ocean', 25: 'stony_shore', 26: 'snowy_beach', 27: 'birch_forest', 28: 'birch_forest_hills',
  29: 'dark_forest', 30: 'snowy_taiga', 31: 'snowy_taiga_hills', 32: 'old_growth_pine_taiga', 33: 'giant_tree_taiga_hills',
  34: 'windswept_forest', 35: 'savanna', 36: 'savanna_plateau', 37: 'badlands', 38: 'wooded_badlands', 39: 'badlands_plateau',
  40: 'warm_ocean', 41: 'deep_warm_ocean', 42: 'lukewarm_ocean', 43: 'deep_lukewarm_ocean', 44: 'cold_ocean', 45: 'deep_cold_ocean',
  46: 'frozen_ocean', 47: 'deep_frozen_ocean', 48: 'bamboo_jungle', 49: 'bamboo_jungle_hills',
  129: 'sunflower_plains', 130: 'desert_lakes', 131: 'windswept_gravelly_hills', 132: 'flower_forest', 133: 'taiga_mountains',
  134: 'swamp_hills', 140: 'ice_spikes', 149: 'modified_jungle', 151: 'modified_jungle_edge', 155: 'old_growth_birch_forest',
  156: 'tall_birch_hills', 157: 'dark_forest_hills', 158: 'snowy_taiga_mountains', 160: 'old_growth_spruce_taiga',
  161: 'giant_spruce_taiga_hills', 162: 'modified_gravelly_mountains', 163: 'windswept_savanna', 164: 'shattered_savanna_plateau',
  165: 'eroded_badlands', 166: 'modified_wooded_badlands_plateau', 167: 'modified_badlands_plateau',
  182: 'jagged_peaks', 183: 'frozen_peaks', 184: 'snowy_slopes', 185: 'grove', 186: 'meadow', 187: 'lush_caves', 188: 'dripstone_caves',
  189: 'stony_peaks', 190: 'deep_dark', 191: 'mangrove_swamp', 192: 'cherry_grove', 193: 'pale_garden',
};

/** Los nombres que puede traer un cuadro. El 0 es «no se sabe». */
export const BIOMES = Object.freeze(['', ...new Set(Object.values(NAMES))]);
const PLACES = new Map(Object.entries(NAMES).map(([id, name]) => [Number(id), BIOMES.indexOf(name)]));

/** El lugar en BIOMES de un bioma guardado por el juego. @param {number} id */
export const biomePlace = (id) => PLACES.get(id) ?? 0;
