// La tabla de intercambios de Bedrock. De aquí salen las tres vistas de la guía: lo que buscas,
// lo que tienes de sobra y cada oficio. De dónde salen los números: docs/guides/villagers.md.
//
// Los precios son los de base: en el juego suben con la demanda y bajan con los descuentos.

/**
 * @typedef {object} Part
 * @property {string} item  llave de ITEMS
 * @property {number} n
 * @property {number} [max]  si el precio cambia de un aldeano a otro, el más alto
 *
 * @typedef {object} TradeExtra
 * @property {[number, number]} [odds]  a cuántos les toca: [1, 2] es uno de cada dos. Sin esto, a todos
 * @property {boolean} [best]    de los que convienen
 * @property {string} [easy]     fácil para ganar esmeraldas: por qué
 * @property {string} [note]
 * @property {string[]} [types]  solo aldeanos de estos lugares (VILLAGER_TYPES)
 * @property {string} [since]    ver core/guides/version.mjs
 * @property {string} [until]
 *
 * @typedef {{ job: string, level: number|null, give: Part[], get: Part } & TradeExtra} Trade
 */

import { perLanguage, t } from '../../i18n/index.mjs';

const EMERALD = 'emerald';
const TRADER = 'wandering_trader';

/** El aldeano compra: das `n` y recibes esmeraldas. */
function buys(job, level, item, n, extra = {}, emeralds = 1) {
  return { job, level, give: [{ item, n }], get: { item: EMERALD, n: emeralds }, ...extra };
}

/** El aldeano vende: das esmeraldas (y a veces algo más) y recibes `n`. */
function sells(job, level, item, price, { n = 1, plus, ...extra } = {}) {
  return { job, level, give: [{ item: EMERALD, n: price }, ...(plus ? [plus] : [])], get: { item, n }, ...extra };
}

/** Lo encantado cuesta el precio de base más el nivel del encantamiento, de 5 a 19. */
function enchanted(job, level, item, base, extra = {}) {
  const trade = sells(job, level, item, base + 5, { note: t('Ya viene encantado.'), ...extra });
  trade.give[0].max = base + 19;
  return trade;
}

function enchantedBook(level, odds) {
  const trade = sells('librarian', level, 'enchanted_book', 5, { plus: { item: 'book', n: 1 }, odds, best: true, note: t('El precio depende del encantamiento y su nivel.') });
  trade.give[0].max = 64;
  return trade;
}

function map(level, item, price, extra) {
  return sells('cartographer', level, item, price, { plus: { item: 'compass', n: 1 }, ...extra });
}

// La última versión antes de un cambio: 1.21.69 y 26.9 no salieron, pero dejan dentro los
// parches de la 1.21.60 (1.21.61, 1.21.62…) y de la 26.0.
const BEFORE_1_21_70 = '1.21.69';
const BEFORE_26_10 = '26.9';

const HALF = [1, 2];

/** @type {() => readonly Trade[]} */
export const TRADES = perLanguage(() => Object.freeze([
  // ---------- Bibliotecario ----------
  buys('librarian', 1, 'paper', 24, { best: true, easy: t('3 cañas de azúcar dan 3 papeles.') }),
  enchantedBook(1, HALF),
  sells('librarian', 1, 'bookshelf', 9, { odds: HALF }),
  buys('librarian', 2, 'book', 4, { best: true }),
  enchantedBook(2, HALF),
  sells('librarian', 2, 'lantern', 1, { odds: HALF }),
  buys('librarian', 3, 'ink_sac', 5),
  enchantedBook(3, HALF),
  sells('librarian', 3, 'glass', 1, { n: 4, odds: HALF, best: true }),
  buys('librarian', 4, 'writable_book', 2, { note: t('No se apilan: van uno en cada espacio.') }),
  enchantedBook(4, [1, 3]),
  sells('librarian', 4, 'compass', 4, { odds: [1, 3] }),
  sells('librarian', 4, 'clock', 5, { odds: [1, 3] }),
  sells('librarian', 5, 'name_tag', 20, { until: BEFORE_26_10, best: true }),
  sells('librarian', 5, 'candle', 3, { since: '26.10', note: t('Casi siempre roja: a 1 de cada 4 le toca amarilla.') }),

  // ---------- Granjero ----------
  buys('farmer', 1, 'wheat', 20, { odds: [1, 4], best: true, easy: t('Siémbralo junto a la aldea.') }),
  buys('farmer', 1, 'potato', 26, { odds: [1, 4], best: true, easy: t('Siémbrala junto a la aldea.') }),
  buys('farmer', 1, 'carrot', 22, { odds: [1, 4], best: true, easy: t('Siémbrala junto a la aldea.') }),
  buys('farmer', 1, 'beetroot', 15, { odds: [1, 4], best: true, easy: t('Siémbralo junto a la aldea.') }),
  sells('farmer', 1, 'bread', 1, { n: 6, best: true }),
  buys('farmer', 2, 'pumpkin', 6, { best: true, easy: t('Crece sola: no hay que volver a sembrar.') }),
  sells('farmer', 2, 'pumpkin_pie', 1, { n: 4, odds: HALF }),
  sells('farmer', 2, 'apple', 1, { n: 4, odds: HALF }),
  buys('farmer', 3, 'melon_block', 4, { best: true, easy: t('Crece sola: no hay que volver a sembrar.') }),
  sells('farmer', 3, 'cookie', 3, { n: 18 }),
  sells('farmer', 4, 'suspicious_stew', 1, { since: '1.13', note: t('En Bedrock siempre te da visión nocturna.') }),
  sells('farmer', 4, 'cake', 1),
  sells('farmer', 5, 'golden_carrot', 3, { n: 3, odds: HALF, best: true, note: t('De lo que más llena.') }),
  sells('farmer', 5, 'glistering_melon', 4, { n: 3, odds: HALF, note: t('Para pociones de curación.') }),

  // ---------- Flechero ----------
  buys('fletcher', 1, 'stick', 32, { best: true, easy: t('4 troncos dan 32 palos.') }),
  sells('fletcher', 1, 'arrow', 1, { n: 16, odds: HALF, best: true }),
  sells('fletcher', 1, 'flint', 1, { n: 10, plus: { item: 'gravel', n: 10 }, odds: HALF }),
  buys('fletcher', 2, 'flint', 26, { best: true }),
  sells('fletcher', 2, 'bow', 2),
  buys('fletcher', 3, 'string', 14, { best: true }),
  sells('fletcher', 3, 'crossbow', 3),
  buys('fletcher', 4, 'feather', 24, { best: true }),
  enchanted('fletcher', 4, 'bow', 2, { best: true }),
  buys('fletcher', 5, 'tripwire_hook', 8),
  enchanted('fletcher', 5, 'crossbow', 3, { odds: HALF, note: t('Ya viene encantada.') }),
  sells('fletcher', 5, 'tipped_arrow', 2, { n: 5, plus: { item: 'arrow', n: 5 }, odds: HALF, note: t('Cada flechero vende un solo efecto.') }),

  // ---------- Clérigo ----------
  buys('cleric', 1, 'rotten_flesh', 32, { best: true, easy: t('La sueltan los zombis.') }),
  sells('cleric', 1, 'redstone', 1, { n: 2 }),
  buys('cleric', 2, 'gold_ingot', 3, { best: true }),
  sells('cleric', 2, 'lapis_lazuli', 1),
  buys('cleric', 3, 'rabbit_foot', 2),
  sells('cleric', 3, 'glowstone', 4),
  buys('cleric', 4, 'turtle_scute', 4, { odds: HALF }),
  buys('cleric', 4, 'glass_bottle', 9, { odds: HALF }),
  sells('cleric', 4, 'ender_pearl', 5, { best: true, note: t('Para llegar al End sin buscar endermans.') }),
  buys('cleric', 5, 'nether_wart', 22, { best: true }),
  sells('cleric', 5, 'experience_bottle', 3, { best: true, note: t('Da experiencia al romperla.') }),

  // ---------- Armero ----------
  buys('armorer', 1, 'coal', 15, { best: true, easy: t('Lo sacas al minar.') }),
  sells('armorer', 1, 'iron_helmet', 5, { odds: [1, 4] }),
  sells('armorer', 1, 'iron_chestplate', 9, { odds: [1, 4] }),
  sells('armorer', 1, 'iron_leggings', 7, { odds: [1, 4] }),
  sells('armorer', 1, 'iron_boots', 4, { odds: [1, 4] }),
  buys('armorer', 2, 'iron_ingot', 4, { best: true, easy: t('De lo mejor si tienes una granja de hierro.') }),
  sells('armorer', 2, 'bell', 36, { odds: [1, 3] }),
  sells('armorer', 2, 'chainmail_leggings', 3, { odds: [1, 3] }),
  sells('armorer', 2, 'chainmail_boots', 1, { odds: [1, 3] }),
  buys('armorer', 3, 'lava_bucket', 1),
  buys('armorer', 3, 'diamond', 1),
  sells('armorer', 3, 'chainmail_helmet', 1, { odds: [1, 3] }),
  sells('armorer', 3, 'chainmail_chestplate', 4, { odds: [1, 3] }),
  sells('armorer', 3, 'shield', 5, { odds: [1, 3] }),
  enchanted('armorer', 4, 'diamond_leggings', 14, { odds: HALF, best: true, note: t('Ya vienen encantadas.') }),
  enchanted('armorer', 4, 'diamond_boots', 8, { odds: HALF, best: true, note: t('Ya vienen encantadas.') }),
  enchanted('armorer', 5, 'diamond_helmet', 8, { odds: HALF, best: true }),
  enchanted('armorer', 5, 'diamond_chestplate', 16, { odds: HALF, best: true, note: t('Ya viene encantada.') }),

  // ---------- Ferretero ----------
  buys('toolsmith', 1, 'coal', 15, { best: true, easy: t('Lo sacas al minar.') }),
  sells('toolsmith', 1, 'stone_axe', 1, { odds: [1, 4] }),
  sells('toolsmith', 1, 'stone_shovel', 1, { odds: [1, 4] }),
  sells('toolsmith', 1, 'stone_pickaxe', 1, { odds: [1, 4] }),
  sells('toolsmith', 1, 'stone_hoe', 1, { odds: [1, 4] }),
  buys('toolsmith', 2, 'iron_ingot', 4, { best: true, easy: t('De lo mejor si tienes una granja de hierro.') }),
  sells('toolsmith', 2, 'bell', 36),
  buys('toolsmith', 3, 'flint', 30),
  enchanted('toolsmith', 3, 'iron_axe', 1, { odds: [1, 4], note: t('Ya viene encantada.') }),
  enchanted('toolsmith', 3, 'iron_shovel', 2, { odds: [1, 4], note: t('Ya viene encantada.') }),
  enchanted('toolsmith', 3, 'iron_pickaxe', 3, { odds: [1, 4] }),
  sells('toolsmith', 3, 'diamond_hoe', 4, { odds: [1, 4], note: t('Sin encantar.') }),
  buys('toolsmith', 4, 'diamond', 1),
  enchanted('toolsmith', 4, 'diamond_axe', 12, { odds: HALF, best: true, note: t('Ya viene encantada.') }),
  enchanted('toolsmith', 4, 'diamond_shovel', 5, { odds: HALF, best: true, note: t('Ya viene encantada.') }),
  enchanted('toolsmith', 5, 'diamond_pickaxe', 13, { best: true }),

  // ---------- Herrero de armas ----------
  buys('weaponsmith', 1, 'coal', 15, { best: true, easy: t('Lo sacas al minar.') }),
  sells('weaponsmith', 1, 'iron_axe', 3, { note: t('Sin encantar.') }),
  enchanted('weaponsmith', 1, 'iron_sword', 2, { note: t('Ya viene encantada.') }),
  buys('weaponsmith', 2, 'iron_ingot', 4, { best: true, easy: t('De lo mejor si tienes una granja de hierro.') }),
  sells('weaponsmith', 2, 'bell', 36),
  buys('weaponsmith', 3, 'flint', 24),
  buys('weaponsmith', 4, 'diamond', 1),
  enchanted('weaponsmith', 4, 'diamond_axe', 12, { best: true, note: t('Ya viene encantada.') }),
  enchanted('weaponsmith', 5, 'diamond_sword', 8, { best: true, note: t('Ya viene encantada.') }),

  // ---------- Albañil ----------
  buys('mason', 1, 'clay_ball', 10, { best: true, easy: t('Está bajo el agua de ríos y lagos: 4 bolas por bloque.') }),
  sells('mason', 1, 'brick', 1, { n: 10 }),
  buys('mason', 2, 'stone', 20, { best: true, easy: t('Piedra, no adoquín: cuécelo en el horno.') }),
  sells('mason', 2, 'chiseled_stone_bricks', 1, { n: 4 }),
  buys('mason', 3, 'stone_kinds', 16, { best: true, note: t('Cada albañil compra una sola de las tres.') }),
  sells('mason', 3, 'polished_stone', 1, { n: 4, odds: [3, 4], note: t('Cada albañil vende uno solo.') }),
  sells('mason', 3, 'dripstone_block', 1, { n: 4, odds: [1, 4], since: '1.17' }),
  buys('mason', 4, 'quartz', 12, { best: true }),
  sells('mason', 4, 'terracotta', 1, { note: t('De un solo color por albañil.') }),
  sells('mason', 5, 'quartz_block', 1, { best: true, note: t('A la mitad le toca el bloque y a la otra, el pilar.') }),

  // ---------- Cartógrafo ----------
  buys('cartographer', 1, 'paper', 24, { best: true, easy: t('3 cañas de azúcar dan 3 papeles.') }),
  sells('cartographer', 1, 'empty_map', 7),
  buys('cartographer', 2, 'glass_pane', 11, { best: true, note: t('6 de cristal dan 16 paneles. Desde la 1.21.70 no les toca a todos.') }),
  map(2, 'map_village_plains', 8, { since: '1.21.70', types: ['desert', 'savanna', 'snow', 'taiga'] }),
  map(2, 'map_village_desert', 8, { since: '1.21.70', types: ['savanna', 'jungle'] }),
  map(2, 'map_village_savanna', 8, { since: '1.21.70', types: ['plains', 'desert', 'jungle'] }),
  map(2, 'map_village_taiga', 8, { since: '1.21.70', types: ['plains', 'snow', 'swamp'] }),
  map(2, 'map_village_snowy', 8, { since: '1.21.70', types: ['taiga', 'swamp'] }),
  map(2, 'map_jungle_temple', 8, { since: '1.21.70', types: ['desert', 'savanna', 'swamp'] }),
  map(2, 'map_swamp_hut', 8, { since: '1.21.70', types: ['snow', 'taiga', 'jungle'] }),
  map(2, 'map_monument', 13, { until: BEFORE_1_21_70 }),
  buys('cartographer', 3, 'compass', 1, { until: BEFORE_1_21_70 }),
  buys('cartographer', 3, 'compass', 1, { since: '1.21.70', odds: [2, 3] }),
  map(3, 'map_monument', 13, { since: '1.21.70', odds: [2, 3] }),
  map(3, 'map_trial_chambers', 12, { since: '1.21', until: BEFORE_1_21_70, best: true }),
  map(3, 'map_trial_chambers', 12, { since: '1.21.70', odds: [2, 3], best: true }),
  map(3, 'map_mansion', 14, { until: BEFORE_1_21_70, best: true }),
  sells('cartographer', 4, 'item_frame', 7, { until: BEFORE_1_21_70 }),
  sells('cartographer', 4, 'item_frame', 7, { since: '1.21.70', note: t('No les toca a todos.') }),
  sells('cartographer', 4, 'banner', 3, { until: BEFORE_1_21_70, note: t('De un color al azar.') }),
  sells('cartographer', 4, 'banner', 2, { since: '1.21.70', note: t('Los colores dependen de dónde es el aldeano.') }),
  sells('cartographer', 5, 'globe_banner_pattern', 8),
  map(5, 'map_mansion', 14, { since: '1.21.70', best: true }),

  // ---------- Carnicero ----------
  buys('butcher', 1, 'chicken', 14, { odds: [1, 3], best: true }),
  buys('butcher', 1, 'rabbit', 4, { odds: [1, 3], best: true }),
  buys('butcher', 1, 'porkchop', 7, { odds: [1, 3], best: true }),
  sells('butcher', 1, 'rabbit_stew', 1),
  buys('butcher', 2, 'coal', 15, { best: true, easy: t('Lo sacas al minar.') }),
  sells('butcher', 2, 'cooked_porkchop', 1, { n: 5, odds: HALF, best: true }),
  sells('butcher', 2, 'cooked_chicken', 1, { n: 8, odds: HALF, best: true }),
  buys('butcher', 3, 'mutton', 7, { odds: HALF }),
  buys('butcher', 3, 'beef', 10, { odds: HALF }),
  buys('butcher', 4, 'dried_kelp_block', 10, { best: true }),
  buys('butcher', 5, 'sweet_berries', 10, { best: true }),

  // ---------- Pescador ----------
  buys('fisherman', 1, 'string', 20, { odds: HALF, best: true, easy: t('La sueltan las arañas.') }),
  buys('fisherman', 1, 'coal', 10, { odds: HALF, best: true, easy: t('Pide menos carbón que los demás.') }),
  sells('fisherman', 1, 'cod_bucket', 3, { odds: HALF }),
  sells('fisherman', 1, 'cooked_cod', 1, { n: 6, plus: { item: 'cod', n: 6 }, odds: HALF }),
  buys('fisherman', 2, 'cod', 15, { best: true }),
  sells('fisherman', 2, 'campfire', 2, { odds: HALF }),
  sells('fisherman', 2, 'cooked_salmon', 1, { n: 6, plus: { item: 'salmon', n: 6 }, odds: HALF }),
  buys('fisherman', 3, 'salmon', 13, { best: true }),
  enchanted('fisherman', 3, 'fishing_rod', 3, { note: t('Ya viene encantada.') }),
  buys('fisherman', 4, 'tropical_fish', 6),
  buys('fisherman', 5, 'pufferfish', 4),
  buys('fisherman', 5, 'boat', 1, {
    best: true,
    note: t('La madera depende de dónde es: roble en llanuras, abeto en nieve y taiga, jungla en desierto y selva, acacia en sabana, roble oscuro en pantano.'),
  }),

  // ---------- Pastor ----------
  buys('shepherd', 1, 'wool', 18, { best: true, easy: t('Cada oveja da de 1 a 3 al esquilarla.'), note: t('Blanca, gris, marrón o negra: cada pastor compra un solo color.') }),
  sells('shepherd', 1, 'shears', 2),
  buys('shepherd', 2, 'dye', 12, { note: t('Un solo color: negro, gris, verde lima, celeste o blanco.') }),
  sells('shepherd', 2, 'wool', 1, { odds: HALF, note: t('De un color al azar.') }),
  sells('shepherd', 2, 'carpet', 1, { n: 4, odds: HALF, note: t('De un color al azar.') }),
  buys('shepherd', 3, 'dye', 12, { note: t('Un solo color: rojo, gris claro, rosa, amarillo o naranja.') }),
  sells('shepherd', 3, 'bed', 3, { note: t('De un color al azar.') }),
  buys('shepherd', 4, 'dye', 12, { note: t('Un solo color: verde, marrón, azul, morado, cian o magenta.') }),
  sells('shepherd', 4, 'banner', 3, { note: t('De un color al azar.') }),
  sells('shepherd', 5, 'painting', 2, { n: 3, best: true }),

  // ---------- Curtidor ----------
  buys('leatherworker', 1, 'leather', 6, { best: true }),
  sells('leatherworker', 1, 'leather_leggings', 3, { odds: HALF }),
  sells('leatherworker', 1, 'leather_chestplate', 7, { odds: HALF }),
  buys('leatherworker', 2, 'flint', 26, { best: true }),
  sells('leatherworker', 2, 'leather_helmet', 5, { odds: HALF }),
  sells('leatherworker', 2, 'leather_boots', 4, { odds: HALF }),
  buys('leatherworker', 3, 'rabbit_hide', 9),
  sells('leatherworker', 3, 'leather_chestplate', 7),
  buys('leatherworker', 4, 'turtle_scute', 4),
  sells('leatherworker', 4, 'leather_horse_armor', 6),
  sells('leatherworker', 5, 'saddle', 6, { odds: HALF, best: true }),
  sells('leatherworker', 5, 'leather_helmet', 5, { odds: HALF }),

  // ---------- Comerciante errante: no todo lo que vende, solo lo que aporta ----------
  buys(TRADER, null, 'fermented_spider_eye', 1, { since: '1.21.70', best: true }, 3),
  buys(TRADER, null, 'milk_bucket', 1, { since: '1.21.70', best: true }, 2),
  buys(TRADER, null, 'water_bucket', 1, { since: '1.21.70', best: true }, 2),
  buys(TRADER, null, 'water_bottle', 1, { since: '1.21.70', best: true }),
  buys(TRADER, null, 'baked_potato', 4, { since: '1.21.70' }),
  buys(TRADER, null, 'hay_block', 1, { since: '1.21.70' }),
  sells(TRADER, null, 'name_tag', 1, { since: '26.10', best: true }),
  sells(TRADER, null, 'nautilus_shell', 5, { best: true, note: t('Junta 8 para un conducto.') }),
  sells(TRADER, null, 'slime_ball', 4, { best: true }),
  sells(TRADER, null, 'log', 1, { n: 8, since: '1.21.70', best: true, note: t('De un solo tipo de árbol.') }),
  sells(TRADER, null, 'sapling', 5, { best: true, note: t('Sirve si ese árbol te queda lejos.') }),
  sells(TRADER, null, 'gunpowder', 1, { until: BEFORE_1_21_70 }),
  sells(TRADER, null, 'gunpowder', 1, { n: 4, since: '1.21.70', best: true }),
  sells(TRADER, null, 'packed_ice', 3, { until: BEFORE_1_21_70 }),
  sells(TRADER, null, 'packed_ice', 1, { since: '1.21.70', best: true }),
  sells(TRADER, null, 'blue_ice', 6),
  enchanted(TRADER, null, 'iron_pickaxe', 1, { since: '1.21.70' }),
  sells(TRADER, null, 'invisibility_potion', 5, { since: '1.21.70' }),
  sells(TRADER, null, 'tropical_fish_bucket', 5, { until: BEFORE_1_21_70 }),
  sells(TRADER, null, 'tropical_fish_bucket', 3, { since: '1.21.70', note: t('Para criar ajolotes.') }),
  sells(TRADER, null, 'glowstone', 2),
  sells(TRADER, null, 'sand', 1, { n: 8 }),
]));

/** true si se paga con esmeraldas: lo que "vende" el aldeano. */
export function isSale(trade) {
  return trade.get.item !== EMERALD;
}
