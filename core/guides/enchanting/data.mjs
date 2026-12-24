// Datos de la guía de encantamientos (Bedrock): qué acepta cada objeto, qué choca con qué,
// cuánto cuesta en el yunque y de dónde salen los libros. Las fuentes de cada grupo están en
// docs/guides/enchanting.md. Los nombres son los del juego en español de México.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * De dónde sale el libro de un encantamiento:
 *   common    mesa de encantamientos, bibliotecario, pesca y cofres
 *   treasure  nunca de la mesa; sí de bibliotecario, pesca y algunos cofres
 *   nether    cofres de bastión e intercambio con piglins
 *   ancient   cofres de la ciudad antigua
 *   ominous   bóvedas ominosas de las cámaras de desafío
 * @typedef {'common'|'treasure'|'nether'|'ancient'|'ominous'} BookSource
 */

/**
 * @typedef {object} Enchantment
 * @property {string} name
 * @property {string} [other]   otras palabras con las que se busca
 * @property {string} does      qué hace, en una frase
 * @property {number} max       nivel máximo en supervivencia
 * @property {number} book      niveles que cobra el yunque por cada nivel que da un libro
 * @property {number} item      lo mismo, si lo da otro objeto en vez de un libro
 * @property {BookSource} source
 * @property {1} [bookMax]      su libro solo se encuentra en nivel I; los de arriba hay que
 *                              hacerlos juntando iguales (a lo más uno así en cada objeto)
 * @property {boolean} [curse]
 * @property {string} [soldSince]  desde qué versión lo venden los bibliotecarios, si no fue siempre
 * @property {string} [since]   core/guides/version.mjs
 */

/** @type {() => Readonly<Record<string, Enchantment>>} */
export const ENCHANTMENTS = perLanguage(() => Object.freeze({
  // Armas cuerpo a cuerpo
  sharpness: { name: t('Filo||encantamiento'), other: t('afilado daño'), does: t('Pega más fuerte a todo.'), max: 5, book: 1, item: 1, source: 'common' },
  smite: { name: t('Castigo||encantamiento'), other: t('golpeo no muertos zombis'), does: t('Pega mucho más fuerte a los no muertos: zombis, esqueletos, Wither.'), max: 5, book: 1, item: 2, source: 'common' },
  bane_of_arthropods: { name: t('Daño de los artrópodos||encantamiento'), other: t('perdición arañas'), does: t('Pega mucho más fuerte a arañas, abejas y peces plateados, y los hace lentos.'), max: 5, book: 1, item: 2, source: 'common' },
  looting: { name: t('Saqueo||encantamiento'), other: t('botín'), does: t('Las criaturas sueltan más cosas al morir.'), max: 3, book: 2, item: 4, source: 'common' },
  fire_aspect: { name: t('Aspecto ígneo||encantamiento'), other: t('quemar'), does: t('Prende fuego a lo que golpeas.'), max: 2, book: 2, item: 4, source: 'common' },
  knockback: { name: t('Empuje||encantamiento'), other: t('retroceso'), does: t('Avienta más lejos a lo que golpeas.'), max: 2, book: 1, item: 2, source: 'common' },
  lunge: { name: t('Estocada||encantamiento'), other: t('embestida'), does: t('Te impulsa hacia adelante al dar un golpe rápido con la lanza. Gasta hambre.'), max: 3, book: 1, item: 2, source: 'common', since: '1.21.130' },
  density: { name: t('Densidad||encantamiento'), does: t('Mientras más alto caes, más daño hace el golpe de la maza.'), max: 5, book: 1, item: 2, source: 'common', since: '1.21' },
  breach: { name: t('Brecha||encantamiento'), does: t('La armadura del rival lo protege menos.'), max: 4, book: 2, item: 4, source: 'common', since: '1.21' },
  wind_burst: { name: t('Ráfaga de viento||encantamiento'), does: t('El golpe en caída te lanza otra vez hacia arriba.'), max: 3, book: 2, item: 4, source: 'ominous', bookMax: 1, since: '1.21' },
  // Herramientas
  efficiency: { name: t('Eficiencia||encantamiento'), other: t('rápido velocidad'), does: t('Rompe los bloques más rápido.'), max: 5, book: 1, item: 1, source: 'common' },
  fortune: { name: t('Fortuna||encantamiento'), other: t('suerte'), does: t('Algunos bloques sueltan más: diamante, carbón, redstone, cultivos.'), max: 3, book: 2, item: 4, source: 'common' },
  silk_touch: { name: t('Toque sedoso||encantamiento'), other: t('toque de seda'), does: t('Los bloques salen enteros: cristal, hielo, el bloque de mineral.'), max: 1, book: 4, item: 8, source: 'common' },
  luck_of_the_sea: { name: t('Suerte marina||encantamiento'), other: t('suerte de mar pescar'), does: t('Pescas más tesoros.'), max: 3, book: 2, item: 4, source: 'common' },
  lure: { name: t('Atracción||encantamiento'), other: t('señuelo pescar'), does: t('Los peces pican más rápido.'), max: 3, book: 2, item: 4, source: 'common' },
  // A distancia
  power: { name: t('Poder||encantamiento'), other: t('daño'), does: t('Las flechas hacen más daño.'), max: 5, book: 1, item: 1, source: 'common' },
  punch: { name: t('Puñetazo||encantamiento'), other: t('retroceso empuje'), does: t('Las flechas avientan más lejos.'), max: 2, book: 2, item: 4, source: 'common' },
  flame: { name: t('Fuego||encantamiento'), other: t('llama flechas'), does: t('Las flechas prenden fuego.'), max: 1, book: 2, item: 4, source: 'common' },
  infinity: { name: t('Infinidad||encantamiento'), other: t('flechas infinitas'), does: t('Con una sola flecha normal disparas sin gastar.'), max: 1, book: 4, item: 8, source: 'common' },
  multishot: { name: t('Disparo múltiple||encantamiento'), other: t('multidisparo'), does: t('Dispara tres flechas y gasta una.'), max: 1, book: 2, item: 4, source: 'common' },
  piercing: { name: t('Perforación||encantamiento'), other: t('atravesar'), does: t('La flecha atraviesa a varios y luego la puedes recoger.'), max: 4, book: 1, item: 1, source: 'common' },
  quick_charge: { name: t('Carga rápida||encantamiento'), does: t('La ballesta carga más rápido.'), max: 3, book: 1, item: 2, source: 'common' },
  impaling: { name: t('Empalamiento||encantamiento'), does: t('Pega más fuerte a lo que esté en el agua o bajo la lluvia.'), max: 5, book: 1, item: 2, source: 'common' },
  loyalty: { name: t('Lealtad||encantamiento'), other: t('regresa'), does: t('El tridente regresa después de lanzarlo.'), max: 3, book: 1, item: 1, source: 'common' },
  channeling: { name: t('Conductividad||encantamiento'), other: t('rayo canalización'), does: t('En una tormenta, cae un rayo sobre lo que golpea el tridente.'), max: 1, book: 4, item: 8, source: 'common' },
  riptide: { name: t('Aguas revueltas||encantamiento'), other: t('propulsión acuática'), does: t('En el agua o bajo la lluvia, el tridente te lanza a ti con él.'), max: 3, book: 2, item: 4, source: 'common' },
  // Armadura
  protection: { name: t('Protección||encantamiento'), does: t('Baja casi todo tipo de daño.'), max: 4, book: 1, item: 1, source: 'common' },
  fire_protection: { name: t('Protección contra el fuego||encantamiento'), does: t('Baja el daño de fuego y lava.'), max: 4, book: 1, item: 2, source: 'common' },
  blast_protection: { name: t('Protección de ráfagas||encantamiento'), other: t('explosiones creeper'), does: t('Baja el daño de las explosiones.'), max: 4, book: 2, item: 4, source: 'common' },
  projectile_protection: { name: t('Protección contra proyectiles||encantamiento'), does: t('Baja el daño de flechas y otros proyectiles.'), max: 4, book: 1, item: 2, source: 'common' },
  respiration: { name: t('Respiración||encantamiento'), other: t('respirar'), does: t('Aguantas más tiempo bajo el agua.'), max: 3, book: 2, item: 4, source: 'common' },
  aqua_affinity: { name: t('Afinidad acuática||encantamiento'), does: t('Minas bajo el agua sin hacerte lento.'), max: 1, book: 2, item: 4, source: 'common' },
  feather_falling: { name: t('Caída de pluma||encantamiento'), other: t('caer'), does: t('Baja el daño por caída.'), max: 4, book: 1, item: 2, source: 'common' },
  depth_strider: { name: t('Agilidad acuática||encantamiento'), other: t('nadar'), does: t('Te mueves más rápido en el agua.'), max: 3, book: 2, item: 4, source: 'common' },
  frost_walker: { name: t('Paso helado||encantamiento'), other: t('hielo'), does: t('Congela el agua que pisas, y los bloques de magma no te queman.'), max: 2, book: 2, item: 4, source: 'treasure' },
  soul_speed: { name: t('Velocidad de alma||encantamiento'), other: t('velocidad de almas correr'), does: t('Corres más rápido en arena y tierra de almas, pero gasta las botas.'), max: 3, book: 4, item: 8, source: 'nether', since: '1.16' },
  swift_sneak: { name: t('Sigilo rápido||encantamiento'), other: t('agachado'), does: t('Caminas más rápido agachado.'), max: 3, book: 4, item: 8, source: 'ancient', since: '1.19' },
  thorns: { name: t('Espinas||encantamiento'), does: t('A veces lastima a quien te pega, pero la armadura se gasta más.'), max: 3, book: 4, item: 8, source: 'common' },
  // Para casi todo
  unbreaking: { name: t('Irrompible||encantamiento'), other: t('irrompibilidad durabilidad'), does: t('Dura más antes de romperse.'), max: 3, book: 1, item: 2, source: 'common' },
  mending: { name: t('Reparación||encantamiento'), other: t('reparar arreglar'), does: t('Se repara con la experiencia que recoges.'), max: 1, book: 2, item: 4, source: 'treasure' },
  // Maldiciones
  binding: { name: t('Maldición de atadura||encantamiento'), does: t('No te la puedes quitar hasta morir o hasta que se rompa.'), max: 1, book: 4, item: 8, source: 'treasure', curse: true, soldSince: '1.19.40' },
  vanishing: { name: t('Maldición de desaparición||encantamiento'), does: t('Si mueres, el objeto desaparece.'), max: 1, book: 4, item: 8, source: 'treasure', curse: true, soldSince: '1.19.40' },
}));

/** Cada grupo: solo cabe uno en el mismo objeto. */
export const EXCLUSIVE = Object.freeze([
  ['sharpness', 'smite', 'bane_of_arthropods'],
  ['density', 'breach', 'smite', 'bane_of_arthropods'],
  ['protection', 'fire_protection', 'blast_protection', 'projectile_protection'],
  ['fortune', 'silk_touch'],
  ['depth_strider', 'frost_walker'],
  ['infinity', 'mending'],
  ['multishot', 'piercing'],
  ['riptide', 'loyalty'],
  ['riptide', 'channeling'],
]);

const DAMAGE = ['sharpness', 'smite', 'bane_of_arthropods'];
const PROTECTIONS = ['protection', 'fire_protection', 'blast_protection', 'projectile_protection'];
const LASTING = ['unbreaking', 'mending'];
const DIGGING = ['efficiency', 'fortune', 'silk_touch'];

/**
 * @typedef {'sword'|'spear'|'axe'|'mace'|'trident'|'bow'|'crossbow'|'pickaxe'|'shovel'|'hoe'|'shears'|'fishing_rod'|'helmet'|'chestplate'|'leggings'|'boots'|'shield'|'elytra'|'flint_and_steel'|'carrot_on_a_stick'|'warped_fungus_on_a_stick'|'brush'} ItemId
 *
 * @typedef {object} Combo  una buena combinación
 * @property {string} id
 * @property {string} label    lo que dice el botón cuando hay dos caminos
 * @property {Record<string, number>} picks  encantamiento → nivel
 *
 * @typedef {object} EnchantItem
 * @property {string} name
 * @property {string} [short]  si el nombre no cabe en un espacio
 * @property {string} piece    como se le dice en un paso ("la espada")
 * @property {string} [other]  otras palabras con las que se busca
 * @property {string} [also]   otro objeto que acepta lo mismo
 * @property {string[]} accepts  en el orden en que se muestran; las maldiciones, al final
 * @property {Combo[]} combos
 * @property {string} [since]
 */

/** La misma lista de encantamientos, cada uno a su nivel máximo o al que se diga. */
const at = (ids, levels = {}) => Object.fromEntries(ids.map((id) => [id, levels[id] ?? ENCHANTMENTS()[id].max]));
const combo = (id, label, ids, levels) => ({ id, label, picks: at(ids, levels) });
const only = (ids, levels) => [combo('all', t('Lo recomendado'), ids, levels)];

/** Solo sale en nivel I: para subirlo hay que juntar varios. */
const WIND = { wind_burst: 1 };

/** @type {() => Readonly<Record<ItemId, EnchantItem>>} */
export const ITEMS = perLanguage(() => Object.freeze({
  sword: {
    name: t('Espada'),
    piece: t('la espada'),
    accepts: [...DAMAGE, 'looting', 'fire_aspect', 'knockback', ...LASTING, 'vanishing'],
    combos: only(['sharpness', 'looting', 'fire_aspect', ...LASTING]),
  },
  spear: {
    name: t('Lanza'),
    piece: t('la lanza'),
    since: '1.21.130',
    accepts: [...DAMAGE, 'lunge', 'looting', 'fire_aspect', 'knockback', ...LASTING, 'vanishing'],
    combos: only(['sharpness', 'lunge', 'looting', 'fire_aspect', ...LASTING]),
  },
  axe: {
    name: t('Hacha'),
    piece: t('el hacha'),
    accepts: [...DAMAGE, ...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('silk_touch', t('Con Toque sedoso'), ['sharpness', 'efficiency', 'silk_touch', ...LASTING]),
      combo('fortune', t('Con Fortuna'), ['sharpness', 'efficiency', 'fortune', ...LASTING]),
    ],
  },
  mace: {
    name: t('Maza'),
    piece: t('la maza'),
    since: '1.21',
    accepts: ['density', 'breach', 'smite', 'bane_of_arthropods', 'wind_burst', 'fire_aspect', ...LASTING, 'vanishing'],
    combos: [
      combo('density', t('Con Densidad'), ['density', 'wind_burst', 'fire_aspect', ...LASTING], WIND),
      combo('breach', t('Con Brecha'), ['breach', 'wind_burst', 'fire_aspect', ...LASTING], WIND),
    ],
  },
  trident: {
    name: t('Tridente'),
    piece: t('el tridente'),
    accepts: ['impaling', 'loyalty', 'channeling', 'riptide', ...LASTING, 'vanishing'],
    combos: [
      combo('loyalty', t('Para lanzarlo'), ['impaling', 'loyalty', 'channeling', ...LASTING]),
      combo('riptide', t('Para viajar'), ['impaling', 'riptide', ...LASTING]),
    ],
  },
  bow: {
    name: t('Arco'),
    piece: t('el arco'),
    accepts: ['power', 'punch', 'flame', 'infinity', ...LASTING, 'vanishing'],
    combos: [
      combo('infinity', t('Con Infinidad'), ['power', 'punch', 'flame', 'infinity', 'unbreaking']),
      combo('mending', t('Con Reparación'), ['power', 'punch', 'flame', ...LASTING]),
    ],
  },
  crossbow: {
    name: t('Ballesta'),
    piece: t('la ballesta'),
    accepts: ['quick_charge', 'multishot', 'piercing', ...LASTING, 'vanishing'],
    combos: [
      combo('piercing', t('Con Perforación'), ['quick_charge', 'piercing', ...LASTING]),
      combo('multishot', t('Con Disparo múltiple'), ['quick_charge', 'multishot', ...LASTING]),
    ],
  },
  pickaxe: {
    name: t('Pico'),
    piece: t('el pico'),
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('fortune', t('Con Fortuna'), ['efficiency', 'fortune', ...LASTING]),
      combo('silk_touch', t('Con Toque sedoso'), ['efficiency', 'silk_touch', ...LASTING]),
    ],
  },
  shovel: {
    name: t('Pala'),
    piece: t('la pala'),
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('silk_touch', t('Con Toque sedoso'), ['efficiency', 'silk_touch', ...LASTING]),
      combo('fortune', t('Con Fortuna'), ['efficiency', 'fortune', ...LASTING]),
    ],
  },
  hoe: {
    name: t('Azadón'),
    other: t('azada'),
    piece: t('el azadón'),
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('fortune', t('Con Fortuna'), ['efficiency', 'fortune', ...LASTING]),
      combo('silk_touch', t('Con Toque sedoso'), ['efficiency', 'silk_touch', ...LASTING]),
    ],
  },
  shears: {
    name: t('Tijeras'),
    piece: t('las tijeras'),
    accepts: ['efficiency', 'silk_touch', ...LASTING, 'vanishing'],
    combos: only(['efficiency', ...LASTING]),
  },
  fishing_rod: {
    name: t('Caña de pescar'),
    piece: t('la caña de pescar'),
    accepts: ['luck_of_the_sea', 'lure', ...LASTING, 'vanishing'],
    combos: only(['luck_of_the_sea', 'lure', ...LASTING]),
  },
  helmet: {
    name: t('Casco'),
    other: t('armadura'),
    piece: t('el casco'),
    also: t('También para el caparazón de tortuga.'),
    accepts: [...PROTECTIONS, 'respiration', 'aqua_affinity', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', 'respiration', 'aqua_affinity', ...LASTING]),
  },
  chestplate: {
    name: t('Coraza'),
    other: t('peto pechera armadura'),
    piece: t('la coraza'),
    accepts: [...PROTECTIONS, 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', ...LASTING]),
  },
  leggings: {
    name: t('Musleras'),
    other: t('pantalones grebas mallas armadura'),
    piece: t('las musleras'),
    accepts: [...PROTECTIONS, 'swift_sneak', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', 'swift_sneak', ...LASTING]),
  },
  boots: {
    name: t('Botas'),
    other: t('armadura'),
    piece: t('las botas'),
    accepts: [...PROTECTIONS, 'feather_falling', 'depth_strider', 'frost_walker', 'soul_speed', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: [
      combo('overworld', t('Para la superficie'), ['protection', 'feather_falling', 'depth_strider', ...LASTING]),
      combo('nether', t('También para el Nether'), ['protection', 'feather_falling', 'depth_strider', 'soul_speed', ...LASTING]),
    ],
  },
  shield: { name: t('Escudo'), piece: t('el escudo'), accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  elytra: { name: t('Elytra'), other: t('élitros alas volar planear'), piece: t('la elytra'), accepts: [...LASTING, 'binding', 'vanishing'], combos: only(LASTING) },
  flint_and_steel: { name: t('Pedernal y acero'), piece: t('el pedernal y acero'), accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  carrot_on_a_stick: { name: t('Caña con zanahoria'), piece: t('la caña con zanahoria'), accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  warped_fungus_on_a_stick: { name: t('Caña con hongo distorsionado'), short: t('Caña con hongo'), piece: t('la caña con hongo'), since: '1.16', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  brush: { name: t('Pincel'), piece: t('el pincel'), since: '1.20', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
}));

/** Cómo se agrupan los objetos en la pantalla. */
export const ITEM_GROUPS = perLanguage(() => Object.freeze([
  { id: 'weapons', label: t('Armas'), items: ['sword', 'axe', 'mace', 'spear', 'bow', 'crossbow', 'trident'] },
  { id: 'tools', label: t('Herramientas'), items: ['pickaxe', 'shovel', 'hoe', 'fishing_rod', 'shears'] },
  { id: 'armor', label: t('Armadura'), items: ['helmet', 'chestplate', 'leggings', 'boots', 'shield', 'elytra'] },
  { id: 'other', label: t('Otros'), items: ['flint_and_steel', 'carrot_on_a_stick', 'warped_fungus_on_a_stick', 'brush'] },
]));

/** @typedef {{ kind: 'structure', id: string, dim: 'overworld'|'nether'|'end', since?: string }} BookPlace */

const overworld = (id, since) => ({ kind: 'structure', id, dim: 'overworld', ...(since ? { since } : {}) });

/**
 * De dónde sale cada clase de libro y dónde buscarlo en el mapa. En `treasure` van solo los
 * cofres cuya tabla del juego dice que dan encantamientos de tesoro.
 * `unsold`: la nota mientras los bibliotecarios no lo venden (`soldSince`).
 * @type {() => Readonly<Record<BookSource, { note: string, unsold?: string, places: BookPlace[] }>>}
 */
export const BOOK_SOURCES = perLanguage(() => Object.freeze({
  common: { note: t('De un bibliotecario o de la mesa.'), places: [] },
  treasure: {
    note: t('No sale en la mesa. Lo vende un bibliotecario, y a veces sale al pescar o en cofres.'),
    unsold: t('No sale en la mesa, y en esta versión tampoco lo venden. A veces sale al pescar o en cofres.'),
    places: [overworld('village'), overworld('stronghold')],
  },
  nether: {
    note: t('No sale en la mesa ni con aldeanos. Está en cofres de bastión, y a veces te lo dan los piglins por oro.'),
    places: [{ kind: 'structure', id: 'bastion_remnant', dim: 'nether', since: '1.16' }],
  },
  ancient: {
    note: t('Solo está en los cofres de la ciudad antigua.'),
    places: [overworld('ancient_city', '1.19')],
  },
  ominous: {
    note: t('Solo sale en las bóvedas ominosas de las cámaras de desafío, y siempre de nivel I.'),
    places: [overworld('trial_chambers', '1.21')],
  },
}));

/**
 * Cofres donde salen libros, también los que la mesa no da (en las cámaras de desafío, de esos
 * solo Reparación). El que más da es el de la biblioteca de la fortaleza.
 */
export const BOOK_CHESTS = Object.freeze([
  overworld('stronghold'),
  overworld('mansion'),
  overworld('jungle_pyramid'),
  overworld('trial_chambers', '1.21'),
]);

/** La mesa de encantamientos con su opción más alta. */
export const TABLE = Object.freeze({
  level: 30,
  shelves: 15,
  booksPerShelf: 3,
  planksPerShelf: 6,
  /** Lo que gasta la opción de abajo: niveles y lapislázuli. */
  spends: 3,
});

/** Desde esta versión, con el experimento de intercambios, cada bibliotecario vende según su bioma. */
export const TRADE_EXPERIMENT_SINCE = '1.20.30';

/** Con ese experimento ya no se venden los encantamientos que solo van en estos objetos. */
export const TRADE_EXPERIMENT_UNSOLD = Object.freeze(['crossbow', 'fishing_rod', 'trident', 'mace', 'spear']);
