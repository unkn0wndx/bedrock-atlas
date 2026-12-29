// Lo que Inicio saca de un mundo: lo último que anotaste, lo que te falta completar y dónde te
// quedaste. Todo sale de fechas y datos que la app ya guarda (marcadores y marcas): no hay un
// historial aparte. Funciones puras (home-data.test.mjs).

import { planTravel } from '../../../../core/tools/index.mjs';
import { daysBetween, formatDate } from '../../components/format.js';
import { isMoved } from '../../map/marks.mjs';
import { formatBlocks } from '../../map/measure.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { markerName } from '../../map/tool-text.js';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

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

/** Cada estructura con su artículo, que en cada idioma sigue otras reglas. */
const WITH_ARTICLE = perLanguage(() => ({
  village: t('una aldea'),
  igloo: t('un iglú'),
  pillager_outpost: t('un puesto de saqueadores'),
  ancient_city: t('una ciudad antigua'),
  trail_ruins: t('unas ruinas de un camino'),
  trial_chambers: t('unas cámaras de desafío'),
  ruined_portal: t('un portal en ruinas'),
  ruined_portal_nether: t('un portal en ruinas'),
  shipwreck: t('un naufragio'),
  ocean_ruin: t('unas ruinas oceánicas'),
  desert_pyramid: t('un templo del desierto'),
  jungle_pyramid: t('un templo de la selva'),
  swamp_hut: t('una cabaña de bruja'),
  monument: t('un monumento oceánico'),
  mansion: t('una mansión del bosque'),
  stronghold: t('una fortaleza'),
  desert_well: t('un pozo del desierto'),
  abandoned_camp: t('un campamento abandonado'),
  buried_treasure: t('un tesoro enterrado'),
  mineshaft: t('una mina abandonada'),
  dungeon: t('una mazmorra'),
  amethyst_geode: t('una geoda de amatista'),
  lavalake: t('un lago de lava'),
  ravine: t('un barranco'),
  fortress: t('una fortaleza del Nether'),
  bastion_remnant: t('un bastión en ruinas'),
  end_city: t('una ciudad del End'),
  end_gateway: t('un portal del End'),
}));

/** "una aldea", "unas ruinas oceánicas". Un tipo nuevo del motor, sin nombre todavía, va tal cual. */
export const withArticle = (type) => WITH_ARTICLE()[type] ?? typeInfo(type).label;

/** Dónde está de verdad una estructura: el lugar corregido, si lo hay. */
export const markPlace = (m) => ({ dim: m.dim, x: m.realX ?? m.predX, z: m.realZ ?? m.predZ });

const markPick = (m) => ({ kind: 'mark', type: m.type, ...markPlace(m) });
const markerPick = (m) => ({ kind: 'marker', markerId: m.id, dim: m.dim, x: m.x, z: m.z });

function markText(m) {
  const what = withArticle(m.type);
  switch (m.status) {
    case 'completed':
      return t('Completaste {what}', { what });
    case 'found':
      return t('Encontraste {what}', { what });
    case 'missing':
      return t('Buscaste {what} y no estaba', { what });
    case 'hidden':
      return t('Ocultaste {what}', { what });
    default:
      if (m.added) return t('Agregaste {what}', { what });
      if (isMoved(m)) return t('Corregiste dónde está {what}', { what });
      if (m.photos?.length) return t('Le pusiste una foto a {what}', { what });
      return m.note?.trim() ? t('Anotaste algo de {what}', { what }) : null;
  }
}

/** Fuera de la superficie dice dónde: el mismo nombre puede estar en dos dimensiones. */
function markerText(m, edited) {
  const name = markerName(m);
  switch (m.dim) {
    case 'nether':
      return edited ? t('Cambiaste «{name}» en el Nether', { name }) : t('Guardaste «{name}» en el Nether', { name });
    case 'end':
      return edited ? t('Cambiaste «{name}» en el End', { name }) : t('Guardaste «{name}» en el End', { name });
    default:
      return edited ? t('Cambiaste «{name}»', { name }) : t('Guardaste «{name}»', { name });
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
      text: markerText(m, edited),
      marker: m,
      type: null,
      status: null,
      pick: markerPick(m),
    });
  }
  list.push({ key: 'world', at: world.createdAt, text: t('Agregaste este mundo'), marker: null, type: null, status: null, pick: null });
  return list
    .filter((a) => Number.isFinite(Date.parse(a.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}

/** "Hoy", "Ayer" o "20 dic 2026". */
export function dayLabel(at, now = new Date()) {
  const days = daysBetween(at, now);
  if (days <= 0) return t('Hoy');
  return days === 1 ? t('Ayer') : formatDate(at);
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
        where: travel ? travelText(travel) : dimText(m.dim),
        pick: markPick(m),
      };
    })
    .sort((a, b) => (a.travel?.distance ?? Infinity) - (b.travel?.distance ?? Infinity));
}

const dimText = (dim) => (dim === 'nether' ? t('En el Nether') : dim === 'end' ? t('En el End') : t('En la superficie'));

/** "A 640 bloques al noreste". */
export function travelText({ distance: blocks, direction }) {
  const distance = formatBlocks(blocks);
  switch (blocks ? direction : null) {
    case 'N':
      return t('A {distance} al norte', { distance });
    case 'NE':
      return t('A {distance} al noreste', { distance });
    case 'E':
      return t('A {distance} al este', { distance });
    case 'SE':
      return t('A {distance} al sureste', { distance });
    case 'S':
      return t('A {distance} al sur', { distance });
    case 'SW':
      return t('A {distance} al suroeste', { distance });
    case 'W':
      return t('A {distance} al oeste', { distance });
    case 'NW':
      return t('A {distance} al noroeste', { distance });
    default:
      return t('Justo ahí');
  }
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
    .filter((m) => m.dim === dim && !m.hidden)
    .map((m) => ({ m, d: Math.hypot(m.x - x, m.z - z) }))
    .sort((a, b) => a.d - b.d)[0];
  return near && near.d <= NEAR_BLOCKS ? t('Cerca de «{name}»', { name: markerName(near.m) }) : `X ${x}, Z ${z}`;
}

/** Los días de `recentActivity`, cada uno con lo suyo. */
export function byDay(list, now = new Date()) {
  const days = [];
  for (const a of list) {
    const label = dayLabel(a.at, now);
    if (days.at(-1)?.label === label) days.at(-1).items.push(a);
    else days.push({ label, items: [a] });
  }
  return days;
}
