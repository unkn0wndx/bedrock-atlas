// Los caballos de Bedrock: colores, manchas, rangos, comida, armaduras y parientes. Fuentes y lo que
// falta confirmar: docs/guides/horses.md. Las cuentas están en plan.mjs.

import { perLanguage, t } from '../../i18n/index.mjs';

/** Desde aquí una cría puede salir de otro color y ser mejor que sus dos padres. */
export const NEW_BREEDING = '1.19.70';

/**
 * @typedef {'white'|'creamy'|'chestnut'|'brown'|'black'|'gray'|'dark_brown'} ColorId
 * @typedef {'none'|'white'|'white_field'|'white_dots'|'black_dots'} MarkId
 * @typedef {'health'|'speed'|'jump'} StatId
 */

/** Los siete salen igual de seguido. El juego no les pone nombre: estos son nuestros. */
export const COLORS = perLanguage(() => Object.freeze([
  { id: 'white', label: t('Blanco||caballo'), other: 'white' },
  { id: 'creamy', label: t('Café claro||caballo'), other: 'creamy crema bayo' },
  { id: 'chestnut', label: t('Castaño||caballo'), other: 'chestnut alazan' },
  { id: 'brown', label: t('Café||caballo'), other: 'brown marron' },
  { id: 'dark_brown', label: t('Café oscuro||caballo'), other: 'dark brown marron oscuro' },
  { id: 'black', label: t('Negro||caballo'), other: 'black' },
  { id: 'gray', label: t('Gris||caballo'), other: 'gray grey' },
]));

/** También salen igual de seguido. */
export const MARKS = perLanguage(() => Object.freeze([
  { id: 'none', label: t('Sin manchas') },
  { id: 'white', label: t('Patas y cara blancas') },
  { id: 'white_field', label: t('Manchas blancas') },
  { id: 'white_dots', label: t('Puntos blancos') },
  { id: 'black_dots', label: t('Puntos negros') },
]));

/** Con qué probabilidad salen al azar, en lugar de copiar a un padre. */
export const RANDOM_CHANCE = Object.freeze({ color: 0.111, mark: 0.2 });

/** El mínimo y el máximo que guarda el juego. Son los mismos para un salvaje y para una cría. */
export const STATS = Object.freeze({
  health: Object.freeze({ min: 15, max: 30 }),
  speed: Object.freeze({ min: 0.1125, max: 0.3375 }),
  jump: Object.freeze({ min: 0.4, max: 1 }),
});

/**
 * Lo que come. `heal`: puntos de vida (2 son un corazón). `grow`: segundos que adelanta a una cría.
 * `temper`: cuánta confianza da al domarlo, de 100. `breeds`: con esto crían.
 */
export const FOODS = perLanguage(() => Object.freeze([
  { id: 'golden_carrot', label: t('Zanahoria de oro'), heal: 4, grow: 60, temper: 5, breeds: true },
  { id: 'golden_apple', label: t('Manzana de oro'), heal: 10, grow: 240, temper: 10, breeds: true },
  { id: 'enchanted_golden_apple', label: t('Manzana dorada encantada'), heal: 10, grow: 240, temper: 10, breeds: true },
  { id: 'hay', label: t('Fardo de heno'), heal: 20, grow: 180, temper: 0 },
  { id: 'apple', label: t('Manzana'), heal: 3, grow: 60, temper: 3 },
  { id: 'carrot', label: t('Zanahoria'), heal: 3, grow: 60, temper: 3, since: '1.21.90' },
  { id: 'wheat', label: t('Trigo'), heal: 2, grow: 20, temper: 3 },
  { id: 'sugar', label: t('Azúcar'), heal: 1, grow: 30, temper: 3 },
]));

/** Segundos que tarda en crecer, y los que esperan los padres para criar otra vez. */
export const GROW_SECONDS = 1200;
export const COOLDOWN_SECONDS = 60;

/** Las armaduras, de la que menos protege a la que más. `loot`: se busca en la guía de cofres. */
export const ARMORS = perLanguage(() => Object.freeze([
  { id: 'leather', label: t('De cuero||armadura de caballo'), points: 3, how: t('Se fabrica con 7 de cuero.') },
  { id: 'copper', label: t('De cobre||armadura de caballo'), points: 4, since: '1.21.111', how: t('Solo sale en cofres.') },
  { id: 'iron', label: t('De hierro||armadura de caballo'), points: 5, how: t('Solo sale en cofres.') },
  { id: 'gold', label: t('De oro||armadura de caballo'), points: 7, how: t('Solo sale en cofres.') },
  { id: 'diamond', label: t('De diamante||armadura de caballo'), points: 11, how: t('Solo sale en cofres.') },
  { id: 'netherite', label: t('De Netherita||armadura de caballo'), points: 19, since: '1.21.130', how: t('En una mesa de herrería: la de diamante, un lingote de Netherita y una plantilla de mejora.') },
]));

/** Dónde aparecen, del bioma donde más hay al que menos. */
export const HORSE_BIOMES = Object.freeze(['plains', 'sunflower_plains', 'savanna']);

/**
 * Los parientes. Los números van como los guarda el juego: uno si es fijo, dos si cambia de uno a otro.
 * @typedef {{ id: 'donkey'|'mule'|'skeleton'|'zombie', label: string, health: number|[number, number], speed: number|[number, number], jump: number|[number, number], other: string }} Kin
 * @type {() => readonly Kin[]}
 */
export const KIN = perLanguage(() => Object.freeze([
  { id: 'donkey', label: t('Burro'), health: [15, 30], speed: 0.175, jump: 0.5, other: 'donkey asno cofre' },
  { id: 'mule', label: t('Mula'), health: [15, 30], speed: 0.175, jump: 0.5, other: 'mule cofre' },
  { id: 'skeleton', label: t('Caballo esqueleto'), health: 15, speed: 0.2, jump: [0.4, 1], other: 'skeleton horse trampa rayo tormenta' },
  { id: 'zombie', label: t('Caballo zombi'), health: 25, speed: [0.205, 0.275], jump: [0.5, 0.7], other: 'zombie horse hongo' },
]));

/** Versiones donde cambia algo de esta guía. */
export const HORSE_MILESTONES = Object.freeze(['26.10', '26.0', '1.21.130', '1.21.111', '1.21.90', NEW_BREEDING]);

const byId = (list) => (id) => list().find((x) => x.id === id) ?? null;
export const colorById = byId(COLORS);
export const markById = byId(MARKS);
export const kinById = byId(KIN);
