// Cuentas de "Medir": puntos sobre el mapa unidos en una ruta, con lo que mide cada
// tramo y el total. Funciones puras (measure.test.mjs).
//
// - Los puntos son bloques enteros { x, z } de la dimensión que se ve.
// - Cada tramo es la distancia horizontal en línea recta (sin la altura), redondeada a
//   bloques enteros. El total es la suma de los tramos tal como se muestran, para que la
//   lista sume lo mismo que dice el total.
// - En la superficie también se dice lo que sería por el Nether (÷ 8); en el Nether, lo que
//   sería en la superficie (× 8). En el End no hay equivalente.

import { NETHER_SCALE } from '../../../core/tools/coords.mjs';
import { formatNumber, t, tn } from '../../../core/i18n/index.mjs';

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ from: Point, to: Point, blocks: number }} Segment
 */

/** Bloque entero de una posición con decimales (hacia abajo, también en negativos). */
export function toBlock(p) {
  return { x: Math.floor(p.x) + 0, z: Math.floor(p.z) + 0 };
}

export function samePoint(a, b) {
  return Boolean(a && b) && a.x === b.x && a.z === b.z;
}

/**
 * Agrega un punto al final. Si es el mismo bloque que el último, no cambia nada
 * (un doble clic no deja dos puntos encimados).
 * @param {Point[]} points
 * @param {Point} p
 * @returns {Point[]}
 */
export function addPoint(points, p) {
  const b = toBlock(p);
  if (samePoint(points[points.length - 1], b)) return points;
  return [...points, b];
}

/** Quita el último punto. */
export function removeLastPoint(points) {
  return points.length ? points.slice(0, -1) : points;
}

/** Mueve el punto `i` a otro bloque. */
export function movePoint(points, i, p) {
  if (i < 0 || i >= points.length) return points;
  const b = toBlock(p);
  if (samePoint(points[i], b)) return points;
  return points.map((q, j) => (j === i ? b : q));
}

/** Distancia horizontal entre dos bloques, redondeada. */
export function segmentBlocks(a, b) {
  return Math.round(Math.hypot(b.x - a.x, b.z - a.z));
}

/**
 * Tramos de la ruta y su total.
 * @param {Point[]} points
 * @returns {{ segments: Segment[], total: number }}
 */
export function measureRoute(points) {
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    segments.push({ from: points[i - 1], to: points[i], blocks: segmentBlocks(points[i - 1], points[i]) });
  }
  return { segments, total: segments.reduce((sum, s) => sum + s.blocks, 0) };
}

/**
 * Lo mismo medido en la otra dimensión.
 * @param {number} total  bloques en la dimensión actual
 * @param {'overworld'|'nether'|'end'} dim
 * @returns {{ label: string, blocks: number }|null}
 */
export function otherDimension(total, dim) {
  if (dim === 'overworld') return { label: t('Por el Nether'), blocks: Math.round(total / NETHER_SCALE) };
  if (dim === 'nether') return { label: t('En la superficie'), blocks: total * NETHER_SCALE };
  return null;
}

/** "1 bloque", "1,234 bloques", sin que el número quede solo al final de un renglón. */
export function formatBlocks(n) {
  return tn(n, '{n} bloque', '{n} bloques', { n: formatNumber(n) }).replaceAll(' ', '\u00a0');
}

/** Punto medio de un tramo, donde va su etiqueta. */
export function segmentMidpoint(seg) {
  return { x: (seg.from.x + seg.to.x) / 2, z: (seg.from.z + seg.to.z) / 2 };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function measureSummary(points, dim) {
  if (points.length < 2) return points.length ? t('Medir: toca otro punto del mapa') : t('Medir: toca el mapa para empezar');
  const { segments, total } = measureRoute(points);
  const n = segments.length;
  const other = otherDimension(total, dim);
  const values = { total: formatBlocks(total), other: other && formatNumber(other.blocks) };
  if (dim === 'overworld') return tn(n, 'Medir: {total} · {n} tramo · por el Nether: {other}', 'Medir: {total} · {n} tramos · por el Nether: {other}', values);
  if (dim === 'nether') return tn(n, 'Medir: {total} · {n} tramo · en la superficie: {other}', 'Medir: {total} · {n} tramos · en la superficie: {other}', values);
  return tn(n, 'Medir: {total} · {n} tramo', 'Medir: {total} · {n} tramos', values);
}
