// Los biomas cuyo color del motor no se parece a lo que se ve en el juego, con el que llevan en el mapa.
// La tabla del motor es la de siempre en los mapas de semillas: el pantano turquesa, los champiñones
// magenta, el desierto naranja (que ya suavizado queda café)… Los que no están aquí usan esa.
//
// Es el color final: no pasa por softenColor(). La llave es el nombre del motor, nunca su id (AGENTS.md,
// regla 3). Cada uno parte del bloque, el pasto o las hojas que más se ven desde arriba y se mueve lo
// necesario para distinguirse de los biomas con los que hace frontera (biome-colors.test.mjs).
// i18n: archivo sin textos

/** @type {Readonly<Record<string, string>>} */
export const BIOME_COLORS = Object.freeze({
  // Arena: clara, no naranja.
  desert: '#d3b173',
  beach: '#ddd491',
  // Arena roja, y terracota donde ya no queda arena.
  badlands: '#b55e29',
  eroded_badlands: '#c2875b',
  // Copas verdes y tupidas: el verde más oscuro del mapa, no café olivo.
  dark_forest: '#203911',
  // Agua turbia y pasto verde olivo; el manglar, copas verdes sobre agua verdosa.
  swamp: '#5b6b36',
  mangrove_swamp: '#44704f',
  // El pasto y las hojas más verdes del juego.
  jungle: '#268019',
  sparse_jungle: '#479e3c',
  bamboo_jungle: '#829c26',
  // Hojas de cerezo.
  cherry_grove: '#dfa3bf',
  // Musgo pálido y hojas de roble pálido.
  pale_garden: '#868f88',
  // Pasto y hojas de otoño.
  dappled_forest: '#cc732e',
  // Micelio.
  mushroom_fields: '#8a7284',
  // Abetos sobre nieve.
  snowy_taiga: '#658882',
  grove: '#8bada6',

  // Bajo tierra: solo salen en las listas.
  lush_caves: '#557a2a',
  dripstone_caves: '#7d6556',

  // Las variantes de antes de la 1.18: parten del color de su bioma.
  wooded_hills: '#345c23',
  desert_hills: '#b68f4a',
  desert_lakes: '#e4cfad',
  badlands_plateau: '#9f7154',
  modified_badlands_plateau: '#dab598',
  dark_forest_hills: '#3d7312',
  swamp_hills: '#818a2d',
  jungle_hills: '#276312',
  modified_jungle: '#5c7416',
  modified_jungle_edge: '#7cc062',
  bamboo_jungle_hills: '#6a7d1a',
  mushroom_field_shore: '#a99ba6',
  snowy_taiga_hills: '#4d6e68',
  snowy_taiga_mountains: '#75a598',
});
