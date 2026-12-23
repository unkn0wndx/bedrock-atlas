// Con cuál portal se conecta cada portal que ya tienes, en los dos sentidos, y dónde poner el
// que falta. Reglas de Bedrock y sus fuentes en docs/tools.md y el ADR 0018:
//
// - Cruzar convierte X y Z (÷ 8 hacia el Nether, × 8 hacia la superficie). Y no cambia.
// - El juego busca un portal en un cuadrado de PORTAL_SEARCH_RADIUS bloques alrededor de ese
//   punto, a cualquier altura, y elige el más cercano en línea recta contando la altura.
// - Si no hay ninguno, hace uno nuevo cerca de ese punto.
//
// Solo cuentan los portales que le pasas: de uno que no está en la lista no se sabe nada.

import { PORTAL_SEARCH_RADIUS } from './nether.mjs';
import { pointInDim } from './travel.mjs';

/**
 * Alturas (del bloque de abajo, por dentro) donde cabe un portal de tamaño normal sin romper la
 * piedra base del piso ni la del techo del Nether.
 */
const HEIGHTS = Object.freeze({ overworld: [-58, 316], nether: [6, 119] });

/**
 * @typedef {object} Portal
 * @property {string} id
 * @property {'overworld'|'nether'} dim
 * @property {number} x
 * @property {number|null} [y]   null si no se sabe
 * @property {number} z
 * @property {string} [name]
 *
 * @typedef {{ dim: 'overworld'|'nether', x: number, y: number|null, z: number }} Place
 *
 * @typedef {object} PortalExit
 * @property {Place} target          Donde el juego empieza a buscar al cruzar.
 * @property {Portal|null} portal    Por donde sales; null si no hay ninguno cerca y se hace uno nuevo.
 * @property {boolean} sure          false si había varios y falta alguna altura, o si empatan.
 * @property {boolean} tie           Dos o más quedan a la misma distancia.
 *
 * @typedef {'paired'|'crossed'|'no-return'|'alone'} LinkStatus
 *   paired: vas y vuelves por los mismos dos. crossed: al volver sales en otro portal tuyo.
 *   no-return: al volver no hay ninguno cerca y se haría uno nuevo. alone: al ir ya no hay
 *   ninguno cerca.
 *
 * @typedef {object} PortalFix      El portal que falta para que este conecte de ida y vuelta.
 * @property {Place} place           y es null si no se sabe la de este portal.
 * @property {boolean} moved         A la altura de este portal no cabe uno en la otra dimensión:
 *   `place.y` es la más cercana donde sí.
 * @property {boolean} works         Con él, este portal va y vuelve por el nuevo.
 * @property {Portal[]} breaks       Portales que hoy van y vuelven bien y dejarían de hacerlo.
 *
 * @typedef {object} PortalLink
 * @property {Portal} portal
 * @property {LinkStatus} status
 * @property {PortalExit} exit       Por donde sales al cruzarlo.
 * @property {PortalExit|null} back  Por donde sales al volver (null si no hay portal de ida).
 * @property {boolean} sure          false: es lo más probable, no seguro (ver PortalExit).
 * @property {Portal[]} sharedWith   Otros portales que salen por el mismo.
 * @property {PortalFix|null} fix    null si ya va y vuelve bien.
 */

const otherDim = (dim) => (dim === 'nether' ? 'overworld' : 'nether');
const hasY = (p) => Number.isFinite(p.y);

/**
 * Por dónde sales al cruzar un portal.
 * @param {Portal} portal
 * @param {Portal[]} portals  los que hay (el mismo portal puede estar: es de la otra dimensión)
 * @returns {PortalExit}
 */
export function portalExit(portal, portals) {
  const dim = otherDim(portal.dim);
  const at = pointInDim(portal, portal.dim, dim);
  const target = { dim, x: at.x, y: hasY(portal) ? portal.y : null, z: at.z };
  const radius = PORTAL_SEARCH_RADIUS[dim];
  const near = portals.filter((p) => p.dim === dim && Math.abs(p.x - at.x) <= radius && Math.abs(p.z - at.z) <= radius);
  if (!near.length) return { target, portal: null, sure: true, tie: false };

  // Con una altura desconocida no se puede comparar en tres dimensiones: solo en horizontal.
  const useY = hasY(target) && near.every(hasY);
  const far = (p) => Math.hypot(p.x - at.x, p.z - at.z, useY ? p.y - target.y : 0);
  const ranked = near.map((p) => ({ p, d: far(p) })).sort((a, b) => a.d - b.d);
  const tie = ranked.length > 1 && ranked[1].d === ranked[0].d;
  return { target, portal: ranked[0].p, sure: near.length === 1 || (useY && !tie), tie };
}

/** @param {Portal} portal @param {Portal[]} portals */
function linkOf(portal, portals) {
  const exit = portalExit(portal, portals);
  const back = exit.portal ? portalExit(exit.portal, portals) : null;
  let status = /** @type {LinkStatus} */ ('alone');
  if (back) status = !back.portal ? 'no-return' : back.portal.id === portal.id ? 'paired' : 'crossed';
  return { status, exit, back, sure: exit.sure && (back?.sure ?? true) };
}

/**
 * El portal que falta para que `portal` vaya y vuelva bien: justo donde el juego empieza a
 * buscar al cruzarlo. Se prueba con los demás para saber si alcanza y a quién le estorba.
 * @param {Portal} portal
 * @param {Portal[]} portals
 * @param {Portal[]} paired  los que hoy van y vuelven bien
 * @returns {PortalFix}
 */
function planFix(portal, portals, paired) {
  const { target } = portalExit(portal, portals);
  const [low, high] = HEIGHTS[target.dim];
  const y = hasY(target) ? Math.min(Math.max(target.y, low), high) : null;
  const place = { ...target, y };
  const added = { ...place, id: '(nuevo)' };
  const after = [...portals, added];
  const breaks = paired.filter((p) => {
    const before = linkOf(p, portals).exit.portal;
    const now = linkOf(p, after);
    return now.status !== 'paired' || now.exit.portal.id !== before.id;
  });
  const link = linkOf(portal, after);
  return { place, moved: y !== target.y, works: link.status === 'paired' && link.exit.portal.id === added.id, breaks };
}

/** Los que hay que arreglar van primero. */
const ORDER = { crossed: 0, 'no-return': 1, alone: 2, paired: 3 };

/**
 * Revisa todos los portales. Los que no son de la superficie ni del Nether se ignoran.
 * @param {Portal[]} portals
 * @returns {PortalLink[]}  primero los que tienen un problema; en cada grupo, en el orden recibido
 */
export function auditPortals(portals) {
  const list = portals.filter((p) => p.dim === 'overworld' || p.dim === 'nether');
  const links = list.map((portal) => ({ portal, ...linkOf(portal, list) }));
  const paired = links.filter((l) => l.status === 'paired').map((l) => l.portal);
  return links
    .map((l) => ({
      ...l,
      sharedWith: l.exit.portal ? links.filter((o) => o !== l && o.exit.portal?.id === l.exit.portal.id).map((o) => o.portal) : [],
      fix: l.status === 'paired' ? null : planFix(l.portal, list, paired),
    }))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
}
