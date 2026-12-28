// Dónde dijiste que estás en cada mundo ("Tú") y a dónde ibas, para la herramienta "Estoy
// aquí". Se guarda en este equipo (localStorage), como la vista del mapa (view-memory.mjs): no
// va en la base de datos, así que no viaja con la sincronización ni con los respaldos.
// Funciones puras (here-memory.test.mjs); quien lee y escribe es screens/map/use-here.js y, en su
// ventana, la compañera (ui/src/companion/).

import { MAX_COORDINATE } from '../../../core/tools/coords.mjs';

/** Llave de localStorage. */
export const HERE_KEY = 'atlas.map.here';
/** Mundos que se recuerdan; al pasarse, se olvida el que lleva más tiempo sin cambiar. */
export const MAX_WORLDS = 50;

const DIMS = ['overworld', 'nether', 'end'];

/**
 * @typedef {import('./map-tools.mjs').Place} Place
 * @typedef {import('./map-tools.mjs').Destination} Destination
 * @typedef {Place & { y?: number }} Here  la altura solo se sabe si se leyó del juego
 * @typedef {{ me: Here|null, dest: Destination|null, at: number, from?: Place }} WorldHere
 *   from: dónde estabas al elegir el destino. De ahí sale cuánto llevas del camino.
 */

const text = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null);
/** Más lejos que el borde del mundo, lo guardado está dañado. */
const block = (v) => Number.isInteger(v) && Math.abs(v) <= MAX_COORDINATE;

/** @returns {Place|null} */
function cleanPlace(p) {
  if (!p || typeof p !== 'object' || !DIMS.includes(p.dim) || !block(p.x) || !block(p.z)) return null;
  return { dim: p.dim, x: p.x, z: p.z };
}

/** @returns {Here|null} */
function cleanMe(p) {
  const place = cleanPlace(p);
  return place && (block(p.y) ? { ...place, y: p.y } : place);
}

/** @returns {Destination|null} */
function cleanDest(d) {
  const p = cleanPlace(d);
  return p && { ...p, markerId: text(d.markerId), type: text(d.type), death: d.death === true, ...(d.bed === true ? { bed: true } : {}) };
}

/**
 * Lee lo guardado. Lo que esté dañado se ignora.
 * @returns {Record<string, WorldHere>}
 */
export function parseHere(json) {
  let data;
  try {
    data = JSON.parse(json ?? '{}');
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = {};
  for (const [id, w] of Object.entries(data)) {
    const me = cleanMe(w?.me);
    const dest = cleanDest(w?.dest);
    const from = dest && cleanPlace(w.from);
    if (me || dest) out[id] = { me, dest, at: Number.isFinite(w.at) ? w.at : 0, ...(from && { from }) };
  }
  return out;
}

const sameDest = (a, b) => Boolean(a && b) && a.dim === b.dim && a.x === b.x && a.z === b.z && a.markerId === b.markerId;

/**
 * Anota dónde estás en un mundo, sin tocar los demás. Sin "Tú" ni destino, se olvida. Con un destino
 * nuevo, el camino empieza donde estás; si todavía no se sabe, en el primer lugar que digas.
 * @param {Record<string, WorldHere>} all
 * @param {string} worldId
 * @param {{ me: Here|null, dest: Destination|null }} here
 * @param {number} at  Date.now()
 */
export function rememberHere(all, worldId, { me, dest }, at) {
  const { [worldId]: old, ...others } = all;
  /** @type {WorldHere} */
  const clean = { me: cleanMe(me), dest: cleanDest(dest), at };
  if (!clean.me && !clean.dest) return others;
  const from = clean.dest && ((sameDest(old?.dest, clean.dest) && old.from) || cleanPlace(me));
  if (from) clean.from = from;
  const entries = [...Object.entries(others), [worldId, clean]];
  if (entries.length <= MAX_WORLDS) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1].at - a[1].at);
  return Object.fromEntries(entries.slice(0, MAX_WORLDS));
}
