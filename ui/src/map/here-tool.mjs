// "Estoy aquí" en el mapa: lo escrito en X y Z, cuánto falta para el destino, el marcador de
// "Morí aquí", lo que se dibuja y los textos. Funciones puras (here-tool.test.mjs).
//
// "Tú" y el destino llevan su dimensión. Si uno está en la superficie y el otro en el Nether,
// el camino se da en la dimensión donde estás, hasta el punto que le toca al destino ahí. Con
// el End no hay equivalente.

import { planTravel, pointInDim } from '../../../core/tools/index.mjs';
import { DIRECTION_WORDS, formatDuration, markerName } from '../screens/tools/text.js';
import { parseCoords } from './map-search.mjs';
import { pointFromText } from './map-tools.mjs';
import { formatBlocks } from './measure.mjs';
import { DIM_LABELS, typeInfo } from './structure-types.mjs';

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
  return dest.death ? 'Donde moriste' : 'Un punto del mapa';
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

const inDim = { overworld: 'en la superficie', nether: 'en el Nether', end: 'en el End' };

/** "A 1,240 bloques hacia el noreste". */
export function hereDistanceText({ travel }) {
  if (!travel.distance || !travel.direction) return 'Ya llegaste';
  return `A ${formatBlocks(travel.distance)} hacia el ${DIRECTION_WORDS[travel.direction]}`;
}

/** "340 bloques al este y 120 al norte": lo que tienen que cambiar X y Z. */
export function hereStepsText({ travel: { dx, dz } }) {
  const parts = [];
  if (dx) parts.push([Math.abs(dx), dx > 0 ? 'al este' : 'al oeste']);
  if (dz) parts.push([Math.abs(dz), dz > 0 ? 'al sur' : 'al norte']);
  return parts.map(([n, where], i) => `${i ? n.toLocaleString('es-MX') : formatBlocks(n)} ${where}`).join(' y ');
}

/** "2.5 min caminando · 1.9 min corriendo". */
export function hereTimeText({ travel }) {
  if (travel.walkSeconds < 60) return 'Menos de 1 min caminando';
  return `${formatDuration(travel.walkSeconds)} caminando · ${formatDuration(travel.sprintSeconds)} corriendo`;
}

/** Si el destino está en otra dimensión: a dónde hay que ir en la tuya. */
export function hereConvertedText({ converted, goal, dest }, me) {
  if (!converted) return null;
  if (!goal) return `Tu destino está ${inDim[dest.dim]} y tú ${inDim[me.dim]}: ahí no hay un camino directo.`;
  return `Tu destino está ${inDim[dest.dim]}. ${me.dim === 'nether' ? 'En el Nether' : 'En la superficie'} le corresponde X ${goal.x}, Z ${goal.z}.`;
}

const DEATH_DATE = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });

/** "Morí aquí (23 dic, 15:42)", con la hora de este equipo. */
export function deathName(date) {
  const two = (n) => String(n).padStart(2, '0');
  const day = DEATH_DATE.format(date).replace(/\.$/, '');
  return `Morí aquí (${day}, ${two(date.getHours())}:${two(date.getMinutes())})`;
}

/** Cómo se ve lo de "Morí aquí": calavera roja, para que no se confunda con los demás. */
export const DEATH_STYLE = Object.freeze({ category: 'other', icon: 'skull', color: 'red' });

/** El marcador que deja "Morí aquí". */
export function deathMarker(me, date) {
  return { ...DEATH_STYLE, dim: me.dim, name: deathName(date), x: me.x, y: null, z: me.z };
}

/**
 * Lo que se sabe de tus cosas al morir, sin inventar una cuenta: el juego solo cuenta el tiempo
 * con la zona cargada, y eso la app no lo ve. Fuente en docs/tools.md.
 */
export const DEATH_NOTE =
  'Lo que soltaste desaparece cuando pasan 5 minutos con esa zona cargada. Si te alejas, la cuenta se detiene: al volver sigue donde iba.';

/** "Tú" en el mapa, si estás en la dimensión que se ve. Sale aunque la herramienta esté cerrada. */
export function meShape(me, dim) {
  return me && me.dim === dim ? { kind: 'point', id: 'me', x: me.x, z: me.z, variant: 'me', label: 'Tú' } : null;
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
    return d?.dim === dim ? [{ kind: 'point', id: 'dest', x: d.x, z: d.z, variant: 'target', label: 'Destino' }] : [];
  }
  const shapes = [];
  const here = tool.me.dim === dim;
  if (here && r.travel && !r.travel.distance) return []; // ya llegaste: basta con "Tú"
  if (here && r.goal && r.travel.distance) {
    shapes.push({ kind: 'line', id: 'way', from: { x: tool.me.x, z: tool.me.z }, to: r.goal, variant: 'guide', label: formatBlocks(r.travel.distance) });
  }
  // Un aro si ahí hay una estructura: así se sigue viendo su ícono.
  if (r.dest.dim === dim) shapes.push({ kind: 'point', id: 'dest', x: r.dest.x, z: r.dest.z, variant: tool.dest.type ? 'hit' : 'target', label: r.name });
  else if (here && r.goal) shapes.push({ kind: 'point', id: 'dest', ...r.goal, variant: 'target', label: `${r.name} (${DIM_LABELS[r.dest.dim]})` });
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
  if (tool.waiting === 'dest') return 'Estoy aquí: toca a dónde vas';
  if (r?.travel) {
    if (!r.travel.distance) return `${r.name}: ya llegaste`;
    return `${r.name}: a ${formatBlocks(r.travel.distance)} hacia el ${DIRECTION_WORDS[r.travel.direction]}`;
  }
  if (tool.me) return `Estás en X ${tool.me.x}, Z ${tool.me.z} (${DIM_LABELS[tool.me.dim]})`;
  return 'Estoy aquí: escribe tu X y tu Z';
}
