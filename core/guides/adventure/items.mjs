// Lo que se puede llevar en "Preparar una aventura". Los nombres son los del juego en español de
// México (docs/guides/adventure.md dice cuáles no se pudieron confirmar).
//
// `link` abre otra guía con eso elegido: los ids de efectos, equipo y minerales son los de esas
// guías (LINK_PARAMS en adventure.test.mjs).

/** En este orden salen en la lista. */

import { perLanguage, t } from '../../i18n/index.mjs';

export const KINDS = Object.freeze(['gear', 'food', 'blocks', 'potions', 'tools']);

/**
 * @typedef {'gear'|'food'|'blocks'|'potions'|'tools'} Kind
 * @typedef {{ id: import('../registry.mjs').GuideId, params: object }} GuideLink
 * @typedef {import('../version.mjs').InVersions & { label: string, kind: Kind, link?: GuideLink }} Item
 */

const enchant = (item) => ({ id: 'enchanting', params: { item } });
const brew = (effect) => ({ id: 'potions', params: { effect } });
const mine = (ore) => ({ id: 'mining', params: { ore } });

/** @type {() => Record<string, Item>} */
export const ITEMS = perLanguage(() => Object.freeze({
  // Equipo
  iron_armor: { label: t('Armadura de hierro'), kind: 'gear', link: mine('iron') },
  diamond_armor: { label: t('Armadura de diamante'), kind: 'gear', link: enchant('chestplate') },
  gold_helmet: { label: t('Casco de oro'), kind: 'gear', since: '1.16' },
  water_helmet: { label: t('Casco con Respiración'), kind: 'gear', link: enchant('helmet') },
  sword: { label: t('Espada'), kind: 'gear', link: enchant('sword') },
  shield: { label: t('Escudo'), kind: 'gear', since: '1.10' },
  bow: { label: t('Arco'), kind: 'gear', link: enchant('bow') },
  arrows: { label: t('Flechas'), kind: 'gear' },

  // Comida
  food: { label: t('Comida'), kind: 'food' },
  golden_apple: { label: t('Manzana de oro'), kind: 'food', link: mine('gold') },
  milk: { label: t('Cubeta de leche'), kind: 'food' },

  // Bloques
  cobblestone: { label: t('Adoquín'), kind: 'blocks' },
  obsidian: { label: t('Obsidiana'), kind: 'blocks', link: mine('diamond') },
  soul_sand: { label: t('Arena de almas'), kind: 'blocks' },
  torches: { label: t('Antorchas'), kind: 'blocks', link: mine('coal') },
  wool: { label: t('Lana'), kind: 'blocks' },

  // Pociones
  fire_resistance: { label: t('Poción de resistencia al fuego'), kind: 'potions', link: brew('fire_resistance') },
  healing: { label: t('Poción de curación'), kind: 'potions', link: brew('healing') },
  night_vision: { label: t('Poción de visión nocturna'), kind: 'potions', link: brew('night_vision') },
  slow_falling: { label: t('Poción de caída lenta'), kind: 'potions', since: '1.6', link: brew('slow_falling') },
  strength: { label: t('Poción de fuerza'), kind: 'potions', link: brew('strength') },
  swiftness: { label: t('Poción de rapidez'), kind: 'potions', link: brew('swiftness') },
  water_breathing: { label: t('Poción de respiración'), kind: 'potions', link: brew('water_breathing') },

  // Útiles
  pickaxe: { label: t('Pico'), kind: 'tools', link: enchant('pickaxe') },
  shovel: { label: t('Pala'), kind: 'tools' },
  axe: { label: t('Hacha'), kind: 'tools' },
  flint_and_steel: { label: t('Pedernal y acero'), kind: 'tools' },
  water_bucket: { label: t('Cubeta con agua'), kind: 'tools' },
  boat: { label: t('Bote'), kind: 'tools' },
  bed: { label: t('Cama'), kind: 'tools' },
  blaze_rod: { label: t('Vara de Blaze'), kind: 'tools' },
  ender_pearl: { label: t('Perla de Ender'), kind: 'tools' },
  ender_eye: { label: t('Ojo de Ender'), kind: 'tools' },
  ender_chest: { label: t('Cofre de Ender'), kind: 'tools' },
  gold_ingot: { label: t('Lingote de oro'), kind: 'tools', link: mine('gold') },
  carved_pumpkin: { label: t('Calabaza tallada'), kind: 'tools' },
  treasure_map: { label: t('Mapa del tesoro'), kind: 'tools' },
  ominous_bottle: { label: t('Botella siniestra'), kind: 'tools', since: '1.21' },
  wither_skull: { label: t('Calavera de esqueleto Wither'), kind: 'tools' },
  totem: { label: t('Tótem de la inmortalidad'), kind: 'tools', since: '1.1' },
}));
