// Lo que la guía de caballos explica: medir, mejorar, domar, criar, los parientes y lo que en Java es
// distinto. Los números salen de data.mjs y plan.mjs. Fuentes: docs/guides/horses.md.

import { perLanguage, t } from '../../i18n/index.mjs';
import { inVersion } from '../version.mjs';
import { colorById, markById } from './data.mjs';
import { newBreeding } from './plan.mjs';

/** @typedef {{ title: string, text: string }} Step */

const atLeast = (version, since) => inVersion({ since }, version);

/** "Castaño · Puntos blancos". */
export const lookText = ({ color, mark }) => `${colorById(color).label} · ${markById(mark).label}`;

/** Cómo medir cada cosa sin comandos. @type {() => Record<import('./data.mjs').StatId, string>} */
export const HOW_TO_MEASURE = perLanguage(() => Object.freeze({
  health: t('Móntalo y cuenta los corazones que salen en la pantalla.'),
  speed: t('Haz una pista recta y plana de 100 bloques, con unos más antes para entrar ya corriendo. Toma el tiempo.'),
  jump: t('Pon paredes de 2 a 5 bloques y medio, con losas para los medios. Llena la barra de salto y anota la más alta que pase.'),
}));

/** Cómo sacar mejores caballos. @returns {Step[]} */
export function improveTips(version) {
  const start = { title: t('Escoge bien a los primeros.'), text: t('Un salvaje que camina rápido suelto también es rápido montado. Buscar más al principio ahorra muchas crías.') };
  if (!newBreeding(version)) {
    return [start, { title: t('No esperes mucho de las crías.'), text: t('En tu versión la cría es el promedio de sus padres y de un caballo al azar: con dos buenos, casi siempre empeora. Cambió en la 1.19.70.') }];
  }
  return [
    start,
    { title: t('Cruza dos buenos y parecidos.'), text: t('Uno excelente con uno malo casi nunca da algo mejor que el excelente.') },
    { title: t('Quédate siempre con los dos mejores.'), text: t('Cuando una cría supera a uno de sus padres, toma su lugar. Corazones, velocidad y salto se sortean aparte.') },
  ];
}

/** Domar uno salvaje. @returns {Step[]} */
export const tameSteps = (version) => [
  { title: t('Móntalo hasta que no te tire.'), text: t('Sin comida tarda unos 11 intentos. Si traes una silla o una armadura de caballo en la mano, te rechaza.') },
  { title: t('Dale de comer para tardar menos.'), text: t('Una manzana de oro vale por dos intentos. El azúcar, el trigo y las manzanas, por poco más de medio.') },
  {
    title: t('Ponle una silla.'),
    text: atLeast(version, '1.21.90')
      ? t('Se fabrica con 3 de cuero y 1 lingote de hierro. Sin ella te lleva, pero no lo puedes dirigir.')
      : t('En tu versión no se fabrica: sale en cofres o la vende un curtidor. Sin ella te lleva, pero no lo puedes dirigir.'),
  },
];

/** Tener crías. @returns {Step[]} */
export const breedSteps = (version) => [
  { title: t('Junta a dos adultos domados.'), text: t('Los salvajes no crían.') },
  { title: t('Dale una zanahoria de oro a cada uno.'), text: t('Es lo más barato: 1 zanahoria y 8 pepitas de oro. También sirve una manzana de oro.') },
  { title: t('Espera a que crezca.'), text: t('Tarda 20 minutos. Con 5 manzanas de oro o 7 fardos de heno crece de una vez.') },
  { title: t('Dómala de grande.'), text: t('Nace salvaje, aunque sus padres estén domados.') },
  { title: t('Crúzalos otra vez.'), text: t('Los padres descansan más o menos 1 minuto.') },
  ...(atLeast(version, '26.10') ? [{ title: t('¿La quieres siempre chiquita?'), text: t('Con un diente de león dorado deja de crecer. Con otro, sigue creciendo.') }] : []),
];

/** Lo que conviene saber de cada pariente en esa versión. @returns {string[]} */
export function kinFacts(id, version) {
  if (id === 'donkey') {
    return [
      t('Le puedes poner un cofre: 15 espacios. No usa armadura.'),
      t('Dos burros dan un burro. Un burro y un caballo dan una mula.'),
      t('En Bedrock todos corren y saltan igual: criarlos para que sean más rápidos no sirve.'),
    ];
  }
  if (id === 'mule') {
    return [
      t('Sale de cruzar un caballo con un burro, los dos domados. Nace salvaje y no puede tener crías.'),
      t('Le puedes poner un cofre: 15 espacios. No usa armadura.'),
      t('No está confirmado que en Bedrock herede la velocidad del caballo. Mídela: si tarda unos 13 segundos en 100 bloques, no la heredó.'),
    ];
  }
  if (id === 'skeleton') {
    return [
      t('En una tormenta, un rayo puede dejar uno solo. Al acercarte a 10 bloques aparecen cuatro jinetes esqueleto.'),
      t('Derrota al jinete y móntalo: ya está domado y no necesita silla.'),
      t('Te lleva por debajo del agua sin tirarte, pero tú sí te ahogas.'),
      t('No come, así que no lo puedes curar. Tampoco tiene crías.'),
    ];
  }
  if (!atLeast(version, '1.21.130')) return [t('En tu versión no aparece solo ni se puede montar. Eso llegó con la 1.21.130.')];
  return [
    t('Aparece de noche en llanuras y sabanas, con un zombi encima que trae una lanza.'),
    t('Derrota al jinete y dómalo como a un caballo. El hongo rojo lo cura y ayuda a domarlo.'),
    t('Se quema con el sol, salvo que lleve una armadura de caballo.'),
    t('No puede tener crías.'),
  ];
}

/** Dónde buscar burros en el mapa: los prados llegaron en la 1.18 y las sabanas, en la 1.21.70. */
export const donkeyBiomes = (version) => ['plains', ...(atLeast(version, '1.18') ? ['meadow'] : []), ...(atLeast(version, '1.21.70') ? ['savanna'] : [])];

/** Lo que en los videos de Java, o en los viejos, es distinto. @returns {string[]} */
export const otherEditions = (version) => [
  t('Los padres descansan más o menos 1 minuto entre crías. En Java son 5.'),
  t('Los burros no mejoran al criarlos. En Java sí.'),
  t('El caballo esqueleto no necesita silla. En Java sí.'),
  ...(newBreeding(version) ? [t('Darles poción de velocidad antes de cruzarlos ya no hace más rápida a la cría.')] : []),
];
