// Textos de las herramientas del mapa que dependen de un cálculo.

/** Rumbos de core/tools en palabras ("hacia el noreste"). */
export const DIRECTION_WORDS = {
  N: 'norte',
  NE: 'noreste',
  E: 'este',
  SE: 'sureste',
  S: 'sur',
  SW: 'suroeste',
  W: 'oeste',
  NW: 'noroeste',
};

/**
 * Un tiempo en pocas palabras: "menos de 1 min", "2.5 min", "1 h 5 min".
 * @param {number} seconds
 */
export function formatDuration(seconds) {
  const minutes = seconds / 60;
  if (minutes < 1) return 'menos de 1 min';
  if (minutes < 10) return `${minutes.toFixed(1)} min`;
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
  return seconds < 60 ? time : `${time} caminando`;
}

/**
 * Distancia aproximada en palabras: "a menos de 1 bloque", "a 1 bloque", "a unos 6 bloques".
 * @param {number} blocks Ya redondeado.
 */
export function blocksAway(blocks) {
  if (blocks < 1) return 'a menos de 1 bloque';
  if (blocks === 1) return 'a 1 bloque';
  return `a unos ${blocks} bloques`;
}

/** Nombre para mostrar de un marcador. */
export function markerName(marker) {
  const name = typeof marker?.name === 'string' ? marker.name.trim() : '';
  return name || 'Sin nombre';
}
