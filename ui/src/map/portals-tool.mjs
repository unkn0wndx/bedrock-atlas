// "Revisar mis portales" en el mapa: qué marcadores cuentan como portales, los renglones del
// panel (uno por par, o uno por portal con un problema), lo que se dibuja y los textos.
// Funciones puras (portals-tool.test.mjs). Con cuál conecta cada uno lo dice auditPortals
// (core/tools/portal-links.mjs).

import { auditPortals, pointInDim } from '../../../core/tools/index.mjs';
import { markerName } from '../screens/tools/text.js';
import { NAME_MAX } from './text-limits.mjs';

const DIM_TAG = { overworld: ' (superficie)', nether: ' (Nether)' };

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {import('../../../core/tools/portal-links.mjs').Portal} Portal
 * @typedef {import('../../../core/tools/portal-links.mjs').PortalLink} PortalLink
 *
 * @typedef {object} PortalRow
 * @property {string} id
 * @property {'ok'|'maybe'|'bad'} tone   maybe: es lo más probable, pero falta un dato
 * @property {PortalLink} link
 * @property {string} title              "Base" o, en un par, "Base ↔ Fortaleza"
 * @property {string} text               qué pasa al cruzarlo
 * @property {string[]} notes            por qué no es seguro, con quién comparte destino…
 * @property {string|null} fix           dónde poner el que falta
 */

/**
 * Los marcadores que son portales y están en la superficie o el Nether. Siempre en el mismo
 * orden (superficie primero, por nombre): la lista no debe cambiar de lugar al pasar a otra
 * dimensión, que es cuando la app reordena los marcadores.
 */
export function portalsOf(worldMarkers) {
  return worldMarkers
    .filter((m) => m.category === 'portal' && (m.dim === 'overworld' || m.dim === 'nether'))
    .map((m) => ({ id: m.id, name: m.name, dim: m.dim, x: m.x, y: Number.isFinite(m.y) ? m.y : null, z: m.z }))
    .sort((a, b) => Number(a.dim === 'nether') - Number(b.dim === 'nether') || markerName(a).localeCompare(markerName(b), 'es') || (a.id < b.id ? -1 : 1));
}

const quoted = (p) => `«${markerName(p)}»`;
const inDim = { overworld: 'en la superficie', nether: 'en el Nether' };
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`);

/** Qué pasa al cruzar un portal, ida y vuelta. */
export function linkText({ portal, status, exit, back, sure }) {
  const out = quoted(exit.portal ?? portal);
  const start = sure ? 'Sales' : 'Lo más probable es que salgas';
  switch (status) {
    case 'paired':
      return sure ? 'Conectan de ida y vuelta.' : 'Lo más probable es que conecten de ida y vuelta.';
    case 'crossed':
      return `Está cruzado: ${start.charAt(0).toLowerCase()}${start.slice(1)} en ${out}, pero al volver apareces en ${quoted(back.portal)}.`;
    case 'no-return':
      return `${start} en ${out}, pero al volver no hay ningún portal tuyo cerca: el juego haría uno nuevo.`;
    default:
      return `No tiene pareja: no marcaste ningún portal cerca de X ${exit.target.x}, Z ${exit.target.z} ${inDim[exit.target.dim]}. Al cruzarlo, el juego haría uno nuevo.`;
  }
}

/** Por qué no es seguro: empatan o falta la altura de alguno. */
function doubtText({ portal, exit, back, sure }) {
  if (sure) return null;
  if (exit.tie || back?.tie) return 'Hay dos portales a la misma distancia: no se sabe cuál elige el juego.';
  const known = [portal, exit.portal, back?.portal].filter(Boolean);
  const without = [...new Map(known.filter((p) => !Number.isFinite(p.y)).map((p) => [p.id, p])).values()];
  const who = without.length ? ` de ${list(without.map(quoted))}` : '';
  return `Hay varios portales cerca y la altura cuenta: escribe la Y${who} en su marcador para saberlo.`;
}

/** Los otros portales que salen por el mismo lado. */
function sharedText({ status }, shared) {
  const one = shared.length === 1;
  return `${list(shared.map(quoted))} también ${one ? 'sale' : 'salen'} por ${status === 'paired' ? 'uno de estos dos' : 'ahí'}.`;
}

/** Dónde poner el portal que falta. */
export function fixText({ portal, fix }) {
  if (!fix) return null;
  const { place } = fix;
  if (!fix.works) return `Tienes otro portal demasiado cerca de ${quoted(portal)}: uno nuevo no alcanza para separarlos. Tendrías que mover alguno.`;
  const y = place.y === null ? 'a la misma altura que este' : fix.moved ? `en Y ${place.y} (a la altura de este no cabe)` : `en Y ${place.y}`;
  const breaks = fix.breaks.length ? ` Ojo: con ese, ${list(fix.breaks.map(quoted))} ${fix.breaks.length === 1 ? 'dejaría' : 'dejarían'} de conectar como ahora.` : '';
  return `Para que conecte bien, pon un portal ${inDim[place.dim]} en X ${place.x}, Z ${place.z}, ${y}.${breaks}`;
}

/**
 * Los renglones del panel: primero los problemas. Un par que conecta bien es un solo renglón.
 * @param {Portal[]} portals
 * @returns {PortalRow[]}
 */
export function portalRows(portals) {
  const links = auditPortals(portals);
  const rows = [];
  const inPair = new Set();
  for (const link of links) {
    const { portal, status, exit, sharedWith } = link;
    if (inPair.has(portal.id)) continue;
    const pair = status === 'paired' ? exit.portal : null;
    if (pair) inPair.add(pair.id);
    const notes = [];
    const doubt = doubtText(link);
    if (doubt) notes.push(doubt);
    const shared = pair ? [...sharedWith, ...(links.find((l) => l.portal.id === pair.id)?.sharedWith ?? [])] : sharedWith;
    if (shared.length) notes.push(sharedText(link, shared));
    rows.push({
      id: portal.id,
      tone: status !== 'paired' ? 'bad' : link.sure ? 'ok' : 'maybe',
      link,
      title: pair ? `${markerName(portal)} ↔ ${markerName(pair)}` : markerName(portal),
      text: linkText(link),
      notes,
      fix: fixText(link),
    });
  }
  return rows;
}

/** @param {Portal[]} portals */
export function portalsResult(portals) {
  if (!portals.length) return null;
  const rows = portalRows(portals);
  return { rows, count: portals.length, bad: rows.filter((r) => r.tone === 'bad').length, maybe: rows.filter((r) => r.tone === 'maybe').length };
}

/** Marcador para guardar el portal que falta. */
export function fixMarker({ portal, fix }) {
  const name = markerName(portal);
  const base = /^portal\b/i.test(name) ? name : `Portal de ${name}`;
  const where = DIM_TAG[fix.place.dim];
  return { dim: fix.place.dim, category: 'portal', name: `${base.slice(0, NAME_MAX - where.length)}${where}`, x: fix.place.x, y: fix.place.y, z: fix.place.z };
}

const at = (p, dim) => pointInDim(p, p.dim, dim);

/** Nombre de un portal de la otra dimensión. Los que se guardan desde aquí ya la dicen. */
function farLabel(p) {
  const name = markerName(p);
  return name.endsWith(DIM_TAG[p.dim]) ? name : `${name}${DIM_TAG[p.dim]}`;
}

/** Los problemas se dibujan al final, encima de los que conectan bien. */
const LINE_ORDER = { 'link-ok': 0, 'link-maybe': 1, 'link-bad': 2 };

/**
 * Figuras para ToolLayer.jsx: por cada renglón, de qué portal a cuál se va (y a cuál se vuelve,
 * si está cruzado) y dónde construir el que falta. Los portales de la otra dimensión se dibujan
 * en el punto que les toca en la que se ve.
 * @param {ReturnType<typeof portalsResult>} r
 * @param {Dim} dim
 */
export function portalShapes(r, dim) {
  if (!r || dim === 'end') return [];
  const lines = [];
  const missing = [];
  const points = new Map();
  const far = (p) => {
    if (p.dim !== dim && !points.has(p.id)) {
      points.set(p.id, { kind: 'point', id: `far-${p.id}`, ...at(p, dim), variant: 'far-portal', label: farLabel(p) });
    }
  };
  for (const { id, tone, link } of r.rows) {
    const { portal, exit, back, status, fix } = link;
    far(portal);
    if (exit.portal) {
      far(exit.portal);
      const variant = tone === 'bad' ? 'link-bad' : tone === 'maybe' ? 'link-maybe' : 'link-ok';
      lines.push({ kind: 'line', id: `go-${id}`, from: at(portal, dim), to: at(exit.portal, dim), variant, label: status === 'crossed' ? 'Ida' : null });
      if (status === 'crossed') {
        far(back.portal);
        lines.push({ kind: 'line', id: `back-${id}`, from: at(exit.portal, dim), to: at(back.portal, dim), variant: 'link-bad', label: 'Vuelta' });
      }
    }
    if (fix?.works && fix.place.dim === dim) {
      const { x, z } = fix.place;
      missing.push({ kind: 'point', id: `fix-${id}`, x, z, variant: dim === 'nether' ? 'nether-portal' : 'portal', label: `Falta uno: ${markerName(portal)}` });
    }
  }
  lines.sort((a, b) => LINE_ORDER[a.variant] - LINE_ORDER[b.variant]);
  // El que falta va casi siempre justo donde cae el de la otra dimensión: se dibuja solo ese.
  const free = [...points.values()].filter((p) => !missing.some((m) => m.x === p.x && m.z === p.z));
  return [...lines, ...missing, ...free];
}

/** Lo que muestra "Ver en el mapa": los portales del renglón, en la dimensión del primero. */
export function rowPoints({ link: { portal, exit, back, status } }) {
  const all = [portal, exit.portal, status === 'crossed' ? back.portal : null].filter(Boolean);
  return { dim: portal.dim, points: all.map((p) => at(p, portal.dim)) };
}

/** "2 portales por arreglar", o que todo está bien. */
export function portalsHeadline(r) {
  if (r.bad) return r.bad === 1 ? 'Hay 1 portal por arreglar' : `Hay ${r.bad} portales por arreglar`;
  return r.maybe ? 'Parece que todos conectan bien' : 'Todos conectan bien';
}

/** Resumen corto para el panel de abajo del teléfono. */
export function portalsSummary(r) {
  return r ? `Mis portales: ${portalsHeadline(r).toLowerCase()}` : 'Revisar mis portales: todavía no marcas ninguno';
}
