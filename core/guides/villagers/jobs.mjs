// Los 13 oficios de los aldeanos: su bloque de trabajo, cómo se fabrica y cómo reconocerlos.

/** Los cinco niveles, como los nombra el juego en es_MX, con la insignia del cinturón. */
export const LEVELS = Object.freeze([
  { level: 1, name: 'Novato', badge: 'piedra', xp: 0 },
  { level: 2, name: 'Aprendiz', badge: 'hierro', xp: 10 },
  { level: 3, name: 'Viajero', badge: 'oro', xp: 70 },
  { level: 4, name: 'Experto', badge: 'esmeralda', xp: 150 },
  { level: 5, name: 'Maestro', badge: 'diamante', xp: 250 },
]);

export const levelName = (level) => LEVELS[level - 1]?.name ?? null;

/** De dónde es un aldeano: donde apareció o nació. Cambia su ropa y algunos intercambios. */
export const VILLAGER_TYPES = Object.freeze({
  plains: 'llanuras',
  desert: 'desierto',
  savanna: 'sabana',
  taiga: 'taiga',
  snow: 'nieve',
  swamp: 'pantano',
  jungle: 'selva',
});

/**
 * @typedef {object} Job
 * @property {string} id
 * @property {string} name
 * @property {{ id: string, name: string, article: 'un'|'una', recipe: { item: string, n: number }[], note?: string }} block
 * @property {string} outfit
 * @property {string} [tip]
 */

/** Los encantamientos que solo salen en cofres: nadie los vende (villagers.test.mjs los compara con la guía de encantamientos). */
export const BOOKS_NEVER_SOLD = 'Ninguno vende Velocidad de alma, Sigilo rápido ni Ráfaga de viento.';

/** @type {readonly Job[]} */
export const JOBS = Object.freeze([
  {
    id: 'librarian',
    name: 'Bibliotecario',
    block: { id: 'lectern', name: 'Atril', article: 'un', recipe: [{ item: 'wooden_slab', n: 4 }, { item: 'bookshelf', n: 1 }], note: 'La estantería: 6 tablones y 3 libros.' },
    outfit: 'Libro rojo en la cabeza y lentes.',
    tip: `El mejor para encantar: cada libro es de un encantamiento al azar, y se lo puedes cambiar hasta que salga el que quieres. ${BOOKS_NEVER_SOLD}`,
  },
  {
    id: 'farmer',
    name: 'Granjero',
    block: { id: 'composter', name: 'Compostador', article: 'un', recipe: [{ item: 'wooden_slab', n: 7 }] },
    outfit: 'Sombrero de paja.',
    tip: 'El más fácil para empezar: te compra lo que ya siembras.',
  },
  {
    id: 'fletcher',
    name: 'Flechero',
    block: { id: 'fletching_table', name: 'Mesa de arquería', article: 'una', recipe: [{ item: 'flint', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: 'Sombrero café con una pluma y carcaj.',
    tip: 'Con un árbol tienes palos de sobra para él.',
  },
  {
    id: 'cleric',
    name: 'Clérigo',
    block: { id: 'brewing_stand', name: 'Puesto de destilado', article: 'un', recipe: [{ item: 'blaze_rod', n: 1 }, { item: 'cobblestone', n: 3 }] },
    outfit: 'Túnica morada con orillas doradas.',
    tip: 'El único que vende perlas de Ender.',
  },
  {
    id: 'armorer',
    name: 'Armero',
    block: { id: 'blast_furnace', name: 'Alto horno', article: 'un', recipe: [{ item: 'iron_ingot', n: 5 }, { item: 'furnace', n: 1 }, { item: 'smooth_stone', n: 3 }], note: 'La piedra lisa sale de volver a cocer piedra.' },
    outfit: 'Máscara de soldar y delantal oscuro.',
    tip: 'La armadura de diamante ya viene encantada.',
  },
  {
    id: 'toolsmith',
    name: 'Ferretero',
    block: { id: 'smithing_table', name: 'Mesa de herrería', article: 'una', recipe: [{ item: 'iron_ingot', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: 'Delantal oscuro con un martillo; sin nada en la cara.',
    tip: 'De Maestro siempre vende el pico de diamante.',
  },
  {
    id: 'weaponsmith',
    name: 'Herrero de armas',
    block: { id: 'grindstone', name: 'Afiladora', article: 'una', recipe: [{ item: 'stick', n: 2 }, { item: 'stone_slab', n: 1 }, { item: 'planks', n: 2 }] },
    outfit: 'Parche en un ojo y delantal oscuro.',
  },
  {
    id: 'mason',
    name: 'Albañil',
    block: { id: 'stonecutter', name: 'Cortapiedras', article: 'un', recipe: [{ item: 'iron_ingot', n: 1 }, { item: 'stone', n: 3 }] },
    outfit: 'Delantal y guantes negros.',
    tip: 'Para ganar esmeraldas con lo que sacas al minar.',
  },
  {
    id: 'cartographer',
    name: 'Cartógrafo',
    block: { id: 'cartography_table', name: 'Mesa de cartografía', article: 'una', recipe: [{ item: 'paper', n: 2 }, { item: 'planks', n: 4 }] },
    outfit: 'Monóculo dorado y bolsa con mapas.',
    tip: 'Te compra papel y cristal. Sus mapas llevan a estructuras que ya puedes buscar en tu mapa.',
  },
  {
    id: 'butcher',
    name: 'Carnicero',
    block: { id: 'smoker', name: 'Ahumador', article: 'un', recipe: [{ item: 'log', n: 4 }, { item: 'furnace', n: 1 }] },
    outfit: 'Cinta roja en la cabeza y delantal blanco.',
  },
  {
    id: 'fisherman',
    name: 'Pescador',
    block: { id: 'barrel', name: 'Barril', article: 'un', recipe: [{ item: 'planks', n: 6 }, { item: 'wooden_slab', n: 2 }] },
    outfit: 'Sombrero de pescador y pescados en el cinturón.',
  },
  {
    id: 'shepherd',
    name: 'Pastor',
    block: { id: 'loom', name: 'Telar', article: 'un', recipe: [{ item: 'string', n: 2 }, { item: 'planks', n: 2 }] },
    outfit: 'Sombrero café y ropa de lana blanca.',
  },
  {
    id: 'leatherworker',
    name: 'Curtidor',
    block: { id: 'cauldron', name: 'Caldero', article: 'un', recipe: [{ item: 'iron_ingot', n: 7 }] },
    outfit: 'Delantal y guantes de cuero café.',
  },
]);

/** El comerciante errante no es un oficio: llega solo, sin bloque ni niveles. */
export const WANDERING_TRADER = Object.freeze({ id: 'wandering_trader', name: 'Comerciante errante', outfit: 'Capa y capucha azules.' });

/** @returns {Job|null} */
export function jobInfo(id) {
  return JOBS.find((j) => j.id === id) ?? null;
}

export function sellerName(id) {
  return id === WANDERING_TRADER.id ? WANDERING_TRADER.name : (jobInfo(id)?.name ?? null);
}
