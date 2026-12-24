// Textos de las herramientas del mapa que dependen de un cálculo.

import { MAX_COORDINATE } from '../../../core/tools/coords.mjs';
import { currentLocale, formatNumber, perLanguage, t } from '../../../core/i18n/index.mjs';

/** Los rumbos de core/tools. */
const TOWARD = perLanguage(() => ({
  N: t('hacia el norte'),
  NE: t('hacia el noreste'),
  E: t('hacia el este'),
  SE: t('hacia el sureste'),
  S: t('hacia el sur'),
  SW: t('hacia el suroeste'),
  W: t('hacia el oeste'),
  NW: t('hacia el noroeste'),
}));

/**
 * "hacia el noreste", para ponerlo en una frase como un dato.
 * @param {import('../../../core/tools/coords.mjs').Direction} direction
 */
export const toward = (direction) => TOWARD()[direction];

const oneDecimal = perLanguage(() => new Intl.NumberFormat(currentLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

/**
 * Un tiempo en pocas palabras: "menos de 1 min", "2.5 min", "1 h 5 min".
 * @param {number} seconds
 */
export function formatDuration(seconds) {
  const minutes = seconds / 60;
  if (minutes < 1) return t('menos de 1 min');
  if (minutes < 10) return `${oneDecimal().format(minutes)} min`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * Tiempo caminando, en frases cortas: "menos de 1 min", "2.5 min caminando", "1 h 5 min caminando".
 * @param {number} seconds
 */
export function formatWalk(seconds) {
  const time = formatDuration(seconds);
  return seconds < 60 ? time : t('{time} caminando', { time });
}

/**
 * Distancia aproximada en palabras: "a menos de 1 bloque", "a 1 bloque", "a unos 6 bloques".
 * @param {number} blocks Ya redondeado.
 */
export function blocksAway(blocks) {
  if (blocks < 1) return t('a menos de 1 bloque');
  if (blocks === 1) return t('a 1 bloque');
  return t('a unos {blocks} bloques', { blocks });
}

/**
 * Por qué no sirve lo que se escribió en un campo de coordenada, para ponerlo abajo.
 * @param {'empty'|'invalid'|'range'|null} problem  de readCoordinate (core/tools/coords.mjs)
 */
export function coordinateProblem(problem) {
  if (!problem) return null;
  if (problem !== 'range') return t('Número entero');
  return t('Entre {min} y {max}', { min: formatNumber(-MAX_COORDINATE), max: formatNumber(MAX_COORDINATE) });
}

/** Nombre para mostrar de un marcador. */
export function markerName(marker) {
  const name = typeof marker?.name === 'string' ? marker.name.trim() : '';
  return name || t('Sin nombre');
}
