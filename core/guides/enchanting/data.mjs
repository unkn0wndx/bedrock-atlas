// Datos de la guía de encantamientos (Bedrock): qué acepta cada objeto, qué choca con qué,
// cuánto cuesta en el yunque y de dónde salen los libros. Las fuentes de cada grupo están en
// docs/guides/enchanting.md. Los nombres son los del juego en español de México.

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

/** @type {Readonly<Record<string, Enchantment>>} */
export const ENCHANTMENTS = Object.freeze({
  // Armas cuerpo a cuerpo
  sharpness: { name: 'Filo', does: 'Pega más fuerte a todo.', max: 5, book: 1, item: 1, source: 'common' },
  smite: { name: 'Castigo', does: 'Pega mucho más fuerte a los no muertos: zombis, esqueletos, Wither.', max: 5, book: 1, item: 2, source: 'common' },
  bane_of_arthropods: { name: 'Daño de los artrópodos', does: 'Pega mucho más fuerte a arañas, abejas y peces plateados, y los hace lentos.', max: 5, book: 1, item: 2, source: 'common' },
  looting: { name: 'Saqueo', does: 'Las criaturas sueltan más cosas al morir.', max: 3, book: 2, item: 4, source: 'common' },
  fire_aspect: { name: 'Aspecto ígneo', does: 'Prende fuego a lo que golpeas.', max: 2, book: 2, item: 4, source: 'common' },
  knockback: { name: 'Empuje', does: 'Avienta más lejos a lo que golpeas.', max: 2, book: 1, item: 2, source: 'common' },
  lunge: { name: 'Estocada', does: 'Te impulsa hacia adelante al dar un golpe rápido con la lanza. Gasta hambre.', max: 3, book: 1, item: 2, source: 'common', since: '1.21.130' },
  density: { name: 'Densidad', does: 'Mientras más alto caes, más daño hace el golpe de la maza.', max: 5, book: 1, item: 2, source: 'common', since: '1.21' },
  breach: { name: 'Brecha', does: 'La armadura del rival lo protege menos.', max: 4, book: 2, item: 4, source: 'common', since: '1.21' },
  wind_burst: { name: 'Ráfaga de viento', does: 'El golpe en caída te lanza otra vez hacia arriba.', max: 3, book: 2, item: 4, source: 'ominous', bookMax: 1, since: '1.21' },
  // Herramientas
  efficiency: { name: 'Eficiencia', does: 'Rompe los bloques más rápido.', max: 5, book: 1, item: 1, source: 'common' },
  fortune: { name: 'Fortuna', does: 'Algunos bloques sueltan más: diamante, carbón, redstone, cultivos.', max: 3, book: 2, item: 4, source: 'common' },
  silk_touch: { name: 'Toque sedoso', does: 'Los bloques salen enteros: cristal, hielo, el bloque de mineral.', max: 1, book: 4, item: 8, source: 'common' },
  luck_of_the_sea: { name: 'Suerte marina', does: 'Pescas más tesoros.', max: 3, book: 2, item: 4, source: 'common' },
  lure: { name: 'Atracción', does: 'Los peces pican más rápido.', max: 3, book: 2, item: 4, source: 'common' },
  // A distancia
  power: { name: 'Poder', does: 'Las flechas hacen más daño.', max: 5, book: 1, item: 1, source: 'common' },
  punch: { name: 'Puñetazo', does: 'Las flechas avientan más lejos.', max: 2, book: 2, item: 4, source: 'common' },
  flame: { name: 'Fuego', does: 'Las flechas prenden fuego.', max: 1, book: 2, item: 4, source: 'common' },
  infinity: { name: 'Infinidad', does: 'Con una sola flecha normal disparas sin gastar.', max: 1, book: 4, item: 8, source: 'common' },
  multishot: { name: 'Disparo múltiple', does: 'Dispara tres flechas y gasta una.', max: 1, book: 2, item: 4, source: 'common' },
  piercing: { name: 'Perforación', does: 'La flecha atraviesa a varios y luego la puedes recoger.', max: 4, book: 1, item: 1, source: 'common' },
  quick_charge: { name: 'Carga rápida', does: 'La ballesta carga más rápido.', max: 3, book: 1, item: 2, source: 'common' },
  impaling: { name: 'Empalamiento', does: 'Pega más fuerte a lo que esté en el agua o bajo la lluvia.', max: 5, book: 1, item: 2, source: 'common' },
  loyalty: { name: 'Lealtad', does: 'El tridente regresa después de lanzarlo.', max: 3, book: 1, item: 1, source: 'common' },
  channeling: { name: 'Conductividad', does: 'En una tormenta, cae un rayo sobre lo que golpea el tridente.', max: 1, book: 4, item: 8, source: 'common' },
  riptide: { name: 'Aguas revueltas', does: 'En el agua o bajo la lluvia, el tridente te lanza a ti con él.', max: 3, book: 2, item: 4, source: 'common' },
  // Armadura
  protection: { name: 'Protección', does: 'Baja casi todo tipo de daño.', max: 4, book: 1, item: 1, source: 'common' },
  fire_protection: { name: 'Protección contra el fuego', does: 'Baja el daño de fuego y lava.', max: 4, book: 1, item: 2, source: 'common' },
  blast_protection: { name: 'Protección de ráfagas', does: 'Baja el daño de las explosiones.', max: 4, book: 2, item: 4, source: 'common' },
  projectile_protection: { name: 'Protección contra proyectiles', does: 'Baja el daño de flechas y otros proyectiles.', max: 4, book: 1, item: 2, source: 'common' },
  respiration: { name: 'Respiración', does: 'Aguantas más tiempo bajo el agua.', max: 3, book: 2, item: 4, source: 'common' },
  aqua_affinity: { name: 'Afinidad acuática', does: 'Minas bajo el agua sin hacerte lento.', max: 1, book: 2, item: 4, source: 'common' },
  feather_falling: { name: 'Caída de pluma', does: 'Baja el daño por caída.', max: 4, book: 1, item: 2, source: 'common' },
  depth_strider: { name: 'Agilidad acuática', does: 'Te mueves más rápido en el agua.', max: 3, book: 2, item: 4, source: 'common' },
  frost_walker: { name: 'Paso helado', does: 'Congela el agua que pisas, y los bloques de magma no te queman.', max: 2, book: 2, item: 4, source: 'treasure' },
  soul_speed: { name: 'Velocidad de alma', does: 'Corres más rápido en arena y tierra de almas, pero gasta las botas.', max: 3, book: 4, item: 8, source: 'nether', since: '1.16' },
  swift_sneak: { name: 'Sigilo rápido', does: 'Caminas más rápido agachado.', max: 3, book: 4, item: 8, source: 'ancient', since: '1.19' },
  thorns: { name: 'Espinas', does: 'A veces lastima a quien te pega, pero la armadura se gasta más.', max: 3, book: 4, item: 8, source: 'common' },
  // Para casi todo
  unbreaking: { name: 'Irrompible', does: 'Dura más antes de romperse.', max: 3, book: 1, item: 2, source: 'common' },
  mending: { name: 'Reparación', does: 'Se repara con la experiencia que recoges.', max: 1, book: 2, item: 4, source: 'treasure' },
  // Maldiciones
  binding: { name: 'Maldición de atadura', does: 'No te la puedes quitar hasta morir o hasta que se rompa.', max: 1, book: 4, item: 8, source: 'treasure', curse: true, soldSince: '1.19.40' },
  vanishing: { name: 'Maldición de desaparición', does: 'Si mueres, el objeto desaparece.', max: 1, book: 4, item: 8, source: 'treasure', curse: true, soldSince: '1.19.40' },
});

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
 * @property {string} [also]   otro objeto que acepta lo mismo
 * @property {string[]} accepts  en el orden en que se muestran; las maldiciones, al final
 * @property {Combo[]} combos
 * @property {string} [since]
 */

/** La misma lista de encantamientos, cada uno a su nivel máximo o al que se diga. */
const at = (ids, levels = {}) => Object.fromEntries(ids.map((id) => [id, levels[id] ?? ENCHANTMENTS[id].max]));
const combo = (id, label, ids, levels) => ({ id, label, picks: at(ids, levels) });
const only = (ids, levels) => [combo('all', 'Lo recomendado', ids, levels)];

/** Solo sale en nivel I: para subirlo hay que juntar varios. */
const WIND = { wind_burst: 1 };

/** @type {Readonly<Record<ItemId, EnchantItem>>} */
export const ITEMS = Object.freeze({
  sword: {
    name: 'Espada',
    piece: 'la espada',
    accepts: [...DAMAGE, 'looting', 'fire_aspect', 'knockback', ...LASTING, 'vanishing'],
    combos: only(['sharpness', 'looting', 'fire_aspect', ...LASTING]),
  },
  spear: {
    name: 'Lanza',
    piece: 'la lanza',
    since: '1.21.130',
    accepts: [...DAMAGE, 'lunge', 'looting', 'fire_aspect', 'knockback', ...LASTING, 'vanishing'],
    combos: only(['sharpness', 'lunge', 'looting', 'fire_aspect', ...LASTING]),
  },
  axe: {
    name: 'Hacha',
    piece: 'el hacha',
    accepts: [...DAMAGE, ...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('silk_touch', 'Con Toque sedoso', ['sharpness', 'efficiency', 'silk_touch', ...LASTING]),
      combo('fortune', 'Con Fortuna', ['sharpness', 'efficiency', 'fortune', ...LASTING]),
    ],
  },
  mace: {
    name: 'Maza',
    piece: 'la maza',
    since: '1.21',
    accepts: ['density', 'breach', 'smite', 'bane_of_arthropods', 'wind_burst', 'fire_aspect', ...LASTING, 'vanishing'],
    combos: [
      combo('density', 'Con Densidad', ['density', 'wind_burst', 'fire_aspect', ...LASTING], WIND),
      combo('breach', 'Con Brecha', ['breach', 'wind_burst', 'fire_aspect', ...LASTING], WIND),
    ],
  },
  trident: {
    name: 'Tridente',
    piece: 'el tridente',
    accepts: ['impaling', 'loyalty', 'channeling', 'riptide', ...LASTING, 'vanishing'],
    combos: [
      combo('loyalty', 'Para lanzarlo', ['impaling', 'loyalty', 'channeling', ...LASTING]),
      combo('riptide', 'Para viajar', ['impaling', 'riptide', ...LASTING]),
    ],
  },
  bow: {
    name: 'Arco',
    piece: 'el arco',
    accepts: ['power', 'punch', 'flame', 'infinity', ...LASTING, 'vanishing'],
    combos: [
      combo('infinity', 'Con Infinidad', ['power', 'punch', 'flame', 'infinity', 'unbreaking']),
      combo('mending', 'Con Reparación', ['power', 'punch', 'flame', ...LASTING]),
    ],
  },
  crossbow: {
    name: 'Ballesta',
    piece: 'la ballesta',
    accepts: ['quick_charge', 'multishot', 'piercing', ...LASTING, 'vanishing'],
    combos: [
      combo('piercing', 'Con Perforación', ['quick_charge', 'piercing', ...LASTING]),
      combo('multishot', 'Con Disparo múltiple', ['quick_charge', 'multishot', ...LASTING]),
    ],
  },
  pickaxe: {
    name: 'Pico',
    piece: 'el pico',
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('fortune', 'Con Fortuna', ['efficiency', 'fortune', ...LASTING]),
      combo('silk_touch', 'Con Toque sedoso', ['efficiency', 'silk_touch', ...LASTING]),
    ],
  },
  shovel: {
    name: 'Pala',
    piece: 'la pala',
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('silk_touch', 'Con Toque sedoso', ['efficiency', 'silk_touch', ...LASTING]),
      combo('fortune', 'Con Fortuna', ['efficiency', 'fortune', ...LASTING]),
    ],
  },
  hoe: {
    name: 'Azadón',
    piece: 'el azadón',
    accepts: [...DIGGING, ...LASTING, 'vanishing'],
    combos: [
      combo('fortune', 'Con Fortuna', ['efficiency', 'fortune', ...LASTING]),
      combo('silk_touch', 'Con Toque sedoso', ['efficiency', 'silk_touch', ...LASTING]),
    ],
  },
  shears: {
    name: 'Tijeras',
    piece: 'las tijeras',
    accepts: ['efficiency', 'silk_touch', ...LASTING, 'vanishing'],
    combos: only(['efficiency', ...LASTING]),
  },
  fishing_rod: {
    name: 'Caña de pescar',
    piece: 'la caña de pescar',
    accepts: ['luck_of_the_sea', 'lure', ...LASTING, 'vanishing'],
    combos: only(['luck_of_the_sea', 'lure', ...LASTING]),
  },
  helmet: {
    name: 'Casco',
    piece: 'el casco',
    also: 'También para el caparazón de tortuga.',
    accepts: [...PROTECTIONS, 'respiration', 'aqua_affinity', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', 'respiration', 'aqua_affinity', ...LASTING]),
  },
  chestplate: {
    name: 'Coraza',
    piece: 'la coraza',
    accepts: [...PROTECTIONS, 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', ...LASTING]),
  },
  leggings: {
    name: 'Musleras',
    piece: 'las musleras',
    accepts: [...PROTECTIONS, 'swift_sneak', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: only(['protection', 'swift_sneak', ...LASTING]),
  },
  boots: {
    name: 'Botas',
    piece: 'las botas',
    accepts: [...PROTECTIONS, 'feather_falling', 'depth_strider', 'frost_walker', 'soul_speed', 'thorns', ...LASTING, 'binding', 'vanishing'],
    combos: [
      combo('overworld', 'Para la superficie', ['protection', 'feather_falling', 'depth_strider', ...LASTING]),
      combo('nether', 'También para el Nether', ['protection', 'feather_falling', 'depth_strider', 'soul_speed', ...LASTING]),
    ],
  },
  shield: { name: 'Escudo', piece: 'el escudo', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  elytra: { name: 'Elytra', piece: 'la elytra', accepts: [...LASTING, 'binding', 'vanishing'], combos: only(LASTING) },
  flint_and_steel: { name: 'Pedernal y acero', piece: 'el pedernal y acero', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  carrot_on_a_stick: { name: 'Caña con zanahoria', piece: 'la caña con zanahoria', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  warped_fungus_on_a_stick: { name: 'Caña con hongo distorsionado', short: 'Caña con hongo', piece: 'la caña con hongo', since: '1.16', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
  brush: { name: 'Pincel', piece: 'el pincel', since: '1.20', accepts: [...LASTING, 'vanishing'], combos: only(LASTING) },
});

/** Cómo se agrupan los objetos en la pantalla. */
export const ITEM_GROUPS = Object.freeze([
  { id: 'weapons', label: 'Armas', items: ['sword', 'axe', 'mace', 'spear', 'bow', 'crossbow', 'trident'] },
  { id: 'tools', label: 'Herramientas', items: ['pickaxe', 'shovel', 'hoe', 'fishing_rod', 'shears'] },
  { id: 'armor', label: 'Armadura', items: ['helmet', 'chestplate', 'leggings', 'boots', 'shield', 'elytra'] },
  { id: 'other', label: 'Otros', items: ['flint_and_steel', 'carrot_on_a_stick', 'warped_fungus_on_a_stick', 'brush'] },
]);

/** @typedef {{ kind: 'structure', id: string, dim: 'overworld'|'nether'|'end', since?: string }} BookPlace */

const overworld = (id, since) => ({ kind: 'structure', id, dim: 'overworld', ...(since ? { since } : {}) });

/**
 * De dónde sale cada clase de libro y dónde buscarlo en el mapa. En `treasure` van solo los
 * cofres cuya tabla del juego dice que dan encantamientos de tesoro.
 * `unsold`: la nota mientras los bibliotecarios no lo venden (`soldSince`).
 * @type {Readonly<Record<BookSource, { note: string, unsold?: string, places: BookPlace[] }>>}
 */
export const BOOK_SOURCES = Object.freeze({
  common: { note: 'De un bibliotecario o de la mesa.', places: [] },
  treasure: {
    note: 'No sale en la mesa. Lo vende un bibliotecario, y a veces sale al pescar o en cofres.',
    unsold: 'No sale en la mesa, y en esta versión tampoco lo venden. A veces sale al pescar o en cofres.',
    places: [overworld('village'), overworld('stronghold')],
  },
  nether: {
    note: 'No sale en la mesa ni con aldeanos. Está en cofres de bastión, y a veces te lo dan los piglins por oro.',
    places: [{ kind: 'structure', id: 'bastion_remnant', dim: 'nether', since: '1.16' }],
  },
  ancient: {
    note: 'Solo está en los cofres de la ciudad antigua.',
    places: [overworld('ancient_city', '1.19')],
  },
  ominous: {
    note: 'Solo sale en las bóvedas ominosas de las cámaras de desafío, y siempre de nivel I.',
    places: [overworld('trial_chambers', '1.21')],
  },
});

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
