// Lo que Inicio saca de un mundo: lo último que anotaste, lo que te falta completar y dónde te
// quedaste. Todo sale de fechas y datos que la app ya guarda (marcadores y marcas): no hay un
// historial aparte. Funciones puras (home-data.test.mjs).

import { planTravel } from '../../../../core/tools/index.mjs';
import { capitalize, daysBetween, formatDate } from '../../components/format.js';
import { formatBlocks } from '../../map/measure.mjs';
import { DIM_LABELS, typeInfo } from '../../map/structure-types.mjs';
import { DIRECTION_WORDS, markerName } from '../tools/text.js';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {import('../../../../core/api/contract.mjs').World} World
 * @typedef {import('../../../../core/api/contract.mjs').Marker} Marker
 * @typedef {import('../../../../core/api/contract.mjs').StructureMark} StructureMark
 * @typedef {{ dim: Dim, x: number, z: number }} Place
 *
 * @typedef {object} Activity
 * @property {string} key
 * @property {string} at            fecha ISO
 * @property {string} text          "Completaste una aldea"
 * @property {Marker|null} marker   para dibujarlo
 * @property {string|null} type     tipo de estructura, si es una marca
 * @property {string|null} status
 * @property {object|null} pick     lo que se le pide al mapa para verlo (map-intent.mjs); null si no es un lugar
 */

/** Un marcador que se tocó en el mismo minuto en que se creó sigue siendo "Guardaste…". */
const SAME_EDIT_MS = 60_000;

const FEMININE = /(a|dad|sión|ción)$/;
const FEMININE_MANY = /as$/;
const MANY = /(as|os|es)$/;

/** "una aldea", "unas ruinas oceánicas", "un monumento oceánico". */
export function withArticle(label) {
  const noun = label.split(' ')[0].toLowerCase();
  const many = MANY.test(noun);
  const article = many ? (FEMININE_MANY.test(noun) ? 'unas' : 'unos') : FEMININE.test(noun) ? 'una' : 'un';
  return `${article} ${label[0].toLowerCase()}${label.slice(1)}`;
}

/** Dónde está de verdad una estructura: el lugar corregido, si lo hay. */
export const markPlace = (m) => ({ dim: m.dim, x: m.realX ?? m.predX, z: m.realZ ?? m.predZ });

const markPick = (m) => ({ kind: 'mark', type: m.type, ...markPlace(m) });
const markerPick = (m) => ({ kind: 'marker', markerId: m.id, dim: m.dim, x: m.x, z: m.z });

function markText(m) {
  const what = withArticle(typeInfo(m.type).label);
  switch (m.status) {
    case 'completed':
      return `Completaste ${what}`;
    case 'found':
      return `Encontraste ${what}`;
    case 'missing':
      return `Buscaste ${what} y no estaba`;
    case 'moved':
      return `Corregiste dónde está ${what}`;
    default:
      return m.note?.trim() ? `Anotaste algo de ${what}` : null;
  }
}

/**
 * Lo último que hiciste en un mundo, de lo más nuevo a lo más viejo. De cada cosa se sabe solo
 * la última fecha, así que sale una vez.
 * @param {{ world: World, marks: StructureMark[], markers: Marker[] }} data
 * @returns {Activity[]}
 */
export function recentActivity({ world, marks, markers }, limit = 4) {
  const list = [];
  for (const m of marks) {
    const text = markText(m);
    if (text) list.push({ key: `mark|${m.dim}|${m.type}|${m.predX}|${m.predZ}`, at: m.updatedAt, text, marker: null, type: m.type, status: m.status, pick: markPick(m) });
  }
  for (const m of markers) {
    const edited = Date.parse(m.updatedAt) - Date.parse(m.createdAt) > SAME_EDIT_MS;
    list.push({
      key: `marker|${m.id}`,
      at: edited ? m.updatedAt : m.createdAt,
      text: `${edited ? 'Cambiaste' : 'Guardaste'} «${markerName(m)}»`,
      marker: m,
      type: null,
      status: null,
      pick: markerPick(m),
    });
  }
  list.push({ key: 'world', at: world.createdAt, text: 'Agregaste este mundo', marker: null, type: null, status: null, pick: null });
  return list
    .filter((a) => Number.isFinite(Date.parse(a.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}

/** "Hoy", "Ayer" o "20 dic 2026". */
export function dayLabel(at, now = new Date()) {
  const days = daysBetween(at, now);
  if (days <= 0) return 'Hoy';
  return days === 1 ? 'Ayer' : formatDate(at);
}

/**
 * Lo que marcaste como Encontrada y no has completado, de lo más cercano a lo más lejano. Lo de
 * otra dimensión va al final: no hay una distancia que comparar.
 * @param {StructureMark[]} marks
 * @param {Place|null} from  "Tú", o donde dejaste el mapa
 */
export function pendingStructures(marks, from) {
  return marks
    .filter((m) => m.status === 'found')
    .map((m) => {
      const place = markPlace(m);
      const travel = from?.dim === place.dim ? planTravel(from, place) : null;
      return {
        key: `${m.dim}|${m.type}|${m.predX}|${m.predZ}`,
        type: m.type,
        label: typeInfo(m.type).label,
        note: m.note?.trim() || null,
        travel,
        where: travel ? travelText(travel) : `En ${m.dim === 'overworld' ? 'la superficie' : `el ${DIM_LABELS[m.dim]}`}`,
        pick: markPick(m),
      };
    })
    .sort((a, b) => (a.travel?.distance ?? Infinity) - (b.travel?.distance ?? Infinity));
}

/** "A 640 bloques al noreste". */
export function travelText({ distance, direction }) {
  return distance && direction ? `A ${formatBlocks(distance)} al ${DIRECTION_WORDS[direction]}` : 'Justo ahí';
}

/** Más lejos que esto, un marcador ya no dice dónde estabas. */
const NEAR_BLOCKS = 400;

/**
 * Dónde quedó el mapa, en palabras: "Cerca de «Base principal»" o sus coordenadas.
 * @param {{ dim: Dim, cx: number, cz: number }} view
 * @param {Marker[]} markers
 */
export function placeText({ dim, cx, cz }, markers) {
  const x = Math.floor(cx);
  const z = Math.floor(cz);
  const near = markers
    .filter((m) => m.dim === dim)
    .map((m) => ({ m, d: Math.hypot(m.x - x, m.z - z) }))
    .sort((a, b) => a.d - b.d)[0];
  return near && near.d <= NEAR_BLOCKS ? `Cerca de «${markerName(near.m)}»` : `X ${x}, Z ${z}`;
}

/** Los días de `recentActivity`, cada uno con lo suyo. */
export function byDay(list, now = new Date()) {
  const days = [];
  for (const a of list) {
    const label = capitalize(dayLabel(a.at, now));
    if (days.at(-1)?.label === label) days.at(-1).items.push(a);
    else days.push({ label, items: [a] });
  }
  return days;
}
