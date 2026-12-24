// Los 13 oficios de los aldeanos: su bloque de trabajo, cómo se fabrica y cómo reconocerlos.

import { perLanguage, t } from '../../i18n/index.mjs';

/** Los cinco niveles, como los nombra el juego en es_MX, con la insignia del cinturón (todavía no se muestra). */
export const LEVELS = perLanguage(() => Object.freeze([
  { level: 1, name: t('Novato'), badge: 'stone', xp: 0 },
  { level: 2, name: t('Aprendiz'), badge: 'iron', xp: 10 },
  { level: 3, name: t('Viajero'), badge: 'gold', xp: 70 },
  { level: 4, name: t('Experto'), badge: 'emerald', xp: 150 },
  { level: 5, name: t('Maestro'), badge: 'diamond', xp: 250 },
]));

export const levelName = (level) => LEVELS()[level - 1]?.name ?? null;

/** De dónde es un aldeano: donde apareció o nació. Cambia su ropa y algunos intercambios. */
export const VILLAGER_TYPES = perLanguage(() => Object.freeze({
  plains: t('llanuras||de dónde es un aldeano'),
  desert: t('desierto||de dónde es un aldeano'),
  savanna: t('sabana||de dónde es un aldeano'),
  taiga: t('taiga||de dónde es un aldeano'),
  snow: t('nieve||de dónde es un aldeano'),
  swamp: t('pantano||de dónde es un aldeano'),
  jungle: t('selva||de dónde es un aldeano'),
}));

/**
 * @typedef {object} Job
 * @property {string} id
 * @property {string} name
 * @property {string} becomes  lo que le pasa al aldeano junto a su bloque ("Se vuelve granjero.")
 * @property {{ id: string, name: string, the: string, feminine?: boolean, recipe: { item: string, n: number }[], note?: string }} block
 *   the: con su artículo, para un paso ("el atril"); feminine: en español se dice "ponla", no "ponlo"
 * @property {string} outfit
 * @property {string} [tip]
 */

/** Los encantamientos que solo salen en cofres: nadie los vende (villagers.test.mjs los compara con la guía de encantamientos). */
export const BOOKS_NEVER_SOLD = perLanguage(() => t('Ninguno vende Velocidad de alma, Sigilo rápido ni Ráfaga de viento.'));

/** @type {() => readonly Job[]} */
export const JOBS = perLanguage(() => Object.freeze([
  {
    id: 'librarian',
    name: t('Bibliotecario'),
    becomes: t('Se vuelve bibliotecario.'),
    block: { id: 'lectern', name: t('Atril'), the: t('el atril||con su artículo'), recipe: [{ item: 'wooden_slab', n: 4 }, { item: 'bookshelf', n: 1 }], note: t('La estantería: 6 tablones y 3 libros.') },
    outfit: t('Libro rojo en la cabeza y lentes.'),
    tip: `${t('El mejor para encantar: cada libro es de un encantamiento al azar, y se lo puedes cambiar hasta que salga el que quieres.')} ${BOOKS_NEVER_SOLD()}`,
  },
  {
    id: 'farmer',
    name: t('Granjero'),
    becomes: t('Se vuelve granjero.'),
    block: { id: 'composter', name: t('Compostador'), the: t('el compostador||con su artículo'), recipe: [{ item: 'wooden_slab', n: 7 }] },
    outfit: t('Sombrero de paja.'),
    tip: t('El más fácil para empezar: te compra lo que ya siembras.'),
  },
  {
    id: 'fletcher',
    name: t('Flechero'),
    becomes: t('Se vuelve flechero.'),
    block: { id: 'fletching_table', name: t('Mesa de arquería'), the: t('la mesa de arquería||con su artículo'), feminine: true, recipe: [{ item: 'flint', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: t('Sombrero café con una pluma y carcaj.'),
    tip: t('Con un árbol tienes palos de sobra para él.'),
  },
  {
    id: 'cleric',
    name: t('Clérigo'),
    becomes: t('Se vuelve clérigo.'),
    block: { id: 'brewing_stand', name: t('Puesto de destilado'), the: t('el puesto de destilado||con su artículo'), recipe: [{ item: 'blaze_rod', n: 1 }, { item: 'cobblestone', n: 3 }] },
    outfit: t('Túnica morada con orillas doradas.'),
    tip: t('El único que vende perlas de Ender.'),
  },
  {
    id: 'armorer',
    name: t('Armero'),
    becomes: t('Se vuelve armero.'),
    block: { id: 'blast_furnace', name: t('Alto horno'), the: t('el alto horno||con su artículo'), recipe: [{ item: 'iron_ingot', n: 5 }, { item: 'furnace', n: 1 }, { item: 'smooth_stone', n: 3 }], note: t('La piedra lisa sale de volver a cocer piedra.') },
    outfit: t('Máscara de soldar y delantal oscuro.'),
    tip: t('La armadura de diamante ya viene encantada.'),
  },
  {
    id: 'toolsmith',
    name: t('Ferretero'),
    becomes: t('Se vuelve ferretero.'),
    block: { id: 'smithing_table', name: t('Mesa de herrería'), the: t('la mesa de herrería||con su artículo'), feminine: true, recipe: [{ item: 'iron_ingot', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: t('Delantal oscuro con un martillo; sin nada en la cara.'),
    tip: t('De Maestro siempre vende el pico de diamante.'),
  },
  {
    id: 'weaponsmith',
    name: t('Herrero de armas'),
    becomes: t('Se vuelve herrero de armas.'),
    block: { id: 'grindstone', name: t('Afiladora'), the: t('la afiladora||con su artículo'), feminine: true, recipe: [{ item: 'stick', n: 2 }, { item: 'stone_slab', n: 1 }, { item: 'planks', n: 2 }] },
    outfit: t('Parche en un ojo y delantal oscuro.'),
  },
  {
    id: 'mason',
    name: t('Albañil'),
    becomes: t('Se vuelve albañil.'),
    block: { id: 'stonecutter', name: t('Cortapiedras'), the: t('el cortapiedras||con su artículo'), recipe: [{ item: 'iron_ingot', n: 1 }, { item: 'stone', n: 3 }] },
    outfit: t('Delantal y guantes negros.'),
    tip: t('Para ganar esmeraldas con lo que sacas al minar.'),
  },
  {
    id: 'cartographer',
    name: t('Cartógrafo'),
    becomes: t('Se vuelve cartógrafo.'),
    block: { id: 'cartography_table', name: t('Mesa de cartografía'), the: t('la mesa de cartografía||con su artículo'), feminine: true, recipe: [{ item: 'paper', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: t('Monóculo dorado y bolsa con mapas.'),
    tip: t('Te compra papel y cristal. Sus mapas llevan a estructuras que ya puedes buscar en tu mapa.'),
  },
  {
    id: 'butcher',
    name: t('Carnicero'),
    becomes: t('Se vuelve carnicero.'),
    block: { id: 'smoker', name: t('Ahumador'), the: t('el ahumador||con su artículo'), recipe: [{ item: 'log', n: 4 }, { item: 'furnace', n: 1 }] },
    outfit: t('Cinta roja en la cabeza y delantal blanco.'),
  },
  {
    id: 'fisherman',
    name: t('Pescador'),
    becomes: t('Se vuelve pescador.'),
    block: { id: 'barrel', name: t('Barril'), the: t('el barril||con su artículo'), recipe: [{ item: 'planks', n: 6 }, { item: 'wooden_slab', n: 2 }] },
    outfit: t('Sombrero de pescador y pescados en el cinturón.'),
  },
  {
    id: 'shepherd',
    name: t('Pastor'),
    becomes: t('Se vuelve pastor.'),
    block: { id: 'loom', name: t('Telar'), the: t('el telar||con su artículo'), recipe: [{ item: 'string', n: 2 }, { item: 'planks', n: 2 }] },
    outfit: t('Sombrero café y ropa de lana blanca.'),
  },
  {
    id: 'leatherworker',
    name: t('Curtidor'),
    becomes: t('Se vuelve curtidor.'),
    block: { id: 'cauldron', name: t('Caldero'), the: t('el caldero||con su artículo'), recipe: [{ item: 'iron_ingot', n: 7 }] },
    outfit: t('Delantal y guantes de cuero café.'),
  },
]));

/** El comerciante errante no es un oficio: llega solo, sin bloque ni niveles. */
export const WANDERING_TRADER = perLanguage(() => Object.freeze({ id: 'wandering_trader', name: t('Comerciante errante'), outfit: t('Capa y capucha azules.') }));

/** @returns {Job|null} */
export function jobInfo(id) {
  return JOBS().find((j) => j.id === id) ?? null;
}

export function sellerName(id) {
  return id === WANDERING_TRADER().id ? WANDERING_TRADER().name : (jobInfo(id)?.name ?? null);
}
