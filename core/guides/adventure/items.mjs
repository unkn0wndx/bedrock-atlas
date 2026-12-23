// Lo que se puede llevar en "Preparar una aventura". Los nombres son los del juego en español de
// México (docs/guides/adventure.md dice cuáles no se pudieron confirmar).
//
// `link` abre otra guía con eso elegido: los ids de efectos, equipo y minerales son los de esas
// guías (LINK_PARAMS en adventure.test.mjs).

/** En este orden salen en la lista. */
export const KINDS = Object.freeze(['gear', 'food', 'blocks', 'potions', 'tools']);

/**
 * @typedef {'gear'|'food'|'blocks'|'potions'|'tools'} Kind
 * @typedef {{ id: import('../registry.mjs').GuideId, params: object }} GuideLink
 * @typedef {import('../version.mjs').InVersions & { label: string, kind: Kind, link?: GuideLink }} Item
 */

const enchant = (item) => ({ id: 'enchanting', params: { item } });
const brew = (effect) => ({ id: 'potions', params: { effect } });
const mine = (ore) => ({ id: 'mining', params: { ore } });

/** @type {Record<string, Item>} */
export const ITEMS = Object.freeze({
  // Equipo
  iron_armor: { label: 'Armadura de hierro', kind: 'gear', link: mine('iron') },
  diamond_armor: { label: 'Armadura de diamante', kind: 'gear', link: enchant('chestplate') },
  gold_helmet: { label: 'Casco de oro', kind: 'gear', since: '1.16' },
  water_helmet: { label: 'Casco con Respiración', kind: 'gear', link: enchant('helmet') },
  sword: { label: 'Espada', kind: 'gear', link: enchant('sword') },
  shield: { label: 'Escudo', kind: 'gear', since: '1.10' },
  bow: { label: 'Arco', kind: 'gear', link: enchant('bow') },
  arrows: { label: 'Flechas', kind: 'gear' },

  // Comida
  food: { label: 'Comida', kind: 'food' },
  golden_apple: { label: 'Manzana de oro', kind: 'food', link: mine('gold') },
  milk: { label: 'Cubeta de leche', kind: 'food' },

  // Bloques
  cobblestone: { label: 'Adoquín', kind: 'blocks' },
  obsidian: { label: 'Obsidiana', kind: 'blocks', link: mine('diamond') },
  soul_sand: { label: 'Arena de almas', kind: 'blocks' },
  torches: { label: 'Antorchas', kind: 'blocks', link: mine('coal') },
  wool: { label: 'Lana', kind: 'blocks' },

  // Pociones
  fire_resistance: { label: 'Poción de resistencia al fuego', kind: 'potions', link: brew('fire_resistance') },
  healing: { label: 'Poción de curación', kind: 'potions', link: brew('healing') },
  night_vision: { label: 'Poción de visión nocturna', kind: 'potions', link: brew('night_vision') },
  slow_falling: { label: 'Poción de caída lenta', kind: 'potions', since: '1.6', link: brew('slow_falling') },
  strength: { label: 'Poción de fuerza', kind: 'potions', link: brew('strength') },
  swiftness: { label: 'Poción de rapidez', kind: 'potions', link: brew('swiftness') },
  water_breathing: { label: 'Poción de respiración', kind: 'potions', link: brew('water_breathing') },

  // Útiles
  pickaxe: { label: 'Pico', kind: 'tools', link: enchant('pickaxe') },
  shovel: { label: 'Pala', kind: 'tools' },
  axe: { label: 'Hacha', kind: 'tools' },
  flint_and_steel: { label: 'Pedernal y acero', kind: 'tools' },
  water_bucket: { label: 'Cubeta con agua', kind: 'tools' },
  boat: { label: 'Bote', kind: 'tools' },
  bed: { label: 'Cama', kind: 'tools' },
  blaze_rod: { label: 'Vara de Blaze', kind: 'tools' },
  ender_pearl: { label: 'Perla de Ender', kind: 'tools' },
  ender_eye: { label: 'Ojo de Ender', kind: 'tools' },
  ender_chest: { label: 'Cofre de Ender', kind: 'tools' },
  gold_ingot: { label: 'Lingote de oro', kind: 'tools', link: mine('gold') },
  carved_pumpkin: { label: 'Calabaza tallada', kind: 'tools' },
  treasure_map: { label: 'Mapa del tesoro', kind: 'tools' },
  ominous_bottle: { label: 'Botella siniestra', kind: 'tools', since: '1.21' },
  wither_skull: { label: 'Calavera de esqueleto Wither', kind: 'tools' },
  totem: { label: 'Tótem de la inmortalidad', kind: 'tools', since: '1.1' },
});
