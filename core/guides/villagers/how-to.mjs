// "Cómo se hace": tener al aldeano que quieres, bajarle los precios y lo que cambia con el
// experimento de intercambios. Los textos van aquí para que las pruebas revisen sus lugares y
// lo que depende de la versión.

import { ENCHANTMENTS, ITEMS as ENCHANTABLE, TRADE_EXPERIMENT_UNSOLD } from '../enchanting/data.mjs';
import { enchantLabel } from '../enchanting/plan.mjs';
import { inVersion } from '../version.mjs';
import { WANDERING_TRADER, jobInfo } from './jobs.mjs';
import { atLeast } from './search.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

/** @typedef {import('../../../ui/src/screens/guides/kit/FindOnMap.jsx').MapPlace} MapPlace */

/** @type {MapPlace} */
export const VILLAGE = Object.freeze({ kind: 'structure', id: 'village', dim: 'overworld' });
/** @type {MapPlace} */
export const IGLOO = Object.freeze({ kind: 'structure', id: 'igloo', dim: 'overworld', want: 'basement' });

/**
 * @typedef {{ title: string, text: string, place?: MapPlace }} Step  place: dónde buscarlo en el mapa
 * @typedef {{ item: string, n?: number, label?: string, note?: string }} Need
 */

/** Lo que hace falta para darle un oficio a un aldeano. @returns {Need[]} */
export function jobNeeds(jobId) {
  const { block } = jobInfo(jobId);
  return [
    { item: 'bed', note: t('Sin una cama para él no toma oficio.') },
    ...block.recipe.map((part) => ({ ...part, note: t('Para {block}.', { block: block.the }) })),
  ];
}

/** Tener al aldeano que quieres. @returns {Step[]} */
export function jobSteps(jobId) {
  const { becomes, block } = jobInfo(jobId);
  // En español, "lo" o "la" es el bloque; en los demás idiomas se puede decir igual en las dos.
  const near = block.feminine
    ? t('A menos de 16 bloques de él, en el mismo piso y sin otro aldeano que la use.')
    : t('A menos de 16 bloques de él, en el mismo piso y sin otro aldeano que lo use.');
  const again = block.feminine
    ? t('¿No te sirve? Rompe {block}, espera a que pierda el oficio y ponla otra vez: cambian sus intercambios.', { block: block.the })
    : t('¿No te sirve? Rompe {block}, espera a que pierda el oficio y ponlo otra vez: cambian sus intercambios.', { block: block.the });
  return [
    { title: t('Consigue un aldeano adulto.'), text: t('De una aldea, o deja que dos críen: 3 panes o 12 zanahorias, papas o betabeles para cada uno, y una cama libre. Los de túnica verde y los bebés no toman oficio.'), place: VILLAGE },
    { title: t('Ponle una cama y {block}.', { block: block.the }), text: `${near} ${becomes}` },
    { title: t('Mira qué ofrece antes de comerciar.'), text: again },
    { title: t('Haz un intercambio para fijarlo.'), text: t('Desde ese momento se queda con su oficio y con lo que ofrece, aunque rompas el bloque.') },
    { title: t('Súbelo de nivel.'), text: t('Cada intercambio le da experiencia. La insignia de su cinturón va de piedra a hierro, oro, esmeralda y diamante.') },
    { title: t('Déjalo reponer.'), text: t('Lo que se agota vuelve cuando trabaja en su bloque, hasta 2 veces al día. También necesita su cama.') },
  ];
}

/** Lo que hace falta para curar a un aldeano zombi. @type {() => readonly Need[]} */
export const CURE_NEEDS = perLanguage(() => Object.freeze([
  { item: 'splash_weakness', n: 1, note: t('En el sótano de un iglú hay una lista. En el juego sale como «Poción de debilidad de salpicadura».') },
  { item: 'golden_apple', n: 1, note: t('8 lingotes de oro y una manzana, o el cofre del sótano del iglú. La encantada no sirve.') },
  { item: 'iron_bars', label: t('Barras de hierro y camas'), note: t('Opcional: cerca de él, aceleran un poco la cura.') },
]));

/** Curar a un aldeano zombi. @returns {Step[]} */
export function cureSteps(version) {
  return [
    { title: t('Consigue un aldeano zombi.'), text: t('Si un zombi mata a un aldeano, en Normal se convierte la mitad de las veces y en Difícil siempre. En Fácil, nunca. Más o menos la mitad de los iglús tiene uno en el sótano.'), place: IGLOO },
    { title: t('Enciérralo bajo techo.'), text: t('El sol lo quema y, mientras se cura, pega más fuerte.') },
    { title: t('Lánzale la poción de Debilidad.'), text: t('Luego acércate con la manzana de oro en la mano y elige Curar.') },
    { title: atLeast(version, '1.20.40') ? t('Espera de 3 a 5 minutos.') : t('Espera casi 2 minutos.'), text: t('Si ya habías comerciado con él, conserva su oficio y sus intercambios.') },
    {
      title: t('Compra más barato.'),
      text: atLeast(version, '1.20.30')
        ? t('La rebaja es para ti y no se quita. Solo cuenta la primera vez que lo curas.')
        : t('La rebaja es para ti y no se quita. En tu versión, curarlo otra vez la hace más grande.'),
    },
  ];
}

/** Otras formas de pagar menos. @type {() => readonly Step[]} */
export const CHEAPER = perLanguage(() => Object.freeze([
  { title: t('Héroe de la aldea.'), text: t('Lo ganas al vencer una invasión. Por 40 minutos todo cuesta 30 % menos, salvo lo que ya vale 1 esmeralda.') },
  { title: t('No agotes siempre lo mismo.'), text: t('Lo que más compras sube de precio. Deja que reponga sin comprarlo y vuelve a bajar.') },
]));

/** El experimento, con el nombre que tiene al crear el mundo. */
export const EXPERIMENT_NAME = perLanguage(() => t('Reequilibrio de intercambios de los aldeanos'));

/**
 * Con el experimento, los libros dependen de dónde es el bibliotecario. `master`: el que vende
 * seguro de nivel Maestro; `others`: los únicos que pueden salirle antes.
 */
export const EXPERIMENT_BOOKS = perLanguage(() => {
  const books = (type, master, others) => ({ type, master: enchantLabel(...master), others: others.map((id) => ENCHANTMENTS()[id].name) });
  return Object.freeze([
    books('swamp', ['mending', 1], ['depth_strider', 'respiration', 'vanishing']),
    books('snow', ['silk_touch', 1], ['aqua_affinity', 'looting', 'frost_walker']),
    books('taiga', ['fortune', 2], ['blast_protection', 'fire_aspect', 'flame']),
    books('desert', ['efficiency', 3], ['fire_protection', 'thorns', 'infinity']),
    books('jungle', ['unbreaking', 2], ['feather_falling', 'projectile_protection', 'power']),
    books('plains', ['protection', 3], ['punch', 'smite', 'bane_of_arthropods']),
    books('savanna', ['sharpness', 3], ['knockback', 'binding']),
  ]);
});

/** Donde no hay aldeas: el aldeano tiene que nacer ahí. @type {readonly MapPlace[]} */
export const EXPERIMENT_BIOMES = Object.freeze([
  { kind: 'biome', id: 'swamp', dim: 'overworld' },
  { kind: 'biome', id: 'jungle', dim: 'overworld' },
]);

/** Lo que cambia para el bibliotecario: de qué ya no hay libros, de lo que existe en esa versión. */
function librarianNote(version) {
  const has = (id) => TRADE_EXPERIMENT_UNSOLD.includes(id) && inVersion(ENCHANTABLE()[id], version);
  if (has('spear')) return t('Los libros dependen de dónde es el bibliotecario, y ya no vende los que son solo para ballesta, caña de pescar, tridente, maza ni lanza.');
  if (has('mace')) return t('Los libros dependen de dónde es el bibliotecario, y ya no vende los que son solo para ballesta, caña de pescar, tridente ni maza.');
  return t('Los libros dependen de dónde es el bibliotecario, y ya no vende los que son solo para ballesta, caña de pescar ni tridente.');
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
  if (job === 'librarian' && inExperiment) return librarianNote(version);
  if (job === 'armorer' && later) return t('La armadura de diamante también cuesta diamantes, y la cota de malla solo la venden los de selva y pantano.');
  if (job === 'cartographer' && later && !shipped) return t('Ya vende los mapas de aldeas que llegaron a todos en la 1.21.70.');
  if (job === WANDERING_TRADER().id && inExperiment && !shipped) return t('También te compra cosas y vende troncos, como para todos desde la 1.21.70.');
  return null;
}

/** Cómo funciona el comerciante errante. @returns {string[]} */
export function traderFacts(version) {
  return [
    t('Llega solo, de vez en cuando, cerca de ti y con dos llamas. Una campana cerca lo atrae hacia ella.'),
    atLeast(version, '1.21.70') ? t('Trae 9 intercambios al azar: 2 de cosas que compra y 7 de cosas que vende.') : t('Trae 6 intercambios al azar.'),
    t('No repone ni sube de nivel, y se va después de unos días.'),
  ];
}
