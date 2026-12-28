// Las zonas: un marcador con área (ADR 0038). Aquí se revisa el área, se arma con puntos del mapa, se le
// mueven las esquinas y se calcula qué abarca. Sin dependencias de plataforma.
//
// El punto (x, z) es la esquina noroeste de ese bloque: las esquinas van sobre las líneas entre bloques, y un
// rectángulo de 0 a 16 mide 16 bloques y es un chunk justo. (Un marcador se dibuja a la mitad de su bloque.)
//
// Guardar y mandar un área distingue tres cosas: la que tiene, `null` (no tiene) y no saberlo (`undefined`),
// que es lo que deja una versión de la app que no la conoce, o una forma que esta no entiende.

import { AREA_OFFSET_MAX, AREA_POINTS_MAX, AREA_RADIUS_MAX } from '../api/contract.mjs';
import { formatNumber, t } from '../i18n/index.mjs';

/**
 * @typedef {import('../api/contract.mjs').MarkerArea} MarkerArea
 * @typedef {[number, number]} Point   x y z, en bloques.
 * @typedef {{ x: number, z: number, area: MarkerArea|null }} Zone   Un marcador, o solo lo que aquí se usa de él.
 */

const CHUNK = 16;

// ---------------------------------------------------------------- revisar, guardar y mandar

const isBlock = (n, max) => Number.isInteger(n) && Math.abs(n) <= max;

/**
 * El área de un marcador, revisada y copiada. Falla si algo no se entiende.
 * @param {unknown} value
 * @returns {MarkerArea|null}  null: el marcador no tiene
 */
export function parseArea(value) {
  if (value == null) return null;
  const { shape, r, points } = /** @type {any} */ (value);
  if (shape === 'circle') {
    if (!isBlock(r, AREA_RADIUS_MAX) || r < 1) throw new Error(t('El radio de una zona va de 1 a {max} bloques', { max: formatNumber(AREA_RADIUS_MAX) }));
    return { shape, r };
  }
  if (shape !== 'polygon' || !Array.isArray(points) || !points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger))) {
    throw new Error(t('Zona: los datos no son válidos'));
  }
  if (points.length > AREA_POINTS_MAX) throw new Error(t('Una zona puede tener hasta {max} esquinas', { max: AREA_POINTS_MAX }));
  if (!points.every((p) => p.every((n) => isBlock(n, AREA_OFFSET_MAX)))) {
    throw new Error(t('La zona es demasiado grande: cada esquina puede estar hasta a {max} bloques de su marcador', { max: formatNumber(AREA_OFFSET_MAX) }));
  }
  if (new Set(points.map(String)).size < 3) throw new Error(t('Una zona necesita al menos 3 esquinas distintas'));
  if (doubleArea(points) === 0) throw new Error(t('La zona no encierra nada: mueve una de sus esquinas'));
  return { shape, points: copyPoints(points) };
}

/** Copia los puntos sin el cero negativo, que no se guarda igual en todas partes. @returns {Point[]} */
const copyPoints = (points) => points.map(([x, z]) => [x + 0, z + 0]);

/** Lo mismo, pero null en lugar de fallar. */
function tryArea(value) {
  try {
    return parseArea(value);
  } catch {
    return null;
  }
}

/** El área con sus campos siempre en el mismo orden. @returns {MarkerArea|null} */
export function cleanArea(area) {
  if (area == null) return null;
  return area.shape === 'circle' ? { shape: 'circle', r: area.r } : { shape: 'polygon', points: copyPoints(area.points) };
}

/** Un texto igual para dos áreas iguales; null si no hay. */
export function areaText(area) {
  return area == null ? null : JSON.stringify(cleanArea(area));
}

export const sameArea = (a, b) => areaText(a) === areaText(b);

/**
 * El área que trae un marcador de un archivo, para ponerla con `...`: vacío si no se sabe, porque no viene o
 * porque no se entiende. Una zona rara no debe tirar el archivo entero.
 * @returns {{ area?: MarkerArea|null }}
 */
export function fileArea(value) {
  if (value === undefined) return {};
  try {
    return { area: parseArea(value) };
  } catch {
    return {};
  }
}

/** Lo que va en la columna `area`: JSON (`null` si se sabe que no tiene), o NULL si no se sabe. */
export const areaColumn = (area) => (area === undefined ? null : JSON.stringify(cleanArea(area)));

/** Lo que dice la columna `area`, como `fileArea`. */
export function rowArea(text) {
  if (typeof text !== 'string') return {};
  try {
    return fileArea(JSON.parse(text));
  } catch {
    return {};
  }
}

/** El área guardada en la base, para mostrarla. Lo que no se sabe o no se entiende es null. @returns {MarkerArea|null} */
export const storedArea = (text) => rowArea(text).area ?? null;

// ---------------------------------------------------------------- armar

/** Un punto del mapa, en bloques enteros. @returns {Point} */
const toPoint = ([x, z]) => [Math.round(x) + 0, Math.round(z) + 0];
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Sin puntos repetidos seguidos (el primero también va después del último). */
function withoutRepeats(points) {
  const out = points.filter((p, i) => i === 0 || !samePoint(p, points[i - 1]));
  while (out.length > 1 && samePoint(out[0], out[out.length - 1])) out.pop();
  return out;
}

/**
 * Un círculo por su centro y un punto de la orilla. Más grande que el máximo se queda en el máximo.
 * @returns {{ x: number, z: number, area: MarkerArea }|null}  null si todavía no mide nada
 */
export function zoneFromCircle(cx, cz, edgeX, edgeZ) {
  const [x, z] = toPoint([cx, cz]);
  const area = tryArea({ shape: 'circle', r: Math.min(AREA_RADIUS_MAX, Math.round(Math.hypot(edgeX - x, edgeZ - z))) });
  return area && { x, z, area };
}

/** Un rectángulo por dos esquinas opuestas, en cualquier orden. Null si no mide nada o es demasiado grande. */
export function zoneFromRect(ax, az, bx, bz) {
  const [x0, x1] = ax < bx ? [ax, bx] : [bx, ax];
  const [z0, z1] = az < bz ? [az, bz] : [bz, az];
  return zoneFromPoints([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
}

/**
 * Una zona con esas esquinas. Quita las repetidas seguidas y pone el marcador adentro.
 * @param {Array<[number, number]>} points
 * @returns {{ x: number, z: number, area: MarkerArea }|null}  null si no llega a 3 esquinas, no encierra nada o se pasa del máximo
 */
export function zoneFromPoints(points) {
  return polygonZone(withoutRepeats(points.map(toPoint)));
}

/** @param {Point[]} points  @param {Zone|null} [keep]  el marcador que ya tenía: se queda donde está si sigue adentro */
function polygonZone(points, keep = null) {
  if (points.length < 3 || points.length > AREA_POINTS_MAX || doubleArea(points) === 0) return null;
  const at = (x, z) => {
    const area = tryArea({ shape: 'polygon', points: points.map(([px, pz]) => [px - x, pz - z]) });
    return area && { x, z, area };
  };
  return (keep && inside(points, keep.x, keep.z) && at(keep.x, keep.z)) || at(...anchorOf(points));
}

/** Dónde va el marcador: en el centro o, si ahí queda afuera (una «U»), en un lugar amplio de adentro. @returns {Point} */
function anchorOf(points) {
  const [ox, oz] = points[0]; // lejos del origen, los productos de abajo pierden precisión
  let cx = 0;
  let cz = 0;
  eachEdge(points, (ax, az, bx, bz) => {
    const cross = (ax - ox) * (bz - oz) - (bx - ox) * (az - oz);
    cx += (ax + bx - 2 * ox) * cross;
    cz += (az + bz - 2 * oz) * cross;
  });
  const size = 3 * doubleArea(points);
  for (const round of [Math.floor, Math.ceil]) {
    const [x, z] = [ox + round(cx / size), oz + round(cz / size)];
    if (inside(points, x, z)) return [x, z];
  }
  return innerPoint(points);
}

/** Un punto de adentro lejos de la orilla: se prueba a media altura entre esquina y esquina. @returns {Point} */
function innerPoint(points) {
  let best = null;
  let bestGap = -1;
  const tryRow = (z) => {
    const xs = crossings(points, z);
    for (let i = 1; i < xs.length; i += 2) {
      const x = Math.max(Math.ceil(xs[i - 1]), Math.floor((xs[i - 1] + xs[i]) / 2));
      if (!inside(points, x, z)) continue; // entre los dos lados no cabe ningún punto
      const gap = edgeDistance(points, x, z);
      if (gap > bestGap) [best, bestGap] = [[x, z], gap];
    }
  };
  const rows = rowsOf(points);
  for (let i = 1; i < rows.length; i++) {
    for (const part of [0.25, 0.5, 0.75]) tryRow(Math.floor(rows[i - 1] + (rows[i] - rows[i - 1]) * part));
  }
  for (let z = rows[0]; !best && z < rows[rows.length - 1]; z++) tryRow(z); // una muy delgada: en cualquier renglón
  return best ?? points[0]; // tan delgada que no tiene ningún punto entero adentro
}

// ---------------------------------------------------------------- mover las esquinas

/**
 * Cambia una esquina de lugar. El marcador no se mueve mientras siga adentro.
 * Para mover la zona entera basta con mover su marcador.
 * @param {Zone} marker
 * @returns {{ x: number, z: number, area: MarkerArea }|null}  null si no se puede
 */
export function movePoint(marker, i, x, z) {
  const points = zoneOutline(marker);
  if (!points?.[i]) return null;
  points[i] = toPoint([x, z]);
  return withPoints(marker, points);
}

/** Agrega una esquina, que queda en el lugar `i`: entre la 0 y la 1 es `i = 1`. */
export function insertPoint(marker, i, x, z) {
  const points = zoneOutline(marker);
  if (!points || !Number.isInteger(i) || i < 0 || i > points.length) return null;
  points.splice(i, 0, toPoint([x, z]));
  return withPoints(marker, points);
}

/** Quita una esquina. Con tres no se puede: dejaría de ser una zona. */
export function removePoint(marker, i) {
  const points = zoneOutline(marker);
  if (!points?.[i]) return null;
  points.splice(i, 1);
  return polygonZone(withoutRepeats(points), marker);
}

/** Una esquina encima de su vecina no se acepta: al quitarla cambiaría el número de las demás a medio arrastre. */
const withPoints = (marker, points) => (withoutRepeats(points).length < points.length ? null : polygonZone(points, marker));

// ---------------------------------------------------------------- qué abarca

/** Las esquinas en su lugar del mundo; null si es un círculo o no tiene área. @returns {Point[]|null} */
export function zoneOutline({ x, z, area }) {
  return area?.shape === 'polygon' ? area.points.map(([dx, dz]) => [x + dx, z + dz]) : null;
}

/** El rectángulo que la encierra; x1 y z1 ya no son parte. Null si no tiene área. */
export function zoneBounds({ x, z, area }) {
  if (!area) return null;
  if (area.shape === 'circle') return { x0: x - area.r, z0: z - area.r, x1: x + area.r, z1: z + area.r };
  const xs = area.points.map((p) => p[0]);
  const zs = area.points.map((p) => p[1]);
  return { x0: x + Math.min(...xs), z0: z + Math.min(...zs), x1: x + Math.max(...xs), z1: z + Math.max(...zs) };
}

/** ¿Está ese punto adentro? */
export function zoneContains({ x: cx, z: cz, area }, x, z) {
  if (!area) return false;
  if (area.shape === 'circle') return (x - cx) ** 2 + (z - cz) ** 2 <= area.r ** 2;
  return inside(area.points, x - cx, z - cz);
}

/**
 * Cuánto mide, en bloques, y cuántos chunks toca. Null si no tiene área. En una que se cruza a sí misma, la
 * superficie es aproximada. Cuenta por renglones de chunks: la más grande toma unos milisegundos.
 * @returns {{ width: number, depth: number, blocks: number, chunks: number }|null}
 */
export function zoneSize(marker) {
  const { x, z, area } = marker;
  const bounds = zoneBounds(marker);
  if (!area || !bounds) return null;
  const circle = area.shape === 'circle';
  return {
    width: bounds.x1 - bounds.x0,
    depth: bounds.z1 - bounds.z0,
    blocks: Math.max(1, Math.round(circle ? Math.PI * area.r ** 2 : Math.abs(doubleArea(area.points)) / 2)),
    chunks: countChunks(bounds, circle ? circleSpans(x, z, area.r) : polygonSpans(zoneOutline(marker))),
  };
}

/**
 * Los chunks que se tocan, renglón por renglón.
 * @param {{ z0: number, z1: number }} bounds
 * @param {(top: number, bottom: number) => Point[]} spansOf  de qué x a qué x se ocupa entre dos z
 */
function countChunks({ z0, z1 }, spansOf) {
  const tiny = 1e-9; // tocar apenas la línea de un chunk no es ocuparlo
  let count = 0;
  for (let top = Math.floor(z0 / CHUNK) * CHUNK; top < z1; top += CHUNK) {
    const columns = spansOf(Math.max(top, z0), Math.min(top + CHUNK, z1))
      .map(([a, b]) => [Math.floor(a / CHUNK + tiny), Math.ceil(b / CHUNK - tiny)])
      .sort((a, b) => a[0] - b[0]);
    let next = -Infinity;
    for (const [from, to] of columns) {
      count += Math.max(0, to - Math.max(from, next));
      next = Math.max(next, to);
    }
  }
  return count;
}

const circleSpans = (x, z, r) => (top, bottom) => {
  const half = Math.sqrt(Math.max(0, r ** 2 - Math.max(top - z, z - bottom, 0) ** 2));
  return half > 0 ? [[x - half, x + half]] : [];
};

function polygonSpans(points) {
  const rows = rowsOf(points);
  const edges = [];
  eachEdge(points, (ax, az, bx, bz) => az !== bz && edges.push({ low: Math.min(az, bz), high: Math.max(az, bz), xAt: (z) => ax + ((z - az) / (bz - az)) * (bx - ax) }));
  return (top, bottom) => {
    // Entre dos esquinas seguidas los lados son rectos: cada par encierra un trapecio.
    const cuts = [top, ...rows.filter((z) => z > top && z < bottom), bottom];
    const spans = [];
    for (let i = 1; i < cuts.length; i++) {
      const sides = edges
        .filter((e) => e.low <= cuts[i - 1] && e.high >= cuts[i])
        .map((e) => [e.xAt(cuts[i - 1]), e.xAt(cuts[i])])
        .sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      for (let k = 1; k < sides.length; k += 2) spans.push([Math.min(...sides[k - 1]), Math.max(...sides[k])]);
    }
    return spans;
  };
}

// ---------------------------------------------------------------- geometría

function eachEdge(points, fn) {
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) fn(points[j][0], points[j][1], points[i][0], points[i][1]);
}

/** El doble de la superficie, con signo según hacia dónde da la vuelta. */
function doubleArea(points) {
  const [ox, oz] = points[0];
  let sum = 0;
  eachEdge(points, (ax, az, bx, bz) => (sum += (ax - ox) * (bz - oz) - (bx - ox) * (az - oz)));
  return sum;
}

/** Las z donde hay una esquina, en orden. */
const rowsOf = (points) => [...new Set(points.map((p) => p[1]))].sort((a, b) => a - b);

/**
 * ¿Está adentro? Las orillas norte y oeste cuentan y las otras no, como los bloques de un rectángulo. Con
 * enteros es exacto: no divide.
 */
function inside(points, x, z) {
  let odd = false;
  eachEdge(points, (ax, az, bx, bz) => {
    if (az > z !== bz > z && ((z - az) * (bx - ax) - (x - ax) * (bz - az)) * Math.sign(bz - az) > 0) odd = !odd;
  });
  return odd;
}

/** Las x donde un renglón cruza los lados, en orden: de la primera a la segunda está adentro, y así. */
function crossings(points, z) {
  const xs = [];
  eachEdge(points, (ax, az, bx, bz) => {
    if (az > z !== bz > z) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
  });
  return xs.sort((a, b) => a - b);
}

/** Qué tan lejos está un punto del lado más cercano. */
function edgeDistance(points, x, z) {
  let best = Infinity;
  eachEdge(points, (ax, az, bx, bz) => {
    const [dx, dz] = [bx - ax, bz - az];
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + along * dx - x, az + along * dz - z));
  });
  return best;
}
