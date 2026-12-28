// La herramienta "Zonas": dibujar una zona en el mapa o cambiar la forma de una guardada. Aquí está cómo
// cambia con cada toque, arrastre, medida escrita o plantilla. Funciones puras (zone-tool.test.mjs). La dibuja
// ZoneLayer.jsx y su panel es ZoneToolPanel.jsx; lo que mide y abarca sale de core/zones/area.mjs.
//
// Mientras se dibuja hay `path` (las esquinas puestas, o el primer punto de un círculo o un rectángulo) y
// todavía no hay `zone`. Con la forma completa hay `zone` y `path` queda vacío.
//
// Hay dos caminos (`source`): dibujarla a mano o poner una medida del juego (`template`). Una medida solo se
// mueve de lugar: no tiene esquinas que arrastrar, y un toque en el mapa la lleva ahí. Para cambiarle la forma
// hay que pasarla a mano (toHand).
//
// - Los puntos llegan con decimales, tal como están en el mapa: una esquina va a la línea entre bloques más
//   cercana y el centro de un círculo, al bloque donde cae.
// - Un arrastre completo es un solo paso para deshacer: empieza con grab(), y termina con drop() o, si se
//   interrumpe (un segundo dedo, Esc), con letGo(), que lo deja como estaba.
// - Al cambiar una guardada, su marcador no se mueve mientras siga adentro (ADR 0038). En una nueva, queda
//   siempre en medio.

import { AREA_OFFSET_MAX, AREA_POINTS_MAX, AREA_RADIUS_MAX } from '../../../core/api/contract.mjs';
import { insertPoint, movePoint, parseArea, removePoint, sameArea, zoneBounds, zoneContains, zoneFromCircle, zoneFromPoints, zoneFromRect, zoneOutline, zoneSize } from '../../../core/zones/area.mjs';
import { formatNumber, t, tn } from '../../../core/i18n/index.mjs';
import { formatBlocks } from './measure.mjs';
import { typeInfo } from './structure-types.mjs';
import { savedSize, templateSize } from './zone-templates.mjs';

/**
 * @typedef {{ x: number, z: number }} Spot   un punto del mapa, en bloques y con decimales
 * @typedef {import('../../../core/zones/area.mjs').Point} Point
 * @typedef {import('./zone-templates.mjs').Zone} Zone
 * @typedef {'circle'|'rect'|'free'} ZoneMode
 * @typedef {'hand'|'game'} ZoneSource
 * @typedef {{ source: ZoneSource, mode: ZoneMode, zone: Zone|null, path: Point[], template: string|null, center: Spot|null }} ZoneStep
 * @typedef {ZoneStep & {
 *   id: 'zone', dim: string, chunks: boolean, corner: number|null, name: string|null, color: string|null, category: string,
 *   steps: ZoneStep[], typing: string|null, held: ZoneStep|null, editing: { id: string, name: string, zone: Zone, step: ZoneStep }|null, waiting: 'draw'|'place'|null, look: number,
 *   begun: boolean, away: Record<string, ZoneTool>,
 * }} ZoneTool
 *   source: a mano o una medida del juego. template: qué medida es; null si no es una. center: el bloque donde se
 *   puso la medida (la de chunks se acomoda al suyo). mode: con qué se dibuja a mano; una medida no lo cambia.
 *   chunks: las esquinas se pegan a las líneas de los chunks. corner: la esquina elegida, para quitarla.
 *   name: null mientras se use el sugerido. steps: lo de antes, para deshacer. typing: qué medida se está
 *   escribiendo (sus letras son un solo paso). held: cómo estaba al empezar el arrastre en curso.
 *   editing: la zona guardada que se está cambiando. waiting: 'draw' mientras falte algo por dibujar; 'place' con
 *   una medida, que se lleva a donde se toque. look: cambia cuando el mapa debe mostrarla completa: al terminar de
 *   dibujarla, con una medida o al escribir su tamaño. begun: ya se eligió con qué dibujar; en el teléfono el panel
 *   se quita para dejar ver el mapa. away: lo que quedó sin guardar en las otras dimensiones.
 */

export const ZONE_MODES = Object.freeze(/** @type {const} */ (['circle', 'rect', 'free']));
/** Pasos que se pueden deshacer. */
const MAX_STEPS = 60;
const CHUNK = 16;
/** Lados con que queda un círculo al pasarlo a "Libre". */
const ROUND_CORNERS = 16;

/**
 * La herramienta recién abierta, para una zona nueva.
 * @param {{ dim?: string, source?: ZoneSource, mode?: ZoneMode, color?: string|null, chunks?: boolean }} [saved]
 * @returns {ZoneTool}
 */
export function startZone({ dim = 'overworld', source = 'hand', mode = 'rect', color = null, chunks = false } = {}) {
  return {
    id: 'zone',
    dim,
    source,
    mode,
    zone: null,
    path: [],
    template: null,
    center: null,
    chunks,
    corner: null,
    name: null,
    color,
    category: 'other',
    steps: [],
    typing: null,
    held: null,
    editing: null,
    waiting: source === 'hand' ? 'draw' : null,
    look: 0,
    begun: false,
    away: {},
  };
}

/** Lados con los que puede empezar una zona puesta en un punto. */
const FIRST_SIDES = [8, 16, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192];

/**
 * "Dibujar una zona aquí": un cuadrado con ese punto en medio, listo para ajustarlo. Sirve también con la
 * herramienta abierta.
 * @param {ZoneTool} tool
 * @param {Spot} p
 * @param {number} seen  bloques que se ven en el lado más corto del mapa: el cuadrado mide cerca de la tercera parte
 */
export function startAt(tool, p, seen) {
  const side = FIRST_SIDES.findLast((n) => n <= seen * 0.35) ?? FIRST_SIDES[0];
  const at = tool.chunks ? { x: Math.round(p.x / CHUNK) * CHUNK, z: Math.round(p.z / CHUNK) * CHUNK } : p;
  return { ...setSize({ ...clearZone(tool), source: 'hand', waiting: 'draw' }, side, side, at), typing: null };
}

/** Abre una zona guardada para cambiarle la forma. Null si el marcador no tiene área. */
export function editZone(marker) {
  if (!marker?.area) return null;
  const zone = zoneOnly(marker);
  const mode = modeOf(marker.area);
  const template = savedSize(marker);
  const step = { source: /** @type {ZoneSource} */ (template ? 'game' : 'hand'), mode, zone, path: [], template, center: template && { x: zone.x, z: zone.z } };
  return {
    ...startZone({ dim: marker.dim, color: marker.color ?? null }),
    ...step,
    category: marker.category,
    editing: { id: marker.id, name: marker.name, zone, step },
    waiting: waitingOf(step),
    look: 1,
  };
}

const zoneOnly = ({ x, z, area }) => ({ x, z, area });
const isZone = (tool) => tool?.id === 'zone';

/** Con qué se dibuja un área: un polígono de cuatro lados derechos es un rectángulo. @returns {ZoneMode} */
export function modeOf(area) {
  if (area.shape === 'circle') return 'circle';
  return isRect(area.points) ? 'rect' : 'free';
}

function isRect(points) {
  if (points.length !== 4) return false;
  const straight = (a, b) => (a[0] === b[0]) !== (a[1] === b[1]);
  const turns = (i) => straight(points[i], points[(i + 1) % 4]) && (points[i][0] === points[(i + 1) % 4][0]) !== (points[(i + 1) % 4][0] === points[(i + 2) % 4][0]);
  return [0, 1, 2, 3].every(turns);
}

// ---------------------------------------------------------------- pasos

const stepOf = ({ source, mode, zone, path, template, center }) => ({ source, mode, zone, path, template, center });

/** Qué espera del mapa: dibujar, el lugar de una medida o nada. */
function waitingOf({ source, template, zone }) {
  if (source === 'game') return template ? 'place' : null;
  return zone ? null : 'draw';
}
export const sameZone = (a, b) => a === b || Boolean(a && b && a.x === b.x && a.z === b.z && sameArea(a.area, b.area));
const samePath = (a, b) => a === b || (a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]));
const sameStep = (a, b) => a.mode === b.mode && sameZone(a.zone, b.zone) && samePath(a.path, b.path);
const withStep = (steps, step) => [...steps, step].slice(-MAX_STEPS);
/** El mapa la debe mostrar completa. */
const shown = (tool) => ({ look: tool.look + 1 });

/**
 * Aplica un cambio y anota cómo estaba. Durante un arrastre no se anota: lo hace drop().
 * @param {ZoneTool} tool
 * @param {Partial<ZoneTool>} patch
 * @param {string|null} [typing]  lo que se escribe letra por letra: los cambios seguidos de lo mismo son un paso
 */
function change(tool, patch, typing = null) {
  const next = { ...tool, template: null, center: null, ...patch }; // al cambiarla ya no es la medida del juego
  if (sameStep(tool, next)) return next.corner === tool.corner && next.center === tool.center ? tool : { ...tool, corner: next.corner, center: next.center };
  next.waiting = waitingOf(next);
  if (tool.held) return next;
  return { ...next, typing, steps: typing && typing === tool.typing ? tool.steps : withStep(tool.steps, stepOf(tool)) };
}

/** Empieza un arrastre: todo lo que cambie hasta drop() es un solo paso. */
export const grab = (tool) => (!isZone(tool) || tool.held ? tool : { ...tool, held: stepOf(tool), typing: null });

/** Termina el arrastre. */
export function drop(tool) {
  if (!tool?.held) return tool;
  const { held } = tool;
  return { ...tool, held: null, steps: sameStep(held, tool) ? tool.steps : withStep(tool.steps, held) };
}

/** Suelta el arrastre sin guardarlo: queda como estaba al empezarlo. */
export function letGo(tool) {
  return tool?.held ? { ...tool, ...tool.held, held: null, waiting: waitingOf(tool.held) } : tool;
}

/** Un movimiento del arrastre en curso. Si ya se soltó (Esc o Deshacer a la mitad), lo que falta del gesto no cuenta. */
export const whileHeld = (tool, move) => (tool?.held ? move(tool) : tool);

export const canUndo = (tool) => isZone(tool) && (tool.steps.length > 0 || Boolean(tool.held));

/** Regresa al paso de antes: la última esquina, el último arrastre, la última medida. */
export function undoStep(tool) {
  if (!canUndo(tool)) return tool;
  if (tool.held) return letGo(tool);
  const step = tool.steps[tool.steps.length - 1];
  return { ...tool, ...step, steps: tool.steps.slice(0, -1), corner: null, typing: null, waiting: waitingOf(step) };
}

/** Quita lo dibujado. Se puede deshacer. */
export const clearZone = (tool) => (isZone(tool) ? { ...change(letGo(tool), { zone: null, path: [], corner: null }), begun: false } : tool);

/**
 * Esc: primero suelta el arrastre, después cancela el trazo (o regresa la guardada a como estaba) y, sin
 * nada que cancelar, cierra la herramienta (null).
 */
export function cancelZone(tool) {
  if (!isZone(tool)) return null;
  if (tool.held) return letGo(tool);
  if (tool.editing) return isChanged(tool) ? change(tool, { ...tool.editing.step, corner: null }) : null;
  return tool.zone || tool.path.length ? clearZone(tool) : null;
}

/** ¿Hay algo que guardar? */
export const isChanged = (tool) => Boolean(tool.zone) && !(tool.editing && sameZone(tool.zone, tool.editing.zone));

/** ¿Se perdería algo al cerrarla? */
export const isUnsaved = (tool) => isZone(tool) && (isChanged(tool) || tool.path.length > 0);

const hasUnsaved = (tool) => isUnsaved(tool) || (isZone(tool) && Object.keys(tool.away).length > 0);

/** Lo que se perdió sin guardar al pasar de una herramienta a otra, para poder regresarlo. Null si no se perdió nada. */
export function lostZone(before, now) {
  if (!hasUnsaved(before)) return null;
  // En otra dimensión sigue guardado (`away`); en la misma, solo si es la misma zona.
  const kept = isZone(now) && (now.dim !== before.dim || now.editing?.id === before.editing?.id);
  return kept ? null : letGo(before);
}

/** Con qué se queda el mapa después de guardar: con lo que falta en otra dimensión, o con nada (null). */
export function afterSave(tool) {
  const { dim, source, mode, chunks, away } = tool;
  return Object.keys(away).length ? { ...startZone({ dim, source, mode, chunks }), away } : null;
}

/** Lo que se dibujaba al salir del mapa, para seguir al volver. Una guardada que se cambiaba no se retoma. */
export const zoneDraft = (tool) => (hasUnsaved(tool) && !tool.editing ? letGo(tool) : null);

/**
 * Al pasar a otra dimensión, lo que no se ha guardado se queda en la suya y al volver sigue ahí. Null si no hay
 * nada que cuidar en una guardada que se abrió para cambiarla: se cierra.
 */
export function zoneInDim(tool, dim) {
  if (!isZone(tool) || tool.dim === dim) return tool;
  const { [dim]: here = null, ...others } = tool.away;
  const mine = { ...letGo(tool), away: {} };
  const away = isUnsaved(mine) ? { ...others, [tool.dim]: mine } : others;
  if (!here && tool.editing && !Object.keys(away).length) return null;
  const { source, mode, color, chunks } = tool;
  return { ...(here ?? startZone({ dim, source, mode, color, chunks })), away };
}

// ---------------------------------------------------------------- a mano o una medida del juego

/** Cambia de camino. Lo que ya se dibujó a mano se queda mientras se elige una medida; una medida no se queda. */
export function setSource(tool, source) {
  if (!isZone(tool) || tool.source === source) return tool;
  if (tool.template) return tool.editing ? toHand(tool) : { ...change(tool, { source, zone: null, path: [], corner: null }), begun: false };
  const next = { ...tool, source };
  return { ...next, waiting: waitingOf(next) };
}

/** Pasa una medida del juego a mano, para cambiarle la forma. Se puede deshacer. */
export function toHand(tool) {
  if (!isZone(tool) || !tool.template) return tool;
  const next = { ...tool, source: /** @type {ZoneSource} */ ('hand'), mode: modeOf(tool.zone.area), template: null, center: null, corner: null, typing: null };
  return { ...next, waiting: waitingOf(next), steps: withStep(tool.steps, stepOf(tool)) };
}

/** Ya se eligió con qué forma, y lo que sigue es dibujar en el mapa. */
export const beginDrawing = (tool) => (isZone(tool) && tool.waiting === 'draw' ? { ...tool, begun: true } : tool);

/** Si lo que sigue es en el mapa: en el teléfono el panel se quita. */
export const needsMap = (tool) => tool.waiting === 'draw' && (tool.begun || tool.path.length > 0);

// ---------------------------------------------------------------- dibujar

/** Una esquina: la línea entre bloques más cercana o, si se pide, la del chunk. @returns {Point} */
function cornerAt(p, chunks) {
  const step = chunks ? CHUNK : 1;
  return [Math.round(p.x / step) * step + 0, Math.round(p.z / step) * step + 0];
}
/** El centro de un círculo: el bloque donde cae. @returns {Point} */
const blockAt = (p) => [Math.floor(p.x) + 0, Math.floor(p.z) + 0];

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
/** El radio hasta un punto, desde la mitad del bloque del centro: así el círculo pasa por el puntero. */
const radiusTo = ([x, z], p) => Math.round(Math.hypot(p.x - x - 0.5, p.z - z - 0.5));

const circleZone = (x, z, r) => zoneFromCircle(x, z, x + clamp(r, 0, AREA_RADIUS_MAX), z);

/** Lo más que puede medir un lado: con el marcador en medio, sus dos orillas quedan dentro del tope. */
const MAX_SIDE = 2 * AREA_OFFSET_MAX;
/** Un punto que no se aleja demasiado de la esquina de enfrente: de lejos, un arrastre puede medir medio mundo. */
const within = ([x, z], p) => ({ x: clamp(p.x, x - MAX_SIDE, x + MAX_SIDE), z: clamp(p.z, z - MAX_SIDE, z + MAX_SIDE) });

/** La forma entre el primer punto y otro. Null si todavía no mide nada. */
function shapeTo(tool, first, p) {
  if (tool.mode === 'circle') return circleZone(first[0], first[1], radiusTo(first, p));
  return zoneFromRect(first[0], first[1], ...cornerAt(within(first, p), tool.chunks));
}

/** Si un arrastre sobre el mapa vacío dibuja en lugar de mover el mapa: en un círculo o un rectángulo sin terminar. */
export const drawsByDragging = (tool) => isZone(tool) && tool.waiting === 'draw' && tool.mode !== 'free';

/** Baja el puntero en el mapa para dibujar arrastrando. Si ya había un primer punto, sigue desde él. */
export function pressZone(tool, p) {
  if (!drawsByDragging(tool)) return tool;
  const held = grab(tool);
  if (held.path.length) return held;
  return { ...held, path: [tool.mode === 'circle' ? blockAt(p) : cornerAt(p, tool.chunks)] };
}

/** El puntero va por ahí. */
export function dragZone(tool, p) {
  if (!isZone(tool) || !tool.held || !tool.path.length) return tool;
  return { ...tool, zone: shapeTo(tool, tool.path[0], p) };
}

/**
 * Se soltó: si ya mide algo, la forma queda hecha. Si no (un toque sin arrastrar), queda el primer punto y se
 * espera el otro.
 */
export function releaseZone(tool, p) {
  if (!isZone(tool) || !tool.held) return tool;
  const zone = p ? shapeTo(tool, tool.path[0], p) : tool.zone;
  return drop({ ...tool, ...(zone && shown(tool)), zone, path: zone ? [] : tool.path, template: null, waiting: zone ? null : 'draw' });
}

/**
 * Un toque en el mapa mientras se dibuja: el centro y después la orilla, una esquina y después la opuesta o,
 * en "Libre", una esquina más. Una medida del juego se va a ese lugar.
 * @param {ZoneTool} tool
 * @param {Spot} p
 * @param {number} [near]  a cuántos bloques de la primera esquina cuenta como tocarla, y cierra la forma
 */
export function tapZone(tool, p, near = 0) {
  if (isZone(tool) && tool.waiting === 'place') return placeTemplate(tool, p);
  if (!isZone(tool) || tool.waiting !== 'draw') return tool;
  if (tool.mode === 'free') {
    const [first] = tool.path;
    if (tool.path.length >= 3 && Math.hypot(p.x - first[0], p.z - first[1]) <= near) return closeZone(tool);
    const corner = cornerAt(p, tool.chunks);
    if (tool.path.length >= AREA_POINTS_MAX || tool.path.some((q) => q[0] === corner[0] && q[1] === corner[1])) return tool;
    return change(tool, { path: [...tool.path, corner] });
  }
  if (!tool.path.length) return change(tool, { path: [tool.mode === 'circle' ? blockAt(p) : cornerAt(p, tool.chunks)] });
  const zone = shapeTo(tool, tool.path[0], p);
  return zone ? change(tool, { ...shown(tool), zone, path: [] }) : tool;
}

/** Cómo quedaría si se tocara ahí: la sigue el puntero mientras falta el segundo punto. */
export function previewZone(tool, p) {
  if (!isZone(tool) || tool.zone || !tool.path.length || !p) return null;
  return tool.mode === 'free' ? null : shapeTo(tool, tool.path[0], p);
}

/** ¿Ya se puede cerrar lo que va dibujado en "Libre"? */
export const canClose = (tool) => isZone(tool) && tool.mode === 'free' && !tool.zone && zoneFromPoints(tool.path) !== null;

/** Une la última esquina con la primera. */
export function closeZone(tool) {
  const zone = isZone(tool) && tool.mode === 'free' && !tool.zone ? zoneFromPoints(tool.path) : null;
  return zone ? change(tool, { ...shown(tool), zone, path: [] }) : tool;
}

// ---------------------------------------------------------------- cambiar lo dibujado

/** El marcador de una guardada se queda donde está mientras siga adentro. En una nueva se vuelve a centrar. */
function settle(tool, zone) {
  if (!zone || !tool.editing || zone.area.shape === 'circle') return zone;
  const { x, z } = tool.zone;
  if (!zoneContains(zone, x, z)) return zone;
  try {
    return { x, z, area: parseArea({ shape: 'polygon', points: zoneOutline(zone).map(([px, pz]) => [px - x, pz - z]) }) };
  } catch {
    return zone; // desde ahí alguna esquina queda demasiado lejos
  }
}

const centered = (tool, zone) => (zone && !tool.editing ? zoneFromPoints(zoneOutline(zone)) ?? zone : zone);

/** Las esquinas de una forma completa, en su lugar del mapa. Vacío en un círculo. @returns {Point[]} */
export const cornersOf = (zone) => (zone && zoneOutline(zone)) || [];

/**
 * Mueve una esquina. En un rectángulo, la de enfrente se queda en su lugar y sigue siendo un rectángulo.
 * Donde no se puede (encima de otra esquina, o si la zona se queda sin nada adentro) no cambia.
 */
export function moveCorner(tool, i, p) {
  const corners = isZone(tool) ? cornersOf(tool.zone) : [];
  if (!corners[i]) return tool;
  const [x, z] = cornerAt(tool.mode === 'rect' ? within(corners[(i + 2) % 4], p) : p, tool.chunks);
  if (tool.mode !== 'rect') {
    const zone = movePoint(tool.zone, i, x, z);
    return zone ? change(tool, { zone: centered(tool, zone), corner: i }) : tool;
  }
  // Las dos de los lados comparten una coordenada con esta. Así cada esquina conserva su número al cruzarse.
  const [prev, next] = [(i + 3) % 4, (i + 1) % 4];
  const moved = corners.map((c) => [...c]);
  moved[i] = [x, z];
  const sideways = corners[next][1] === corners[i][1]; // la que sigue está al lado, y no arriba o abajo
  moved[sideways ? next : prev][1] = z;
  moved[sideways ? prev : next][0] = x;
  const zone = zoneFromPoints(moved);
  // Aplastado quedaría con menos esquinas, y el arrastre perdería la suya.
  return zone?.area.points.length === 4 ? change(tool, { zone: settle(tool, zone), corner: i }) : tool;
}

/** Mueve una esquina o la orilla unos bloques, con las flechas del teclado. */
export function nudgeCorner(tool, i, dx, dz) {
  const corner = cornersOf(tool?.zone)[i];
  if (!corner) return tool;
  const step = tool.chunks ? CHUNK : 1;
  return moveCorner(tool, i, { x: corner[0] + dx * step, z: corner[1] + dz * step });
}

/** Agrega una esquina entre la `i − 1` y la `i`. La forma pasa a ser libre. */
export function insertCorner(tool, i, p) {
  if (!isZone(tool) || !tool.zone || tool.zone.area.shape === 'circle') return tool;
  const zone = insertPoint(tool.zone, i, ...cornerAt(p, tool.chunks));
  return zone ? change(tool, { mode: 'free', zone: centered(tool, zone), corner: i }) : tool;
}

/**
 * Arrastra la mitad de un lado: ahí nace una esquina, que después se mueve como las demás.
 * @param {ZoneTool} tool
 * @param {number} i  el lugar que toma
 * @param {number} count  cuántas esquinas había al empezar
 * @param {Spot} p
 */
export const pullSide = (tool, i, count, p) => (cornersOf(tool?.zone).length > count ? moveCorner : insertCorner)(tool, i, p);

export const canRemoveCorner = (tool) => isZone(tool) && tool.mode === 'free' && tool.corner !== null && cornersOf(tool.zone).length > 3;

/** Quita una esquina. Con tres ya no se puede. */
export function removeCorner(tool, i) {
  if (!isZone(tool) || !tool.zone || tool.mode !== 'free') return tool;
  const zone = removePoint(tool.zone, i);
  return zone ? change(tool, { zone: centered(tool, zone), corner: null }) : tool;
}

/** Elige una esquina, o la suelta (null). */
export const pickCorner = (tool, i) => (isZone(tool) && tool.corner !== i ? { ...tool, corner: i } : tool);

/** Lleva la orilla de un círculo hasta un punto. */
export function moveEdge(tool, p) {
  if (!isZone(tool) || tool.zone?.area.shape !== 'circle') return tool;
  return change(tool, { zone: circleZone(tool.zone.x, tool.zone.z, Math.max(1, radiusTo([tool.zone.x, tool.zone.z], p))) });
}

/** Mueve la zona entera lo que se arrastró, desde donde estaba al empezar. */
export function moveZone(tool, dx, dz) {
  if (!isZone(tool) || !tool.zone) return tool;
  if (tool.template) {
    const { step = 1 } = templateSize(tool.template).template;
    const { center } = tool.held ?? tool;
    // Con las flechas, una que va por chunks avanza un chunk: menos no se notaría.
    const far = (n) => (tool.held ? n : Math.sign(n) * Math.max(Math.abs(n), step));
    return placeTemplate(tool, { x: center.x + far(dx) + 0.5, z: center.z + far(dz) + 0.5 });
  }
  const from = tool.held?.zone ?? tool.zone;
  const step = tool.chunks && from.area.shape !== 'circle' ? CHUNK : 1; // un círculo no tiene esquinas que pegar
  const go = (n) => Math.round(n / step) * step;
  return change(tool, { zone: { ...from, area: from.area, x: from.x + go(dx), z: from.z + go(dz) }, corner: null });
}

// ---------------------------------------------------------------- medidas, formas y plantillas

/** El centro de la zona o, sin ella, el primer punto que se puso o el que se dé. @returns {Spot} */
function middleOf({ zone, path }, center) {
  if (!zone) return path.length ? { x: path[0][0], z: path[0][1] } : center;
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}

/** Desde qué forma se cuentan las letras que se escriben seguidas: así el centro no se corre con cada una. */
const typedFrom = (tool, typing) => (tool.typing === typing && tool.steps.length ? tool.steps[tool.steps.length - 1] : tool);

/**
 * Un radio escrito a mano. Sin nada dibujado, el círculo sale en `center`.
 * @param {ZoneTool} tool
 * @param {number} r
 * @param {Spot} center
 */
export function setRadius(tool, r, center) {
  if (!isZone(tool) || !(r >= 1)) return tool;
  const zone = circleZone(...blockAt(middleOf(tool, center)), Math.round(r));
  return change(tool, { ...shown(tool), mode: 'circle', zone, path: [], corner: null }, 'radius');
}

/** Ancho (este a oeste) y largo (norte a sur) escritos a mano. El rectángulo crece desde su centro. */
export function setSize(tool, width, depth, center) {
  if (!isZone(tool) || !(width >= 1) || !(depth >= 1)) return tool;
  const at = middleOf(typedFrom(tool, 'size'), center);
  const [w, d] = [width, depth].map((n) => Math.min(MAX_SIDE, Math.round(n)));
  const [x0, z0] = [Math.round(at.x - w / 2), Math.round(at.z - d / 2)];
  const zone = zoneFromRect(x0, z0, x0 + w, z0 + d);
  return zone ? change(tool, { ...shown(tool), mode: 'rect', zone: tool.zone ? settle(tool, zone) : zone, path: [], corner: null }, 'size') : tool;
}

/** Un círculo como polígono, para seguir a mano. */
function roundCorners({ x, z, area: { r } }) {
  const count = Math.min(ROUND_CORNERS, r * 4);
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count;
    return /** @type {Point} */ ([x + Math.cos(angle) * r, z + Math.sin(angle) * r]);
  });
}

/**
 * Cambia de forma. Lo dibujado no se pierde: pasa a la forma nueva con el mismo lugar y tamaño. Lo que va a
 * medias sí se quita, y se puede deshacer.
 */
export function setZoneMode(tool, mode) {
  if (!isZone(tool) || tool.mode === mode || !ZONE_MODES.includes(mode)) return tool;
  const { zone } = tool;
  if (!zone) return change(tool, { mode, path: [], corner: null });
  if (mode === 'free') return change(tool, { mode, zone: zone.area.shape === 'circle' ? settle(tool, zoneFromPoints(roundCorners(zone))) ?? zone : zone, corner: null });
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  const next =
    mode === 'rect'
      ? settle(tool, zoneFromRect(x0, z0, x1, z1))
      : circleZone(...blockAt({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }), Math.max(1, Math.round(Math.max(x1 - x0, z1 - z0) / 2)));
  return next ? change(tool, { mode, zone: next, corner: null }) : tool;
}

/** Las esquinas se pegan, o no, a las líneas de los chunks. Lo ya dibujado no se mueve. */
export const setSnap = (tool, chunks) => (isZone(tool) ? { ...tool, chunks } : tool);

/** Pone una medida del juego (zone-templates.mjs), en el mismo lugar si ya hay algo dibujado. */
export function applyTemplate(tool, id, center) {
  const size = isZone(tool) ? templateSize(id) : null;
  if (!size) return tool;
  const { x, z } = tool.center ?? middleOf(tool, center);
  const spot = { x: Math.floor(x), z: Math.floor(z) };
  const patch = { source: /** @type {ZoneSource} */ ('game'), template: id, center: spot };
  const next = change(tool, { ...shown(tool), ...patch, zone: size.zoneAt(spot), path: [], corner: null });
  return { ...next, ...patch, waiting: 'place', category: tool.editing ? tool.category : size.category ?? 'other' };
}

/** Lleva la medida puesta a otro lugar. `show`: el mapa va hasta ahí. */
export function placeTemplate(tool, p, show = false) {
  if (!isZone(tool) || !tool.template) return tool;
  const { template } = tool;
  const center = { x: Math.floor(p.x) + 0, z: Math.floor(p.z) + 0 };
  return change(tool, { ...(show && shown(tool)), template, center, zone: templateSize(template).zoneAt(center), corner: null });
}

// ---------------------------------------------------------------- guardar

/** Nombre, color o categoría. Un nombre vacío regresa al sugerido. */
export const setZoneInfo = (tool, patch) => (isZone(tool) ? { ...tool, ...patch } : tool);

/**
 * El nombre que se propone: el de la plantilla; si no, lo que haya adentro (primero tus marcadores, después la
 * estructura más cercana al centro), y si no hay nada, "Zona 1", "Zona 2"…
 * @param {ZoneTool} tool
 * @param {{ markers: { name: string, x: number, z: number, dim: string, area?: object|null }[], structures: { type: string, x: number, z: number }[] }} world
 */
export function suggestedName(tool, { markers, structures }) {
  const taken = new Set(markers.map((m) => m.name));
  const free = (name) => {
    if (!taken.has(name)) return name;
    let n = 2;
    while (taken.has(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  };
  const template = tool.template && templateSize(tool.template);
  if (template) return free(template.name);
  if (tool.zone) {
    const nearest = (list) =>
      list
        .filter((p) => zoneContains(tool.zone, p.x, p.z))
        .map((p) => ({ p, away: Math.hypot(p.x - tool.zone.x, p.z - tool.zone.z) }))
        .sort((a, b) => a.away - b.away)[0]?.p;
    const marker = nearest(markers.filter((m) => m.dim === tool.dim && !m.area));
    if (marker) return free(t('Zona de {name}', { name: marker.name }));
    const structure = nearest(structures);
    if (structure) return free(t('Zona de {name}', { name: typeInfo(structure.type).label }));
  }
  let n = 1;
  while (taken.has(t('Zona {n}', { n }))) n++;
  return t('Zona {n}', { n });
}

/** En qué orden se proponen los colores: los que más se distinguen entre sí, primero. */
export const COLOR_ORDER = ['cyan', 'pink', 'lime', 'purple', 'orange', 'blue', 'red', 'green', 'indigo', 'amber'];

/**
 * El color de una zona nueva: el que menos se repite entre las que ya hay, para que dos vecinas no se
 * confundan.
 * @param {{ color?: string|null, area?: object|null }[]} markers  los de la dimensión
 */
export function suggestedColor(markers) {
  const uses = new Map();
  for (const m of markers) if (m.area) uses.set(m.color, (uses.get(m.color) ?? 0) + 1);
  return COLOR_ORDER.reduce((best, id) => ((uses.get(id) ?? 0) < (uses.get(best) ?? 0) ? id : best));
}

/** Sin una categoría que diga qué es, el ícono sería el de "Otro", una calavera: en una zona parece peligro. */
const ownIcon = (category) => (category === 'other' ? 'fence' : null);

/** Lo que se manda a markers.create. @param {ZoneTool} tool @param {string} name  el escrito o el sugerido */
export function newZoneMarker(tool, name) {
  const { x, z, area } = tool.zone;
  return { dim: tool.dim, category: tool.category, name: name.trim(), x, y: null, z, color: tool.color, icon: ownIcon(tool.category), note: null, contents: null, area };
}

/** Lo que se manda a markers.update al cambiar la forma: siempre los tres juntos (ADR 0038), y el nombre si cambia. */
export function zonePatch(tool) {
  const { x, z, area } = tool.zone;
  const name = renamed(tool);
  return { x, z, area, ...(name && { name }) };
}

/** "Faro de nivel 3" pasa a "Faro de nivel 4" si le cambiaste los pisos. Null si no cambia: el nombre que escribiste no se toca. */
function renamed({ editing, template }) {
  const [was, now] = [editing?.step.template, template].map((id) => (id ? templateSize(id).name : null));
  return was && now && was !== now && editing.name.startsWith(was) ? now + editing.name.slice(was.length) : null;
}

// ---------------------------------------------------------------- textos

/** "Radio 64" o "48 × 32". */
export function sizeText(zone) {
  if (zone.area.shape === 'circle') return t('Radio {n}', { n: formatNumber(zone.area.r) });
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  return `${formatNumber(x1 - x0)} × ${formatNumber(z1 - z0)}`;
}

/** Dónde está, mientras se arrastra: "X 120 · Z -80". */
export const spotText = (tool) => {
  const { x, z } = tool.center ?? tool.zone;
  return `X ${formatNumber(x)} · Z ${formatNumber(z)}`;
};

/** "61 chunks". */
export const chunksText = (chunks) => tn(chunks, '{n} chunk', '{n} chunks', { n: formatNumber(chunks) });

/** Lo que mide el lado que se está poniendo en "Libre". */
export const sideText = (a, b) => formatBlocks(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])));

/** El renglón del panel de abajo del teléfono (TOOL_VIEWS.zone.summary). */
export function zoneSummaryText(tool) {
  if (tool.source === 'game' && !tool.zone) return t('Zona: elige una medida del juego');
  if (tool.zone) {
    const { blocks, chunks } = zoneSize(tool.zone);
    return [sizeText(tool.zone), formatBlocks(blocks), chunksText(chunks)].join(' · ');
  }
  if (tool.mode === 'circle') return tool.path.length ? t('Zona: toca hasta dónde llega') : t('Zona: arrastra desde el centro');
  if (tool.mode === 'rect') return tool.path.length ? t('Zona: toca la esquina opuesta') : t('Zona: arrastra de esquina a esquina');
  if (canClose(tool)) return tn(tool.path.length, 'Zona: {n} esquina. Toca la primera para cerrarla', 'Zona: {n} esquinas. Toca la primera para cerrarla');
  return tool.path.length ? t('Zona: toca la siguiente esquina') : t('Zona: toca la primera esquina');
}

/** Menos que esto de la pantalla y ya no se distinguen sus esquinas. */
const MIN_SHARE = 0.04;
/** Una medida del juego se pone de un toque: si queda chica, el mapa se acerca para que se vea hasta dónde llega. */
const MIN_SHARE_GAME = 0.3;
/** Lo más que se acerca el mapa para mostrarla: una de un bloque no necesita llenar la pantalla. */
export const ZONE_FIT = Object.freeze({ minBpp: 0.2 });

/** Lo que muestra el mapa al terminar de dibujarla (TOOL_VIEWS.zone.focus). Si ya se ve bien, no se mueve. */
export function zoneFocus(tool) {
  if (!tool.zone || tool.path.length) return null;
  const { x0, z0, x1, z1 } = zoneBounds(tool.zone);
  return {
    key: `zone|${tool.editing?.id ?? ''}|${tool.look}`,
    points: zoneCorners(tool.zone),
    ...ZONE_FIT,
    fits: (rect) => x0 >= rect.x0 && z0 >= rect.z0 && x1 <= rect.x1 && z1 <= rect.z1 && Math.max((x1 - x0) / (rect.x1 - rect.x0), (z1 - z0) / (rect.z1 - rect.z0)) >= (tool.template ? MIN_SHARE_GAME : MIN_SHARE),
  };
}

/** Lo que el mapa debe mostrar para ver la zona completa: sus esquinas, en bloques. */
export function zoneCorners(zone) {
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  return [
    { x: x0, z: z0 },
    { x: x1 - 1, z: z1 - 1 },
  ];
}
