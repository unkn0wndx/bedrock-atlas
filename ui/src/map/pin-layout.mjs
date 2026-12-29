// Dónde se dibuja cada ícono del mapa, cuáles se juntan en un grupo y qué hay bajo el
// cursor. Funciones puras, sin DOM ni React (pin-layout.test.mjs).
//
// De cerca (GROUP_MIN_BPP o menos) cada estructura es un pin y las que caen en el mismo lugar
// se acomodan en fila (spreadOverlaps). De lejos esa fila mediría miles de bloques, así que cada
// una se queda en su lugar aunque se encime con otra, y solo las que caen casi en el mismo punto
// se juntan: un ícono con cuántas son. Todavía más lejos (isFar) los íconos miden la mitad.
//
// Las posiciones van en "pixeles del mundo": (bloque + 0.5) / bpp. No dependen de dónde está la
// vista, así que mover el mapa no cambia los grupos ni obliga a recalcularlos.

import { PIN_BOX, pinCenter } from './marker-style.mjs';
import { PointGrid } from './point-grid.mjs';
import { statusLabel, typeInfo } from './structure-types.mjs';
import { spreadOverlaps } from './view.mjs';
import { compareText, t, tn } from '../../../core/i18n/index.mjs';

/** Más alejado que esto (bloques por pixel), los íconos que caen en el mismo punto se juntan. */
export const GROUP_MIN_BPP = 2;
/** Dos íconos más cerca que esto casi se taparían por completo: se ven como uno, con su número. */
export const GROUP_RADIUS_PX = 10;
/** Más alejado que esto, los íconos son chicos: caben muchos más sin taparse. */
export const FAR_BPP = 4;
export const isFar = (bpp) => bpp > FAR_BPP;
/** Mitad del cuadro que se toca alrededor de un pin (map.css, .map-pin: 44×44). */
export const HIT_HALF_PX = 22;
/** Lo mismo con los íconos chicos: más grande taparía el mapa vacío de alrededor. */
export const HIT_HALF_FAR_PX = 16;
/** Con más íconos que esto alrededor de la vista se dibujan en un lienzo; con menos, son botones. */
export const CANVAS_FROM = 60;
/** Para volver a botones tienen que quedar menos que esto (así no cambia a cada rato al mover). */
export const CANVAS_UNTIL = 45;

/**
 * @typedef {import('./marks.mjs').StructureItem} StructureItem
 *
 * @typedef {object} MapObject  Un punto dibujado: una estructura o un grupo.
 * @property {string} id        Llave de la estructura; en un grupo, la de la que da el lugar.
 * @property {'pin'|'group'} kind  group: varias en el mismo punto.
 * @property {number} x         Centro del dibujo, en pixeles del mundo.
 * @property {number} y
 * @property {StructureItem} item       La estructura; en un grupo, la que da el lugar.
 * @property {StructureItem[]} members  Todas las que representa (una si es un pin).
 */

/** Centro de un bloque en pixeles del mundo. */
export const worldPx = (block, bpp) => (block + 0.5) / bpp;

/** Número fijo de cada estructura: decide el orden al agrupar sin depender de qué más se ve. */
function rankOf(item) {
  let h = Math.imul(item.predX, 0x9e3779b1) ^ Math.imul(item.predZ, 0x85ebca6b);
  for (let i = 0; i < item.type.length; i++) h = Math.imul(h ^ item.type.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * Las estructuras en el orden en que se agrupan. El orden sale de cada una (no de la lista), así
 * que al mover el mapa y cargar más, los grupos que ya se veían no cambian.
 * @param {StructureItem[]} items
 * @returns {StructureItem[]}
 */
export function groupingOrder(items) {
  return items
    .map((item) => ({ item, rank: rankOf(item) }))
    .sort((a, b) => a.rank - b.rank || (a.item.key < b.item.key ? -1 : 1))
    .map((e) => e.item);
}

/**
 * Junta las estructuras que caen en el mismo punto. Primero elige las que dan el lugar (ninguna a menos
 * de `radius` de otra) y luego cada una de las demás va con la más cercana de esas. El punto
 * dibujado siempre es el lugar real de una estructura, no un promedio donde no hay nada.
 * @param {StructureItem[]} ordered  de groupingOrder
 * @param {number} bpp
 * @returns {MapObject[]}
 */
export function groupItems(ordered, bpp, radius = GROUP_RADIUS_PX) {
  const r2 = radius * radius;
  const grid = new PointGrid(radius);
  const groups = [];
  const rest = [];
  const nearest = (x, y) => {
    let best = null;
    let bestD = r2;
    grid.near(x, y, (g) => {
      const d = (g.x - x) ** 2 + (g.y - y) ** 2;
      if (d < bestD) {
        best = g;
        bestD = d;
      }
    });
    return best;
  };
  for (const item of ordered) {
    const x = worldPx(item.x, bpp);
    const y = worldPx(item.z, bpp);
    if (nearest(x, y)) {
      rest.push(item);
      continue;
    }
    const g = { id: item.key, kind: 'pin', x, y, item, members: [item] };
    groups.push(g);
    grid.add(x, y, g);
  }
  for (const item of rest) {
    const g = nearest(worldPx(item.x, bpp), worldPx(item.z, bpp));
    g.members.push(item);
    g.kind = 'group';
  }
  return groups;
}

/**
 * Lo que se dibuja a este acercamiento.
 * @param {StructureItem[]} items
 * @param {{ bpp: number, selectedKey?: string|null, ordered?: StructureItem[],
 *   markers?: {x: number, z: number}[] }} opts
 *   ordered: groupingOrder(items), para no ordenar otra vez en cada paso de la rueda.
 *   markers: los marcadores del usuario; de lejos, lo que quedaría detrás de uno se corre abajo.
 * @returns {MapObject[]}  en el orden en que se dibujan: las de más abajo, encima
 */
export function layoutPins(items, { bpp, selectedKey = null, ordered, markers = [] }) {
  if (bpp <= GROUP_MIN_BPP) {
    const pts = items.map((it) => ({ x: worldPx(it.x, bpp), y: worldPx(it.z, bpp) }));
    const shift = spreadOverlaps(pts);
    return items.map((item, i) => ({ id: item.key, kind: 'pin', x: pts[i].x + shift[i], y: pts[i].y, item, members: [item] }));
  }
  const order = ordered ?? groupingOrder(items);
  // La elegida siempre se ve sola y en su lugar: su detalle está abierto.
  const selected = selectedKey ? items.find((it) => it.key === selectedKey) : null;
  const objects = groupItems(selected ? order.filter((it) => it !== selected) : order, bpp);
  makeRoom(objects, markers, bpp, selected);
  objects.sort((a, b) => a.y - b.y || a.x - b.x);
  if (selected) {
    objects.push({ id: selected.key, kind: 'pin', x: worldPx(selected.x, bpp), y: worldPx(selected.z, bpp), item: selected, members: [selected] });
  }
  return objects;
}

/** Lo que mide un ícono, que es lo que se separa de la elegida o de otro al correrlo. */
const PIN_FACE_PX = 32;
const PIN_FACE_FAR_PX = 20;
/** Para no quedar detrás del pin de un marcador (PIN_BOX: 40×48 con la punta en su bloque): */
const MARKER_BELOW_PX = 15; // hacia abajo, el marcador queda parado encima
const MARKER_ASIDE_PX = 28; // a un lado
const MARKER_TOP_PX = PIN_BOX.height + 2;
/** Alrededor de un marcador inclinado (de su punta al centro de su marco). */
const MARKER_TILTED_PX = 22;

/** Ocho puntos alrededor de otro. */
function around(p, radius) {
  return Array.from({ length: 8 }, (_, i) => ({ x: p.x + Math.cos((i * Math.PI) / 4) * radius, y: p.y + Math.sin((i * Math.PI) / 4) * radius }));
}

/**
 * Corre unos pixeles lo que quedaría tapado por la elegida o por un marcador del usuario, al
 * lugar libre más cercano. Así el número siempre se lee y todo se puede tocar.
 */
function makeRoom(objects, markers, bpp, selected) {
  if (!objects.length || (!markers.length && !selected)) return;
  const face = isFar(bpp) ? PIN_FACE_FAR_PX : PIN_FACE_PX;
  const near = new PointGrid(MARKER_TOP_PX + PIN_FACE_PX);
  for (const o of objects) near.add(o.x, o.y, o);
  const tilts = markerTilts(markers, bpp);
  const markerSpots = markers.map((m) => ({ x: worldPx(m.x, bpp), y: worldPx(m.z, bpp), tilt: tilts.get(m) }));
  const nearMarkers = new PointGrid(MARKER_TOP_PX);
  for (const m of markerSpots) nearMarkers.add(m.x, m.y, m);
  const hidden = (p) => {
    let found = null;
    nearMarkers.near(p.x, p.y, (m) => {
      if (found) return;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      if (m.tilt === undefined) {
        if (Math.abs(dx) < MARKER_ASIDE_PX && dy > -MARKER_TOP_PX && dy < MARKER_BELOW_PX) found = m;
        return;
      }
      const c = pinCenter(m.tilt);
      const along = Math.max(0, Math.min(1, (dx * c.x + dy * c.y) / PIN_BOX.fanReach ** 2));
      if (Math.hypot(dx - along * c.x, dy - along * c.y) < MARKER_TILTED_PX) found = m;
    });
    return found;
  };
  const crowded = (p, o) => {
    let found = false;
    near.near(p.x, p.y, (other) => {
      if (other !== o && Math.hypot(other.x - p.x, other.y - p.y) < face) found = true;
    });
    return found;
  };
  const moveTo = (o, spots) => {
    const cost = (p) => Math.hypot(p.x - o.x, p.y - o.y);
    spots.sort((a, b) => cost(a) - cost(b));
    const spot = spots.find((p) => !hidden(p) && !crowded(p, o)) ?? spots.find((p) => !hidden(p)) ?? spots[0];
    o.x = spot.x;
    o.y = spot.y;
  };
  if (markers.length) {
    for (const o of objects) {
      const m = hidden(o);
      if (!m) continue;
      if (m.tilt !== undefined) {
        moveTo(o, [14, 24, 34, 46].flatMap((r) => around(o, r)));
        continue;
      }
      moveTo(o, [
        { x: o.x, y: m.y + MARKER_BELOW_PX },
        { x: m.x + MARKER_ASIDE_PX, y: o.y },
        { x: m.x - MARKER_ASIDE_PX, y: o.y },
      ]);
    }
  }
  if (!selected) return;
  const x = worldPx(selected.x, bpp);
  const y = worldPx(selected.z, bpp);
  near.near(x, y, (o) => {
    if (Math.hypot(o.x - x, o.y - y) >= face) return;
    moveTo(o, around({ x, y }, face));
  });
}

// --- Marcadores del usuario -------------------------------------------------------------

/** Dos marcadores con las puntas más cerca que esto se taparían el ícono. */
const FAN_RADIUS_PX = 28;
/** Con esta inclinación los marcos de dos marcadores en el mismo bloque no se tocan. */
const FAN_STEP_DEG = 50;

/**
 * Marcadores que se taparían entre sí: se abren como abanico, cada uno con la punta en su
 * bloque. Acomodarlos en fila los pondría donde no están. El de más a la izquierda se inclina
 * a la izquierda y el de más a la derecha, a la derecha.
 * @template {{x: number, z: number}} M
 * @param {M[]} markers
 * @param {number} bpp
 * @returns {Map<M, number>}  grados de cada uno; los que no chocan no están
 */
export function markerTilts(markers, bpp) {
  const grid = new PointGrid(FAN_RADIUS_PX);
  const fans = [];
  for (const m of markers) {
    const x = worldPx(m.x, bpp);
    const y = worldPx(m.z, bpp);
    let fan = null;
    grid.near(x, y, (f) => {
      if (!fan && Math.hypot(f.x - x, f.y - y) < FAN_RADIUS_PX) fan = f;
    });
    if (fan) {
      fan.members.push(m);
      continue;
    }
    fan = { x, y, members: [m] };
    fans.push(fan);
    grid.add(x, y, fan);
  }
  const out = new Map();
  for (const { members } of fans) {
    const n = members.length;
    if (n < 2) continue;
    const step = Math.min(FAN_STEP_DEG, 180 / (n - 1));
    [...members].sort((a, b) => a.x - b.x || a.z - b.z).forEach((m, i) => out.set(m, (i - (n - 1) / 2) * step));
  }
  return out;
}

/**
 * ¿Botones o lienzo? Depende de cuántos íconos hay a la vista, con margen para no cambiar a cada
 * rato cuando el número anda por el límite.
 * @param {number} count
 * @param {boolean} wasCanvas
 */
export function canvasMode(count, wasCanvas) {
  return count > (wasCanvas ? CANVAS_UNTIL : CANVAS_FROM);
}

/**
 * El punto dibujado que está bajo el cursor (en pixeles del mundo): el de centro más cercano
 * entre los que tienen el cursor dentro de su cuadro.
 * @template {{x: number, y: number}} T
 * @param {T[]} objects
 * @returns {T|null}
 */
export function objectAt(objects, x, y, half = HIT_HALF_PX) {
  let best = null;
  let bestD = Infinity;
  for (const o of objects) {
    const dx = Math.abs(o.x - x);
    const dy = Math.abs(o.y - y);
    if (dx > half || dy > half) continue;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/**
 * Hasta dónde acercar para que las estructuras de un grupo ya no estén en ninguno. Va por pasos
 * de 2, como los botones de más y menos; si están en el mismo lugar, llega hasta donde se
 * acomodan en fila.
 * @param {StructureItem[]} ordered  todas las del mapa (groupingOrder): cerca puede haber otras
 * @param {StructureItem[]} members
 * @param {number} bpp  el acercamiento de ahora
 */
export function bppToSplit(ordered, members, bpp) {
  const keys = new Set(members.map((m) => m.key));
  for (let next = bpp / 2; next > GROUP_MIN_BPP; next /= 2) {
    const joined = groupItems(ordered, next).some((g) => g.kind === 'group' && g.members.some((m) => keys.has(m.key)));
    if (!joined) return next;
  }
  return Math.min(GROUP_MIN_BPP, bpp / 2);
}

/** Centro (en bloques) del área que ocupan unas estructuras. */
export function centerOfItems(items) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const it of items) {
    x0 = Math.min(x0, it.x);
    x1 = Math.max(x1, it.x);
    z0 = Math.min(z0, it.z);
    z1 = Math.max(z1, it.z);
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}

// --- Teclado ---------------------------------------------------------------------------

const DIRECTIONS = {
  ArrowRight: { dx: 1, dy: 0 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowUp: { dx: 0, dy: -1 },
};

/**
 * El siguiente punto con una flecha: el más cercano entre los que están más hacia ese lado que
 * hacia los otros. Así no queda ninguno al que no se pueda llegar (contar doble lo que se
 * desvía sí dejaba algunos fuera). Si no hay, el que menos se desvía de los demás de ese lado.
 * Los que están en el mismo lugar se recorren en su orden.
 * @template {{id: string, x: number, y: number}} T
 * @param {T[]} list
 * @param {string} fromId
 * @param {string} key  ArrowLeft, ArrowRight, ArrowUp o ArrowDown
 * @returns {T|null}
 */
export function nextInDirection(list, fromId, key) {
  const dir = DIRECTIONS[key];
  const at = list.findIndex((o) => o.id === fromId);
  if (!dir || at < 0) return null;
  const from = list[at];
  const forward = dir.dx + dir.dy > 0;
  let best = null;
  let bestCost = Infinity;
  let other = null;
  let otherCost = Infinity;
  list.forEach((o, i) => {
    if (i === at) return;
    const ahead = (o.x - from.x) * dir.dx + (o.y - from.y) * dir.dy;
    const aside = Math.abs((o.x - from.x) * dir.dy) + Math.abs((o.y - from.y) * dir.dx);
    const same = ahead === 0 && aside === 0;
    if (same ? i > at !== forward : ahead <= 0) return;
    if (aside > ahead) {
      const cost = ahead + aside * 2;
      if (cost < otherCost) {
        other = o;
        otherCost = cost;
      }
      return;
    }
    const cost = same ? Math.abs(i - at) * 1e-6 : Math.hypot(ahead, aside);
    if (cost < bestCost) {
      best = o;
      bestCost = cost;
    }
  });
  return best ?? other;
}

/** El punto más cercano a (x, y): por donde entra el teclado. */
export function nearestTo(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    const d = (o.x - x) ** 2 + (o.y - y) ** 2;
    if (d < bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

// --- Textos ------------------------------------------------------------------------------

const TYPES_IN_LABEL = 3;

/** Cuántas hay de cada tipo, de la que más a la que menos. */
export function typeCounts(members) {
  const counts = new Map();
  for (const m of members) {
    const { label } = typeInfo(m.type);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || compareText(a.label, b.label));
}

/** Resumen corto de un grupo: "Aldea (2), Naufragio y 3 más". */
export function groupSummary(members) {
  const counts = typeCounts(members);
  const shown = counts.slice(0, counts.length === TYPES_IN_LABEL + 1 ? TYPES_IN_LABEL + 1 : TYPES_IN_LABEL);
  const left = members.length - shown.reduce((n, c) => n + c.count, 0);
  const names = shown.map((c) => (c.count > 1 ? `${c.label} (${c.count})` : c.label));
  return left > 0 ? t('{names} y {left} más', { names: names.join(', '), left }) : names.join(', ');
}

/** Nombre completo de un pin: qué es, dónde está y su estado. */
export function pinName(item) {
  const parts = [typeInfo(item.type).label, `X ${item.x}`, `Z ${item.z}`, statusLabel(item.status)];
  if (item.ship && item.status !== 'missing') parts.push(t('con barco'));
  if (item.added) parts.push(t('agregada por ti'));
  if (item.moved) parts.push(t('movida'));
  if (item.hasPhotos) parts.push(t('con fotos'));
  if (item.orphan) parts.push(t('marca huérfana'));
  return parts.join(', ');
}

export function groupName(group) {
  const orphans = group.members.filter((m) => m.orphan).length;
  const values = { count: group.members.length, x: group.item.x, z: group.item.z, members: groupSummary(group.members) };
  if (!orphans) return t('Grupo de {count} estructuras cerca de X {x}, Z {z}: {members}. Acercar para verlas', values);
  return tn(
    orphans,
    'Grupo de {count} estructuras cerca de X {x}, Z {z}: {members}, {n} marca huérfana. Acercar para verlas',
    'Grupo de {count} estructuras cerca de X {x}, Z {z}: {members}, {n} marcas huérfanas. Acercar para verlas',
    values,
  );
}
