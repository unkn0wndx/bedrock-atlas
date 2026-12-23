// "Cómo se hace": tener al aldeano que quieres, bajarle los precios y lo que cambia con el
// experimento de intercambios. Los textos van aquí para que las pruebas revisen sus lugares y
// lo que depende de la versión.

import { ITEMS as ENCHANTABLE, TRADE_EXPERIMENT_UNSOLD } from '../enchanting/data.mjs';
import { inVersion } from '../version.mjs';
import { WANDERING_TRADER, jobInfo } from './jobs.mjs';
import { atLeast } from './search.mjs';

/** @typedef {import('../../../ui/src/screens/guides/kit/FindOnMap.jsx').MapPlace} MapPlace */

/** @type {MapPlace} */
export const VILLAGE = Object.freeze({ kind: 'structure', id: 'village', dim: 'overworld' });
/** @type {MapPlace} */
export const IGLOO = Object.freeze({ kind: 'structure', id: 'igloo', dim: 'overworld' });

/**
 * @typedef {{ title: string, text: string, place?: MapPlace }} Step  place: dónde buscarlo en el mapa
 * @typedef {{ item: string, n?: number, label?: string, note?: string }} Need
 */

/** Lo que hace falta para darle un oficio a un aldeano. @returns {Need[]} */
export function jobNeeds(jobId) {
  const { block } = jobInfo(jobId);
  return [
    { item: 'bed', note: 'Sin una cama para él no toma oficio.' },
    ...block.recipe.map((part) => ({ ...part, note: `Para ${block.article === 'una' ? 'la' : 'el'} ${block.name.toLowerCase()}.` })),
  ];
}

/** Tener al aldeano que quieres. @returns {Step[]} */
export function jobSteps(jobId) {
  const { name, block } = jobInfo(jobId);
  const the = block.article === 'una' ? 'la' : 'el';
  const it = block.article === 'una' ? 'la' : 'lo';
  return [
    { title: 'Consigue un aldeano adulto.', text: 'De una aldea, o deja que dos críen: 3 panes o 12 zanahorias, papas o betabeles para cada uno, y una cama libre. Los de túnica verde y los bebés no toman oficio.', place: VILLAGE },
    { title: `Ponle una cama y ${the} ${block.name.toLowerCase()}.`, text: `A menos de 16 bloques de él, en el mismo piso y sin otro aldeano que ${it} use. Se vuelve ${name.toLowerCase()}.` },
    { title: 'Mira qué ofrece antes de comerciar.', text: `¿No te sirve? Rompe ${the} ${block.name.toLowerCase()}, espera a que pierda el oficio y pon${it} otra vez: cambian sus intercambios.` },
    { title: 'Haz un intercambio para fijarlo.', text: 'Desde ese momento se queda con su oficio y con lo que ofrece, aunque rompas el bloque.' },
    { title: 'Súbelo de nivel.', text: 'Cada intercambio le da experiencia. La insignia de su cinturón va de piedra a hierro, oro, esmeralda y diamante.' },
    { title: 'Déjalo reponer.', text: 'Lo que se agota vuelve cuando trabaja en su bloque, hasta 2 veces al día. También necesita su cama.' },
  ];
}

/** Lo que hace falta para curar a un aldeano zombi. @type {readonly Need[]} */
export const CURE_NEEDS = Object.freeze([
  { item: 'splash_weakness', n: 1, note: 'En el sótano de un iglú hay una lista. En el juego sale como «Poción de debilidad de salpicadura».' },
  { item: 'golden_apple', n: 1, note: '8 lingotes de oro y una manzana, o el cofre del sótano del iglú. La encantada no sirve.' },
  { item: 'iron_bars', label: 'Barras de hierro y camas', note: 'Opcional: cerca de él, aceleran un poco la cura.' },
]);

/** Curar a un aldeano zombi. @returns {Step[]} */
export function cureSteps(version) {
  return [
    { title: 'Consigue un aldeano zombi.', text: 'Si un zombi mata a un aldeano, en Normal se convierte la mitad de las veces y en Difícil siempre. En Fácil, nunca. Más o menos la mitad de los iglús tiene uno en el sótano.', place: IGLOO },
    { title: 'Enciérralo bajo techo.', text: 'El sol lo quema y, mientras se cura, pega más fuerte.' },
    { title: 'Lánzale la poción de Debilidad.', text: 'Luego acércate con la manzana de oro en la mano y elige Curar.' },
    { title: atLeast(version, '1.20.40') ? 'Espera de 3 a 5 minutos.' : 'Espera casi 2 minutos.', text: 'Si ya habías comerciado con él, conserva su oficio y sus intercambios.' },
    {
      title: 'Compra más barato.',
      text: atLeast(version, '1.20.30')
        ? 'La rebaja es para ti y no se quita. Solo cuenta la primera vez que lo curas.'
        : 'La rebaja es para ti y no se quita. En tu versión, curarlo otra vez la hace más grande.',
    },
  ];
}

/** Otras formas de pagar menos. @type {readonly Step[]} */
export const CHEAPER = Object.freeze([
  { title: 'Héroe de la aldea.', text: 'Lo ganas al vencer una invasión. Por 40 minutos todo cuesta 30 % menos, salvo lo que ya vale 1 esmeralda.' },
  { title: 'No agotes siempre lo mismo.', text: 'Lo que más compras sube de precio. Deja que reponga sin comprarlo y vuelve a bajar.' },
]);

/** El experimento, con el nombre que tiene al crear el mundo. */
export const EXPERIMENT_NAME = 'Reequilibrio de intercambios de los aldeanos';

/**
 * Con el experimento, los libros dependen de dónde es el bibliotecario. `master`: el que vende
 * seguro de nivel Maestro; `others`: los únicos que pueden salirle antes.
 */
export const EXPERIMENT_BOOKS = Object.freeze([
  { type: 'swamp', master: 'Reparación', others: ['Agilidad acuática', 'Respiración', 'Maldición de desaparición'] },
  { type: 'snow', master: 'Toque sedoso', others: ['Afinidad acuática', 'Saqueo', 'Paso helado'] },
  { type: 'taiga', master: 'Fortuna II', others: ['Protección de ráfagas', 'Aspecto ígneo', 'Fuego'] },
  { type: 'desert', master: 'Eficiencia III', others: ['Protección contra el fuego', 'Espinas', 'Infinidad'] },
  { type: 'jungle', master: 'Irrompible II', others: ['Caída de pluma', 'Protección contra proyectiles', 'Poder'] },
  { type: 'plains', master: 'Protección III', others: ['Puñetazo', 'Castigo', 'Daño de los artrópodos'] },
  { type: 'savanna', master: 'Filo III', others: ['Empuje', 'Maldición de atadura'] },
]);

/** Donde no hay aldeas: el aldeano tiene que nacer ahí. @type {readonly MapPlace[]} */
export const EXPERIMENT_BIOMES = Object.freeze([
  { kind: 'biome', id: 'swamp', dim: 'overworld' },
  { kind: 'biome', id: 'jungle', dim: 'overworld' },
]);

/** "ballesta, caña de pescar ni tridente": de qué ya no hay libros, de lo que existe en esa versión. */
function unsoldBooks(version) {
  const names = TRADE_EXPERIMENT_UNSOLD.filter((id) => inVersion(ENCHANTABLE[id], version)).map((id) => ENCHANTABLE[id].name.toLowerCase());
  return `${names.slice(0, -1).join(', ')} ni ${names.at(-1)}`;
}

/**
 * Lo que cambia para un oficio si el mundo tiene prendido el experimento, o null si nada.
 * El cartógrafo y el comerciante errante salieron de él en la 1.21.70: desde ahí son así para todos.
 * @returns {string|null}
 */
export function experimentNote(job, version) {
  const inExperiment = atLeast(version, '1.20.30');
  const later = atLeast(version, '1.20.40');
  const shipped = atLeast(version, '1.21.70');
  if (job === 'librarian' && inExperiment) return `Los libros dependen de dónde es el bibliotecario, y ya no vende los que son solo para ${unsoldBooks(version)}.`;
  if (job === 'armorer' && later) return 'La armadura de diamante también cuesta diamantes, y la cota de malla solo la venden los de selva y pantano.';
  if (job === 'cartographer' && later && !shipped) return 'Ya vende los mapas de aldeas que llegaron a todos en la 1.21.70.';
  if (job === WANDERING_TRADER.id && inExperiment && !shipped) return 'También te compra cosas y vende troncos, como para todos desde la 1.21.70.';
  return null;
}

/** Cómo funciona el comerciante errante. @returns {string[]} */
export function traderFacts(version) {
  return [
    'Llega solo, de vez en cuando, cerca de ti y con dos llamas. Una campana cerca lo atrae hacia ella.',
    atLeast(version, '1.21.70') ? 'Trae 9 intercambios al azar: 2 de cosas que compra y 7 de cosas que vende.' : 'Trae 6 intercambios al azar.',
    'No repone ni sube de nivel, y se va después de unos días.',
  ];
}
