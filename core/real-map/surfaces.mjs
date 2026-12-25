// Qué superficie es cada bloque visto desde arriba, y de qué color se pinta (ADR 0031). Los colores son
// de la app: no salen de las texturas del juego.
//
// En los cuadros se guarda el nombre de la superficie, no el color: si un color cambia, los mapas ya
// leídos también. Un nombre que ya salió en una versión no se quita ni se cambia; se agregan otros.

/**
 * [nombre, qué bloques son, color]. Gana la primera que coincide. 'grass' y 'leaf' se tiñen con el bioma.
 * @type {Array<[string, RegExp, string]>}
 */
const RULES = [
  ['grass', /grass_block|^grass$/, 'grass'],
  ['azalea_leaves_flowered', /leaves_flowered|flowering_azalea/, '#8f8f6a'],
  ['cherry_leaves', /cherry_leaves/, '#e3a5c4'],
  ['pale_oak_leaves', /pale_oak_leaves/, '#8b9489'],
  ['azalea_leaves', /azalea/, '#6b8c35'],
  ['spruce_leaves', /spruce_leaves/, '#3f6443'],
  ['birch_leaves', /birch_leaves/, '#6f9650'],
  ['leaves', /leaves/, 'leaf'],
  ['melon', /melon_block|^melon$/, '#7c9a2e'],
  ['bamboo_wood', /bamboo_(planks|mosaic|block|slab|stairs|trapdoor|door|fence)|stripped_bamboo/, '#c2ac50'],
  ['plant', /^bamboo|waterlily|cactus|sugar|dripleaf|lilac|bush|lily|^slime$|melon_stem|pumpkin_stem|carrots|potatoes|beetroot/, '#5c9440'],
  ['snow', /snow/, '#f2f6f8'],
  ['blue_ice', /blue_ice/, '#7fb0f0'],
  ['ice', /(^|_)ice$/, '#a3c6f3'],
  ['pale_moss', /pale_moss/, '#9aa198'],
  ['moss', /moss_block|moss_carpet/, '#5d7a30'],
  ['mycelium', /mycelium/, '#7d6a72'],
  ['podzol', /podzol/, '#6d4a26'],
  ['coarse_dirt', /coarse_dirt/, '#7b5a3c'],
  ['rooted_dirt', /dirt_with_roots|rooted_dirt/, '#8c6749'],
  ['farmland', /farmland/, '#6b4526'],
  ['path', /grass_path|dirt_path/, '#a48a4c'],
  ['hay', /wheat|hay/, '#cbb03c'],
  ['mangrove_mud', /muddy_mangrove/, '#4c4033'],
  ['mud', /^mud$|soul_sand|soul_soil/, '#3f3c41'],
  ['packed_mud', /packed_mud|mud_brick/, '#8f6b4f'],
  ['dirt', /^dirt/, '#86603f'],
  ['clay', /^clay$/, '#a0a6b2'],
  ['red_sand', /red_sandstone|red_sand|cut_red/, '#c06a2c'],
  ['sand', /sandstone|suspicious_sand|^sand$/, '#dccf9c'],
  ['gravel', /gravel/, '#85807d'],
  ['end_stone', /end_stone|end_brick/, '#dcdfa4'],
  ['purpur', /purpur|chorus/, '#a97ba9'],
  ['white', /^white_|white_wool/, '#d6c3b6'],
  ['light_gray', /^light_gray_|^silver_/, '#97897f'],
  ['light_blue', /^light_blue_/, '#6f8fbd'],
  ['cyan', /^cyan_/, '#4f7277'],
  ['brown', /^brown_(?!mushroom)/, '#6a4530'],
  ['orange', /^orange_/, '#c56a25'],
  ['yellow', /^yellow_/, '#cf9b30'],
  ['pink', /^pink_/, '#c98694'],
  ['magenta', /^magenta_/, '#a5587c'],
  ['purple', /^purple_/, '#764a7c'],
  ['lime', /^lime_/, '#6f9a35'],
  ['red', /^red_(?!mushroom|nether)|^tnt$/, '#a2402f'],
  ['gray', /^gray_/, '#4b4541'],
  ['blue', /^blue_/, '#4a5a9c'],
  ['green', /^green_/, '#5b6f35'],
  ['black', /^black_(?!stone)/, '#2b2523'],
  ['terracotta', /hardened_clay|terracotta/, '#985e44'],
  ['brown_mushroom', /brown_mushroom/, '#94714f'],
  ['red_mushroom', /red_mushroom/, '#bf2d2b'],
  ['mushroom_stem', /mushroom_stem/, '#cbc3b8'],
  ['dead_coral', /^dead_/, '#827b77'],
  ['dark_prismarine', /dark_prismarine/, '#355c4c'],
  ['prismarine', /prismarine|sea_lantern/, '#6aa295'],
  ['copper', /copper/, '#57a083'],
  ['quartz', /quartz|calcite/, '#e6e1d8'],
  ['diorite', /diorite/, '#bfbfc0'],
  ['granite', /granite/, '#99695a'],
  ['andesite', /andesite/, '#8a8b8b'],
  ['tuff', /tuff/, '#6b6d65'],
  ['deepslate', /deepslate|sculk/, '#505054'],
  ['dark_stone', /basalt|blackstone|obsidian|bedrock|coal_block|netherite/, '#45444a'],
  ['nether_brick', /nether_brick|netherrack|magma|nether_wart/, '#4a1c20'],
  ['mossy_stone', /mossy/, '#6c7a58'],
  ['redstone', /redstone_block/, '#a81e09'],
  ['glow', /lava|campfire|lantern|glowstone|shroomlight|froglight|redstone_lamp/, '#f0a83a'],
  ['iron', /iron|anvil|cauldron|hopper/, '#c9c9c6'],
  ['gold', /gold/, '#e8c33c'],
  ['diamond', /diamond/, '#6fd3cb'],
  ['emerald', /emerald/, '#35b35a'],
  ['lapis', /lapis/, '#2f55a4'],
  ['amethyst', /amethyst/, '#8566b5'],
  ['stone', /cobble|stone|infested|_ore$|furnace|smoker|dispenser|dropper|observer/, '#7f7f80'],
  ['resin', /resin/, '#d8611c'],
  ['brick', /brick/, '#985444'],
  ['dark_oak', /dark_oak/, '#4b3219'],
  ['pale_oak', /pale_oak/, '#d9ccc4'],
  ['spruce', /spruce/, '#745330'],
  ['birch', /birch/, '#c6b47c'],
  ['jungle', /jungle/, '#a3764f'],
  ['acacia', /acacia/, '#ad5d32'],
  ['mangrove', /mangrove/, '#773a34'],
  ['cherry', /cherry/, '#dfaca6'],
  ['crimson', /crimson/, '#6b3049'],
  ['warped', /warped/, '#2f6d69'],
  ['oak', /oak|planks|trapdoor|door|chest|barrel|bookshelf|wood|log|fence|ladder|table|lectern|composter|loom|scaffolding|bee_nest|beehive/, '#a28453'],
  ['glass', /glass/, '#b8d6df'],
  ['pumpkin', /pumpkin/, '#c97a1c'],
  ['honey', /honey/, '#e69b2c'],
  ['sponge', /sponge/, '#c3c04a'],
  ['bone', /bone/, '#d8d3b6'],
  ['other', /./, '#807c76'],
];

/** Lo que no tapa lo de abajo: aire, plantas bajas, flores, antorchas, rieles… */
const SEE_THROUGH =
  /^(air|cave_air|void_air|structure_void|barrier|light_block.*|short_grass|tall_grass|tallgrass|fern|large_fern|double_plant|sunflower|rose_bush|peony|.*_(tulip|orchid|bluet|daisy|flower|button|pressure_plate|sign|rail|tripwire|sapling|fungus|propagule|head|skull|banner)|(crimson|warped|hanging)_roots|tripwire_hook|dandelion|poppy|yellow_flower|red_flower|allium|cornflower|oxeye_daisy|azure_bluet|open_eyeblossom|closed_eyeblossom|torchflower.*|torch|.*_torch|.*vines?.*|tripwire|trip_wire|pale_hanging_moss|fire|soul_fire|frog_spawn|deadbush|bush|firefly_bush|leaf_litter|short_dry_grass|tall_dry_grass|cactus_flower|sweet_berry_bush|glow_lichen|pink_petals|wildflowers|web|chain|.*_chain|rail|lever|reeds|sapling|red_mushroom|brown_mushroom|spore_blossom|moving_block|end_rod|frame|glow_frame|redstone_wire|string|resin_clump|sculk_vein|flower_pot|candle|.*_candle|decorated_pot)$/;
const WATER = /^(water|flowing_water|seagrass|kelp|bubble_column|(?!dead_).*coral.*|sea_pickle)$/;

/** El agua se guarda con su profundidad, en estos escalones: el fondo se ve más oscuro. */
const WATER_STEPS = [1, 2, 3, 4, 6, 8, 11, 15, 22];
const DEEPEST = WATER_STEPS[WATER_STEPS.length - 1];

/** Los nombres de las superficies. El 0 es «nada»: el número de un cuadro es el lugar en esta lista. */
export const SURFACES = Object.freeze(['', ...RULES.map((r) => r[0]), ...WATER_STEPS.map((d) => `water:${d}`)]);
const FIRST_WATER = RULES.length + 1;

/** Lo que responde blockKind() si el bloque no tapa nada o es agua. */
export const SEE_THROUGH_BLOCK = 0;
export const WATER_BLOCK = 255;

/** Los bloques de antes de la 1.20, que llevaban el color o el material aparte: [en qué dato, cómo se llaman hoy]. */
const OLD_BLOCKS = {
  wool: ['color', 'wool'], carpet: ['color', 'carpet'], concrete: ['color', 'concrete'], concretePowder: ['color', 'concrete_powder'], concrete_powder: ['color', 'concrete_powder'],
  stained_hardened_clay: ['color', 'terracotta'], shulker_box: ['color', 'shulker_box'],
  planks: ['wood_type', 'planks'], wooden_slab: ['wood_type', 'slab'], log: ['old_log_type', 'log'], log2: ['new_log_type', 'log'], wood: ['wood_type', 'wood'], fence: ['wood_type', 'fence'],
  leaves: ['old_leaf_type', 'leaves'], leaves2: ['new_leaf_type', 'leaves'],
};

/**
 * El nombre de hoy de un bloque.
 * @param {string} name  sin «minecraft:»
 * @param {(key: string) => string|null} state  un dato de texto del bloque
 */
export function modernName(name, state) {
  if (name === 'stone') return state('stone_type')?.replace('_smooth', '') ?? name;
  if (name === 'dirt') return state('dirt_type') === 'coarse' ? 'coarse_dirt' : name;
  if (name === 'sand') return state('sand_type') === 'red' ? 'red_sand' : name;
  const old = Object.hasOwn(OLD_BLOCKS, name) ? OLD_BLOCKS[name] : null;
  const value = old && state(old[0]);
  return value ? `${value}_${old[1]}` : name;
}

/** @type {Map<string, number>} */
const kinds = new Map();
/**
 * Qué es un bloque visto desde arriba: el lugar de su superficie en SURFACES, SEE_THROUGH_BLOCK o WATER_BLOCK.
 * @param {string} name  sin «minecraft:»
 */
export function blockKind(name) {
  let kind = kinds.get(name);
  if (kind === undefined) {
    kind = SEE_THROUGH.test(name) ? SEE_THROUGH_BLOCK : WATER.test(name) ? WATER_BLOCK : RULES.findIndex((r) => r[1].test(name)) + 1;
    if (kinds.size < 20_000) kinds.set(name, kind);
  }
  return kind;
}

/** La superficie del agua con esa profundidad, en bloques. */
export function waterSurface(depth) {
  let step = 0;
  while (step < WATER_STEPS.length - 1 && depth > WATER_STEPS[step]) step++;
  return FIRST_WATER + step;
}

// ---------------------------------------------------------------- colores

/** @typedef {[number, number, number]} Rgb */

const hex = (h) => /** @type {Rgb} */ ([1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));
const COLORS = new Map(RULES.map(([name, , color]) => [name, color[0] === '#' ? hex(color) : color]));
const OTHER = hex('#807c76');

/** El pasto de cada bioma; los demás usan PLAIN_GRASS. */
const PLAIN_GRASS = /** @type {Rgb} */ ([122, 172, 78]);
/** @type {Record<string, Rgb>} */
const GRASS = {
  desert: [190, 183, 85], savanna: [189, 180, 86], savanna_plateau: [189, 180, 86], windswept_savanna: [189, 180, 86],
  badlands: [160, 146, 80], wooded_badlands: [160, 146, 80], eroded_badlands: [160, 146, 80],
  swamp: [106, 112, 57], mangrove_swamp: [106, 125, 57],
  jungle: [89, 178, 60], sparse_jungle: [100, 178, 63], bamboo_jungle: [89, 178, 60],
  taiga: [123, 149, 121], old_growth_spruce_taiga: [120, 155, 100], old_growth_pine_taiga: [120, 155, 100],
  snowy_plains: [128, 160, 140], snowy_taiga: [128, 160, 140],
  cherry_grove: [150, 200, 90], pale_garden: [122, 130, 118], dark_forest: [85, 135, 55], meadow: [131, 187, 109], mushroom_fields: [90, 185, 70],
};
const LEAF = 0.72;

/** ¿Es agua? La luz del terreno no le cambia el color. */
export const isWater = (surface) => surface.startsWith('water:');

/**
 * El color de una superficie en un bioma, sin sombra. Una superficie que esta versión no conoce sale gris.
 * @param {string} surface  @param {string} biome @returns {Rgb}
 */
export function surfaceColor(surface, biome) {
  if (isWater(surface)) {
    const k = Math.min(1, (Number(surface.slice(6)) || 1) / DEEPEST);
    return [70 - 38 * k, 128 - 58 * k, 196 - 58 * k];
  }
  const color = COLORS.get(surface) ?? OTHER;
  if (typeof color !== 'string') return color;
  const grass = Object.hasOwn(GRASS, biome) ? GRASS[biome] : PLAIN_GRASS;
  return color === 'leaf' ? /** @type {Rgb} */ (grass.map((v) => v * LEAF)) : grass;
}
