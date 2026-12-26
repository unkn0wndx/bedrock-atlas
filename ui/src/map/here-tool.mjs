// "Estoy aquí" en el mapa: lo escrito en X y Z, cuánto falta para el destino, el marcador de
// "Morí aquí", lo que se dibuja y los textos. Funciones puras (here-tool.test.mjs).
//
// "Tú" y el destino llevan su dimensión. Si uno está en la superficie y el otro en el Nether,
// el camino se da en la dimensión donde estás, hasta el punto que le toca al destino ahí. Con
// el End no hay equivalente.

import { planTravel, pointInDim } from '../../../core/tools/index.mjs';
import { formatDuration, markerName, toward } from './tool-text.js';
import { parseCoords } from './map-search.mjs';
import { pointFromText } from './map-tools.mjs';
import { formatBlocks } from './measure.mjs';
import { DIM_LABELS, typeInfo } from './structure-types.mjs';
import { currentLocale, formatNumber, perLanguage, t } from '../../../core/i18n/index.mjs';

/**
 * @typedef {import('./map-tools.mjs').HereTool} HereTool
 * @typedef {import('./map-tools.mjs').Place} Place
 * @typedef {'overworld'|'nether'|'end'} Dim
 *
 * @typedef {object} HereResult
 * @property {Place} dest            el destino; si es un marcador, donde está ahora
 * @property {string} name           cómo se llama
 * @property {{ x: number, z: number }|null} goal  a dónde caminar en la dimensión donde estás;
 *   null si no hay camino directo (el End)
 * @property {boolean} converted     `goal` es el punto que le toca en tu dimensión
 * @property {import('../../../core/tools/travel.mjs').Travel|null} travel
 */

/**
 * Lo escrito en los campos X y Z. En X también se puede pegar todo junto ("184 70 -96").
 * @param {{ x: string, z: string }} text
 * @returns {{ x: number, z: number }|null}
 */
export function hereFromText({ x, z }) {
  const point = pointFromText({ x, z });
  if (point) return point;
  const all = z.trim() === '' ? parseCoords(x) : null;
  return all && { x: all.x, z: all.z };
}

/** Cómo se llama el destino: su marcador, su estructura o "el punto que elegiste". */
export function destName(dest, marker) {
  if (marker) return markerName(marker);
  if (dest.type) return typeInfo(dest.type).label;
  if (dest.bed) return bedName(dest.dim);
  return dest.death ? t('Donde moriste') : t('Un punto del mapa');
}

/**
 * @param {HereTool} tool
 * @param {{ worldMarkers?: { id: string, dim: Dim, x: number, z: number, name: string }[] }} ctx
 * @returns {HereResult|null}  null si falta "Tú" o el destino
 */
export function hereResult(tool, { worldMarkers = [] }) {
  const { me, dest } = tool;
  if (!me || !dest) return null;
  // Si movieron el marcador, se va a donde está ahora. Si lo borraron, el punto se queda.
  const marker = dest.markerId ? worldMarkers.find((m) => m.id === dest.markerId) ?? null : null;
  const place = marker ? { dim: marker.dim, x: marker.x, z: marker.z } : { dim: dest.dim, x: dest.x, z: dest.z };
  const goal = pointInDim(place, place.dim, me.dim);
  return { dest: place, name: destName(dest, marker), goal, converted: place.dim !== me.dim, travel: goal && planTravel(me, goal) };
}

/**
 * El ángulo para girar la aguja de la brújula de `from` a `to` por el lado corto: de 350° a 10°
 * son 20° hacia adelante, no casi toda la vuelta hacia atrás. Puede pasar de 360 o ser negativo.
 */
export function needleTurn(from, to) {
  return from + ((((to - from + 180) % 360) + 360) % 360) - 180;
}

/** "A 1,240 bloques hacia el noreste". */
export function hereDistanceText({ travel }) {
  if (!travel.distance || !travel.direction) return t('Ya llegaste');
  return t('A {distance} {toward}', { distance: formatBlocks(travel.distance), toward: toward(travel.direction) });
}

/** "340 bloques al este y 120 al norte": lo que tienen que cambiar X y Z. */
export function hereStepsText({ travel: { dx, dz } }) {
  if (dx && dz) {
    const steps = { distance: formatBlocks(Math.abs(dx)), number: formatNumber(Math.abs(dz)) };
    if (dx > 0) return dz > 0 ? t('{distance} al este y {number} al sur', steps) : t('{distance} al este y {number} al norte', steps);
    return dz > 0 ? t('{distance} al oeste y {number} al sur', steps) : t('{distance} al oeste y {number} al norte', steps);
  }
  const distance = formatBlocks(Math.abs(dx || dz));
  if (dx) return dx > 0 ? t('{distance} al este', { distance }) : t('{distance} al oeste', { distance });
  if (dz) return dz > 0 ? t('{distance} al sur', { distance }) : t('{distance} al norte', { distance });
  return '';
}

/** "2.5 min caminando · 1.9 min corriendo". */
export function hereTimeText({ travel }) {
  if (travel.walkSeconds < 60) return t('Menos de 1 min caminando');
  return t('{walking} caminando · {sprinting} corriendo', { walking: formatDuration(travel.walkSeconds), sprinting: formatDuration(travel.sprintSeconds) });
}

/** Si el destino está en otra dimensión: a dónde hay que ir en la tuya. */
export function hereConvertedText({ converted, goal, dest }, me) {
  if (!converted) return null;
  if (goal) {
    return me.dim === 'nether'
      ? t('Tu destino está en la superficie. En el Nether le corresponde X {x}, Z {z}.', { x: goal.x, z: goal.z })
      : t('Tu destino está en el Nether. En la superficie le corresponde X {x}, Z {z}.', { x: goal.x, z: goal.z });
  }
  if (dest.dim === 'overworld') return t('Tu destino está en la superficie y tú en el End: ahí no hay un camino directo.');
  if (dest.dim === 'nether') return t('Tu destino está en el Nether y tú en el End: ahí no hay un camino directo.');
  return me.dim === 'nether'
    ? t('Tu destino está en el End y tú en el Nether: ahí no hay un camino directo.')
    : t('Tu destino está en el End y tú en la superficie: ahí no hay un camino directo.');
}

const deathDate = perLanguage(() => new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short' }));

/** "Morí aquí (23 dic, 15:42)", con la hora de este equipo. */
export function deathName(date) {
  const two = (n) => String(n).padStart(2, '0');
  const day = deathDate().format(date).replace(/\.$/, '');
  return t('Morí aquí ({day}, {hours}:{minutes})', { day, hours: two(date.getHours()), minutes: two(date.getMinutes()) });
}

/** Cómo se ve lo de "Morí aquí": calavera roja, para que no se confunda con los demás. */
export const DEATH_STYLE = Object.freeze({ category: 'other', icon: 'skull', color: 'red' });

/** El marcador que deja "Morí aquí". */
export function deathMarker(me, date) {
  return { ...DEATH_STYLE, dim: me.dim, name: deathName(date), x: me.x, y: null, z: me.z };
}

/** Donde reapareces: la cama y, en el Nether, el nexo de reaparición. */
export const bedName = (dim) => (dim === 'nether' ? t('Mi nexo de reaparición') : t('Mi cama'));

/** El marcador de la cama que se leyó del juego. */
export function bedMarker(bed) {
  return { dim: bed.dim, category: 'base', name: bedName(bed.dim), icon: 'bed', x: bed.x, y: bed.y, z: bed.z };
}

/** ¿Los dos están en el mismo lugar, o a no más de `near` bloques? */
export const isSamePlace = (a, b, near = 0) => Boolean(a && b) && a.dim === b.dim && Math.abs(a.x - b.x) <= near && Math.abs(a.z - b.z) <= near;

/**
 * Lo que se sabe de tus cosas al morir, sin inventar una cuenta: el juego solo cuenta el tiempo
 * con la zona cargada, y eso la app no lo ve. Fuente en docs/tools.md.
 */
export const DEATH_NOTE = perLanguage(() =>
  t('Lo que soltaste desaparece cuando pasan 5 minutos con esa zona cargada. Si te alejas, la cuenta se detiene: al volver sigue donde iba.'),
);

/** "Tú" en el mapa, si estás en la dimensión que se ve. Sale aunque la herramienta esté cerrada. */
export function meShape(me, dim) {
  return me && me.dim === dim ? { kind: 'point', id: 'me', x: me.x, z: me.z, variant: 'me', label: t('Tú') } : null;
}

/**
 * Figuras para ToolLayer.jsx: el destino y la línea para llegar ("Tú" se dibuja aparte: meShape).
 * @param {HereTool} tool
 * @param {HereResult|null} r
 * @param {Dim} dim
 */
export function hereShapes(tool, r, dim) {
  if (!r) {
    const d = tool.dest;
    return d?.dim === dim ? [{ kind: 'point', id: 'dest', x: d.x, z: d.z, variant: 'target', label: t('Destino') }] : [];
  }
  const shapes = [];
  const here = tool.me.dim === dim;
  if (here && r.travel && !r.travel.distance) return []; // ya llegaste: basta con "Tú"
  if (here && r.goal && r.travel.distance) {
    shapes.push({ kind: 'line', id: 'way', from: { x: tool.me.x, z: tool.me.z }, to: r.goal, variant: 'guide', label: formatBlocks(r.travel.distance) });
  }
  // Un aro si ahí hay una estructura: así se sigue viendo su ícono.
  if (r.dest.dim === dim) shapes.push({ kind: 'point', id: 'dest', x: r.dest.x, z: r.dest.z, variant: tool.dest.type ? 'hit' : 'target', label: r.name });
  else if (here && r.goal) shapes.push({ kind: 'point', id: 'dest', ...r.goal, variant: 'target', label: `${r.name} (${DIM_LABELS()[r.dest.dim]})` });
  return shapes;
}

/** Al cambiar "Tú" o el destino, los dos a la vista (si estás en la dimensión que se ve). */
export function hereFocus(tool, r, dim) {
  const { me } = tool;
  if (!me || me.dim !== dim) return null;
  const points = [{ x: me.x, z: me.z }, ...(r?.travel?.distance ? [r.goal] : [])];
  return { key: points.map((p) => `${p.x},${p.z}`).join('|'), points, minBpp: 0.5, onlyIfHidden: true };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function hereSummary(tool, r) {
  if (tool.waiting === 'dest') return t('Estoy aquí: toca a dónde vas');
  if (r?.travel) {
    if (!r.travel.distance) return t('{name}: ya llegaste', { name: r.name });
    return t('{name}: a {distance} {toward}', { name: r.name, distance: formatBlocks(r.travel.distance), toward: toward(r.travel.direction) });
  }
  if (tool.me) return t('Estás en X {x}, Z {z} ({dimension})', { x: tool.me.x, z: tool.me.z, dimension: DIM_LABELS()[tool.me.dim] });
  return t('Estoy aquí: escribe tu X y tu Z');
}
