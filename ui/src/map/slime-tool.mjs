// "Chunk de slimes más cercano" en el mapa: el chunk que da nearestSlimeChunk (core/tools),
// los bloques que cubre, cuánto hay que caminar y hacia dónde, lo que se dibuja y los textos.
// Funciones puras (slime-tool.test.mjs). Solo en la superficie.

import { CHUNK_SIZE, SLIME_MAX_Y, direction, nearestSlimeChunk } from '../../../core/tools/index.mjs';
import { formatBlocks } from './measure.mjs';
import { toward } from '../screens/tools/text.js';
import { t, tn } from '../../../core/i18n/index.mjs';

/**
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ found: false }|{
 *   found: true, cx: number, cz: number, x0: number, z0: number, x1: number, z1: number,
 *   center: Point, nearest: Point, distance: number, inside: boolean,
 *   direction: import('../../../core/tools/coords.mjs').Direction|null }} SlimeResult
 *   x0..x1 y z0..z1: bloques del chunk (con los bordes). nearest: su bloque más cercano al
 *   punto, hasta donde se mide `distance` (redondeada). direction: hacia dónde caminar
 *   (null si ya estás adentro).
 */

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/**
 * El chunk de slimes más cercano a un punto de la superficie (busca a 32 chunks a la redonda).
 * @param {Point|null} origin
 * @returns {SlimeResult|null}  null si todavía no hay punto
 */
export function slimeResult(origin) {
  if (!origin) return null;
  const chunk = nearestSlimeChunk(origin);
  if (!chunk) return { found: false };
  const x1 = chunk.x + CHUNK_SIZE - 1;
  const z1 = chunk.z + CHUNK_SIZE - 1;
  const nearest = { x: clamp(origin.x, chunk.x, x1), z: clamp(origin.z, chunk.z, z1) };
  const inside = chunk.distance === 0;
  return {
    found: true,
    cx: chunk.cx,
    cz: chunk.cz,
    x0: chunk.x,
    z0: chunk.z,
    x1,
    z1,
    center: { x: chunk.x + CHUNK_SIZE / 2, z: chunk.z + CHUNK_SIZE / 2 },
    nearest,
    distance: Math.round(chunk.distance),
    inside,
    direction: inside ? null : direction(origin, nearest),
  };
}

/** "X 112 a 127, Z -128 a -113". */
export function chunkRangeText(r) {
  return t('X {x0} a {x1}, Z {z0} a {z1}', { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
}

/** Cuánto caminar y hacia dónde: "A unos 23 bloques hacia el noreste". */
export function slimeDistanceText(r) {
  if (r.inside) return t('Estás dentro de este chunk.');
  return tn(r.distance, 'A {n} bloque {toward}, hasta su borde.', 'A unos {n} bloques {toward}, hasta su borde.', { toward: toward(r.direction) });
}

/** Texto para "Copiar coordenadas". */
export function slimeCopyText(r) {
  return t('Chunk de slimes: {range} (debajo de Y {y})', { range: chunkRangeText(r), y: SLIME_MAX_Y });
}

/**
 * Figuras para ToolLayer.jsx: el borde del chunk, el punto de partida y, si estás afuera,
 * una línea punteada hasta el bloque más cercano del chunk.
 * @param {{ origin: Point|null }|null} tool
 * @param {SlimeResult|null} r
 */
export function slimeShapes(tool, r) {
  if (!tool?.origin) return [];
  const shapes = [];
  if (r?.found) {
    shapes.push({ kind: 'area', id: 'chunk', x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, variant: 'slime', label: t('Chunk de slimes') });
    if (!r.inside) {
      shapes.push({ kind: 'line', id: 'walk', from: tool.origin, to: r.nearest, variant: 'guide', label: formatBlocks(r.distance) });
    }
  }
  shapes.push({ kind: 'point', id: 'origin', x: tool.origin.x, z: tool.origin.z, variant: 'origin', label: t('Desde') });
  return shapes;
}

/** Resumen corto para el panel de abajo del teléfono. */
export function slimeSummary(tool, r) {
  if (!tool?.origin || tool.waiting) return t('Chunk de slimes: toca o escribe un punto');
  if (!r?.found) return t('Chunk de slimes: no hay uno cerca');
  if (r.inside) return t('Chunk de slimes: estás dentro de uno');
  return tn(r.distance, 'Chunk de slimes: a {n} bloque {toward}', 'Chunk de slimes: a unos {n} bloques {toward}', { toward: toward(r.direction) });
}
