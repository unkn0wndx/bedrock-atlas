// Lo que la gente busca y no se sabe dónde sale. No están todos los objetos del juego: los
// minerales tienen su guía (mining) y lo que venden los aldeanos, la suya (villagers).
//
// `match` dice con qué nombres sale en las tablas oficiales, que cambiaron con las versiones; lo
// usa scripts/loot-tables.mjs. `other` son otras formas de tenerlo, sin tabla de botín.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * @typedef {'treasure'|'travel'|'books'|'discs'|'patterns'|'trims'} ItemGroup
 *
 * @typedef {object} Match
 * @property {string[]} ids
 * @property {number} [data]      cuál de los que comparten nombre
 * @property {string} [enchant]   solo si trae ese encantamiento
 * @property {true} [enchanted]   solo si trae alguno
 *
 * @typedef {import('../version.mjs').InVersions & {
 *   text: string,
 *   group?: string,                          GROUPS: con su dibujo y su botón
 *   want?: string,                           como en Source: solo donde haya eso adentro
 *   guide?: { id: string, params: object },  la guía que lo explica
 * }} OtherWay
 *
 * @typedef {object} LootItem
 * @property {string} id
 * @property {string} name        el del juego
 * @property {ItemGroup} group
 * @property {string} [words]     otras palabras con las que se busca
 * @property {string} [use]       para qué sirve
 * @property {Match} match
 * @property {OtherWay[]} [other]
 */

export const ITEM_GROUPS = perLanguage(() => Object.freeze([
  { id: 'treasure', label: t('Tesoros') },
  { id: 'travel', label: t('Animales y viaje') },
  { id: 'books', label: t('Libros') },
  { id: 'discs', label: t('Discos de música') },
  { id: 'patterns', label: t('Diseños de estandarte') },
  { id: 'trims', label: t('Plantillas de herrería') },
]));

const trim = (id, name, words) => ({ id: `${id}_trim`, name, words, group: 'trims', match: { ids: [`${id}_armor_trim_smithing_template`] } });
const disc = (id, name, words, ids) => ({ id: `disc_${id}`, name, words, group: 'discs', match: { ids } });

/** @type {() => readonly LootItem[]} */
export const LOOT_ITEMS = perLanguage(() => Object.freeze([
  {
    id: 'enchanted_golden_apple',
    name: t('Manzana dorada encantada'),
    words: t('notch manzana de oro encantada'),
    group: 'treasure',
    use: t('No se puede fabricar: solo se encuentra.'),
    match: { ids: ['enchanted_golden_apple', 'appleEnchanted'] },
  },
  {
    id: 'golden_apple',
    name: t('Manzana de oro'),
    words: t('manzana dorada curar aldeano zombi'),
    group: 'treasure',
    match: { ids: ['golden_apple'] },
    other: [{ text: t('También se fabrica: una manzana y ocho lingotes de oro.') }],
  },
  {
    id: 'totem',
    name: t('Tótem de la inmortalidad'),
    words: t('totem de inmortalidad revivir'),
    group: 'treasure',
    use: t('Te salva de morir una vez si lo llevas en la mano.'),
    match: { ids: ['totem', 'totem_of_undying'] },
  },
  {
    id: 'elytra',
    name: t('Elytra'),
    words: t('elitros alas volar planear'),
    group: 'treasure',
    match: { ids: ['elytra'] },
    other: [{ group: 'end_city', want: 'ship', text: t('En un marco, dentro del barco del End: una por barco. No todas las ciudades tienen barco.') }],
  },
  {
    id: 'netherite_ingot',
    name: t('Lingote de Netherita'),
    words: t('inframundita'),
    group: 'treasure',
    match: { ids: ['netherite_ingot'] },
    other: [{ text: t('También se fabrica: cuatro fragmentos de netherita y cuatro lingotes de oro.'), guide: { id: 'mining', params: { ore: 'ancient_debris' } } }],
  },
  {
    id: 'heavy_core',
    name: t('Núcleo pesado'),
    words: t('maza mazo'),
    group: 'treasure',
    use: t('Con una vara de vorágine se hace la maza.'),
    match: { ids: ['heavy_core'] },
  },
  {
    id: 'trident',
    name: t('Tridente'),
    words: t('ahogado'),
    group: 'treasure',
    match: { ids: ['trident'] },
    other: [{ group: 'drowned', text: t('Solo si ves que lleva uno: lo suelta el 25 % de las veces. Aparecen con tridente 6 de cada 100.') }],
  },
  {
    id: 'heart_of_the_sea',
    name: t('Corazón del Mar'),
    words: t('conducto cofre del tesoro'),
    group: 'treasure',
    use: t('Con ocho caparazones de nautilo se hace un conducto.'),
    match: { ids: ['heart_of_the_sea'] },
  },
  {
    id: 'nautilus_shell',
    name: t('Caparazón de nautilo'),
    words: t('concha conducto'),
    group: 'treasure',
    match: { ids: ['nautilus_shell'] },
  },
  {
    id: 'shulker_shell',
    name: t('Coraza de Shulker'),
    words: t('caja de shulker caparazón'),
    group: 'treasure',
    use: t('Con dos y un cofre se hace una caja de Shulker.'),
    match: { ids: ['shulker_shell'] },
  },
  {
    id: 'echo_shard',
    name: t('Fragmento resonante'),
    words: t('brujula de recuperacion eco'),
    group: 'treasure',
    use: t('Con ocho y una brújula se hace la brújula de recuperación.'),
    match: { ids: ['echo_shard'] },
  },
  {
    id: 'wither_skull',
    name: t('Calavera de esqueleto Wither'),
    words: t('cabeza craneo invocar wither'),
    group: 'treasure',
    use: t('Con tres se invoca al Wither.'),
    match: { ids: ['skull', 'wither_skeleton_skull'], data: 1 },
    other: [{ text: t('Botín III sube la probabilidad a 8.5 %.') }],
  },
  {
    id: 'sponge',
    name: t('Esponja'),
    words: t('esponja mojada secar agua'),
    group: 'treasure',
    match: { ids: ['wet_sponge', 'sponge'] },
    other: [{ group: 'monument', text: t('Algunos monumentos tienen además un cuarto con esponjas en el techo.') }],
  },
  {
    id: 'sniffer_egg',
    name: t('Huevo de rastreador'),
    words: t('sniffer olfateador'),
    group: 'treasure',
    use: t('Necesitas dos para tener crías.'),
    match: { ids: ['sniffer_egg'] },
  },

  {
    id: 'saddle',
    name: t('Silla de montar'),
    words: t('montura caballo'),
    group: 'travel',
    match: { ids: ['saddle'] },
    other: [
      { text: t('Se fabrica con tres cueros y un lingote de hierro.'), since: '1.21.90' },
      { text: t('También la vende el curtidor.'), guide: { id: 'villagers', params: { want: 'saddle' } } },
    ],
  },
  {
    id: 'name_tag',
    name: t('Etiqueta de nombre'),
    words: t('nombrar mascota'),
    group: 'travel',
    match: { ids: ['name_tag'] },
    other: [
      { text: t('Se fabrica con un papel y una pepita de metal.'), since: '26.10' },
      { text: t('También se puede comprar.'), guide: { id: 'villagers', params: { want: 'name_tag' } } },
    ],
  },
  { id: 'diamond_horse_armor', name: t('Armadura de diamante para caballo'), group: 'travel', match: { ids: ['horsearmordiamond', 'diamond_horse_armor'] } },
  { id: 'diamond_nautilus_armor', name: t('Armadura de nautilo de diamante'), group: 'travel', match: { ids: ['diamond_nautilus_armor'] } },
  {
    id: 'goat_horn',
    name: t('Cuerno de cabra'),
    words: t('invasion sonido'),
    group: 'travel',
    match: { ids: ['goat_horn'] },
    other: [{ text: t('Una cabra también suelta uno si embiste un tronco o una piedra de su montaña.') }],
  },
  {
    id: 'bundle',
    name: t('Saco'),
    words: t('bolsa lote'),
    group: 'travel',
    match: { ids: ['bundle'] },
    other: [{ text: t('Se fabrica con un hilo y un cuero.'), since: '1.21.40' }],
  },

  {
    id: 'enchanted_book',
    name: t('Libro de encantamientos'),
    words: t('libro encantado'),
    group: 'books',
    use: t('El encantamiento sale al azar.'),
    match: { ids: ['book', 'enchanted_book'], enchanted: true },
    other: [{ text: t('El bibliotecario los vende y se puede elegir cuál.'), guide: { id: 'villagers', params: { want: 'enchanted_book' } } }],
  },
  { id: 'swift_sneak', name: t('Libro de Sigilo rápido'), words: t('agacharse caminar'), group: 'books', use: t('No sale en la mesa de encantamientos ni con aldeanos.'), match: { ids: ['book', 'enchanted_book'], enchant: 'swift_sneak' } },
  { id: 'soul_speed', name: t('Libro de Velocidad de alma'), words: t('arena de almas botas'), group: 'books', use: t('No sale en la mesa de encantamientos ni con aldeanos.'), match: { ids: ['book', 'enchanted_book'], enchant: 'soul_speed' } },
  { id: 'wind_burst', name: t('Libro de Ráfaga de viento'), words: t('maza saltar'), group: 'books', use: t('No sale en la mesa de encantamientos ni con aldeanos.'), match: { ids: ['book', 'enchanted_book'], enchant: 'wind_burst' } },

  disc('pigstep', 'Pigstep', t('disco bastion lena raine'), ['record_pigstep', 'music_disc_pigstep']), // i18n: no se traduce
  disc('otherside', 'otherside', t('disco lena raine'), ['record_otherside', 'music_disc_otherside']), // i18n: no se traduce
  { id: 'disc_5', name: t('Fragmento de disco (5)'), words: t('disco cinco'), group: 'discs', use: t('Con nueve se hace el disco 5.'), match: { ids: ['disc_fragment_5'] } },
  disc('13', '13', t('disco c418'), ['record_13', 'music_disc_13']), // i18n: no se traduce
  disc('cat', 'cat', t('disco c418 gato'), ['record_cat', 'music_disc_cat']), // i18n: no se traduce
  disc('relic', 'Relic', t('disco aaron cherof'), ['record_relic', 'music_disc_relic']), // i18n: no se traduce
  disc('precipice', 'Precipice', t('disco aaron cherof'), ['record_precipice', 'music_disc_precipice']), // i18n: no se traduce
  disc('creator', 'Creator', t('disco lena raine'), ['record_creator', 'music_disc_creator']), // i18n: no se traduce
  disc('creator_music_box', 'Creator (Music Box)', t('disco lena raine caja de musica'), ['record_creator_music_box', 'music_disc_creator_music_box']), // i18n: no se traduce
  disc('tears', 'Tears', t('disco ghast amos roddy'), ['record_tears', 'music_disc_tears']), // i18n: no se traduce
  disc('lava_chicken', 'Lava Chicken', t('disco pollo zombi jinete hyper potions'), ['record_lava_chicken', 'music_disc_lava_chicken']), // i18n: no se traduce
  disc('bounce', 'Bounce', t('disco fingerspit azufre'), ['record_bounce', 'music_disc_bounce']), // i18n: no se traduce
  disc('flurry', 'Flurry', t('disco iglú hyper potions'), ['record_flurry', 'music_disc_flurry']), // i18n: no se traduce

  { id: 'snout_pattern', name: t('Patrón de estandarte de trompa'), words: t('piglin hocico'), group: 'patterns', match: { ids: ['banner_pattern', 'piglin_banner_pattern'], data: 6 } },
  { id: 'flow_pattern', name: t('Diseño de estandarte: Flow'), words: t('flujo'), group: 'patterns', match: { ids: ['flow_banner_pattern'] } },
  { id: 'guster_pattern', name: t('Diseño de estandarte: Torbellino'), words: t('rafaga viento'), group: 'patterns', match: { ids: ['guster_banner_pattern'] } },

  {
    id: 'netherite_upgrade',
    name: t('Mejora de inframundita'),
    words: t('mejora de netherita plantilla equipo'),
    group: 'trims',
    use: t('Pasa tu equipo de diamante a netherita. Se gasta una por pieza.'),
    match: { ids: ['netherite_upgrade_smithing_template'] },
  },
  trim('silence', t('Acabado de armadura de silencio'), t('plantilla')),
  trim('ward', t('Acabado de armadura de guardia'), t('plantilla warden')),
  trim('eye', t('Acabado de armadura de ojo'), t('plantilla')),
  trim('spire', t('Acabado de armadura de torre'), t('plantilla aguja')),
  trim('vex', t('Acabado de armadura de vex'), t('plantilla')),
  trim('sentry', t('Acabado de armadura de centinela'), t('plantilla')),
  trim('dune', t('Acabado de armadura de dunas'), t('plantilla')),
  trim('coast', t('Acabado de armadura de costa'), t('plantilla')),
  trim('wild', t('Acabado de armadura salvaje'), t('plantilla')),
  trim('tide', t('Acabado de armadura de marea'), t('plantilla')),
  trim('wayfinder', t('Acabado de armadura de buscador de caminos'), t('plantilla explorador')),
  trim('raiser', t('Acabado de armadura de recolector'), t('plantilla')),
  trim('shaper', t('Acabado de armadura de modelador'), t('plantilla')),
  trim('host', t('Acabado de armadura de anfitrión'), t('plantilla')),
  trim('snout', t('Acabado de armadura de trompa'), t('plantilla hocico')),
  trim('rib', t('Acabado de armadura de costilla'), t('plantilla')),
  trim('flow', t('Acabado de armadura de flujo'), t('plantilla')),
  trim('bolt', t('Acabado de armadura de rayo'), t('plantilla tornillo')),
]));

/** Las que se palomean: los 18 acabados. La mejora no, porque se gasta. */
export const TRIM_IDS = Object.freeze(['silence', 'ward', 'eye', 'spire', 'vex', 'sentry', 'dune', 'coast', 'wild', 'tide', 'wayfinder', 'raiser', 'shaper', 'host', 'snout', 'rib', 'flow', 'bolt'].map((id) => `${id}_trim`));

/** @returns {LootItem|null} */
export const lootItem = (id) => LOOT_ITEMS().find((i) => i.id === id) ?? null;
