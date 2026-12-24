// "Revisar mis portales" en el mapa: qué marcadores cuentan como portales, los renglones del
// panel (uno por par, o uno por portal con un problema), lo que se dibuja y los textos.
// Funciones puras (portals-tool.test.mjs). Con cuál conecta cada uno lo dice auditPortals
// (core/tools/portal-links.mjs).

import { auditPortals, pointInDim } from '../../../core/tools/index.mjs';
import { markerName } from './tool-text.js';
import { portalOf } from './nether-tool.mjs';
import { NAME_MAX } from './text-limits.mjs';
import { compareText, listAnd, t, tn } from '../../../core/i18n/index.mjs';

/** "Base (Nether)": un portal con su dimensión. */
const withDim = (name, dim) => (dim === 'nether' ? t('{name} (Nether)', { name }) : t('{name} (superficie)', { name }));
/** Solo lo que withDim le agrega al nombre. */
const dimTag = (dim) => withDim('', dim);
/** "Base (Nether, X 10, Z 20)": para dos que se llaman igual en la misma dimensión. */
const withPlace = (name, { dim, x, z }) => (dim === 'nether' ? t('{name} (Nether, X {x}, Z {z})', { name, x, z }) : t('{name} (superficie, X {x}, Z {z})', { name, x, z }));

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

/** Cómo se le dice a un portal: su nombre y, si otro se llama igual, también dónde está. */
export const nameOf = (p) => p.label ?? markerName(p);

/** Les pone `label` a los que se llaman igual que otro. */
function tellApart(portals) {
  return portals.map((p) => {
    const name = markerName(p);
    const same = portals.filter((o) => o !== p && markerName(o) === name);
    if (!same.length) return p;
    return { ...p, label: same.some((o) => o.dim === p.dim) ? withPlace(name, p) : withDim(name, p.dim) };
  });
}

/**
 * Los marcadores que son portales y están en la superficie o el Nether. Siempre en el mismo
 * orden (superficie primero, por nombre): la lista no debe cambiar de lugar al pasar a otra
 * dimensión, que es cuando la app reordena los marcadores.
 */
export function portalsOf(worldMarkers) {
  const portals = worldMarkers
    .filter((m) => m.category === 'portal' && (m.dim === 'overworld' || m.dim === 'nether'))
    .map((m) => ({ id: m.id, name: m.name, dim: m.dim, x: m.x, y: Number.isFinite(m.y) ? m.y : null, z: m.z }))
    .sort((a, b) => Number(a.dim === 'nether') - Number(b.dim === 'nether') || compareText(markerName(a), markerName(b)) || (a.id < b.id ? -1 : 1));
  return tellApart(portals);
}

const quoted = (p) => `«${nameOf(p)}»`;
const quotedList = (portals) => listAnd(portals.map(quoted));

/** Qué pasa al cruzar un portal, ida y vuelta. */
export function linkText({ portal, status, exit, back, sure }) {
  const out = quoted(exit.portal ?? portal);
  switch (status) {
    case 'paired':
      return sure ? t('Conectan de ida y vuelta.') : t('Lo más probable es que conecten de ida y vuelta.');
    case 'crossed': {
      const portals = { out, back: quoted(back.portal) };
      return sure
        ? t('Está cruzado: sales en {out}, pero al volver apareces en {back}.', portals)
        : t('Está cruzado: lo más probable es que salgas en {out}, pero al volver apareces en {back}.', portals);
    }
    case 'no-return':
      return sure
        ? t('Sales en {out}, pero al volver no hay ningún portal tuyo cerca: el juego haría uno nuevo.', { out })
        : t('Lo más probable es que salgas en {out}, pero al volver no hay ningún portal tuyo cerca: el juego haría uno nuevo.', { out });
    default: {
      const { x, z, dim } = exit.target;
      return dim === 'nether'
        ? t('No tiene pareja: no marcaste ningún portal cerca de X {x}, Z {z} en el Nether. Al cruzarlo, el juego haría uno nuevo.', { x, z })
        : t('No tiene pareja: no marcaste ningún portal cerca de X {x}, Z {z} en la superficie. Al cruzarlo, el juego haría uno nuevo.', { x, z });
    }
  }
}

/** Por qué no es seguro: empatan o falta la altura de alguno. */
function doubtText({ portal, exit, back, sure }) {
  if (sure) return null;
  if (exit.tie || back?.tie) return t('Hay dos portales a la misma distancia: no se sabe cuál elige el juego.');
  const known = [portal, exit.portal, back?.portal].filter(Boolean);
  const without = [...new Map(known.filter((p) => !Number.isFinite(p.y)).map((p) => [p.id, p])).values()];
  return without.length
    ? t('Hay varios portales cerca y la altura cuenta: escribe la Y de {list} en su marcador para saberlo.', { list: quotedList(without) })
    : t('Hay varios portales cerca y la altura cuenta: escribe la Y en su marcador para saberlo.');
}

/** Los otros portales que salen por el mismo lado. */
function sharedText({ status }, shared) {
  const list = quotedList(shared);
  return status === 'paired'
    ? tn(shared.length, '{list} también sale por uno de estos dos.', '{list} también salen por uno de estos dos.', { list })
    : tn(shared.length, '{list} también sale por ahí.', '{list} también salen por ahí.', { list });
}

/** "Pon un portal en…", según la dimensión y lo que se sabe de la altura. */
function placeText({ x, y, z, dim }, moved) {
  if (dim === 'nether') {
    if (y === null) return t('Para que conecte bien, pon un portal en el Nether en X {x}, Z {z}, a la misma altura que este.', { x, z });
    return moved
      ? t('Para que conecte bien, pon un portal en el Nether en X {x}, Z {z}, en Y {y} (a la altura de este no cabe).', { x, y, z })
      : t('Para que conecte bien, pon un portal en el Nether en X {x}, Z {z}, en Y {y}.', { x, y, z });
  }
  if (y === null) return t('Para que conecte bien, pon un portal en la superficie en X {x}, Z {z}, a la misma altura que este.', { x, z });
  return moved
    ? t('Para que conecte bien, pon un portal en la superficie en X {x}, Z {z}, en Y {y} (a la altura de este no cabe).', { x, y, z })
    : t('Para que conecte bien, pon un portal en la superficie en X {x}, Z {z}, en Y {y}.', { x, y, z });
}

/** Dónde poner el portal que falta. */
export function fixText({ portal, fix }) {
  if (!fix) return null;
  if (!fix.works) return t('Tienes otro portal demasiado cerca de {portal}: uno nuevo no alcanza para separarlos. Tendrías que mover alguno.', { portal: quoted(portal) });
  const where = placeText(fix.place, fix.moved);
  if (!fix.breaks.length) return where;
  const warning = tn(fix.breaks.length, 'Ojo: con ese, {list} dejaría de conectar como ahora.', 'Ojo: con ese, {list} dejarían de conectar como ahora.', { list: quotedList(fix.breaks) });
  return `${where} ${warning}`;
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
      title: pair ? `${nameOf(portal)} ↔ ${nameOf(pair)}` : nameOf(portal),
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
  const { dim, x, y, z } = fix.place;
  const name = portalOf(markerName(portal)).slice(0, NAME_MAX - dimTag(dim).length);
  return { dim, category: 'portal', name: withDim(name, dim), x, y, z };
}

const at = (p, dim) => pointInDim(p, p.dim, dim);

/** Nombre de un portal de la otra dimensión. Los que se guardan desde aquí ya la dicen. */
function farLabel(p) {
  if (p.label) return p.label;
  const name = markerName(p);
  return name.endsWith(dimTag(p.dim)) ? name : withDim(name, p.dim);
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
      lines.push({ kind: 'line', id: `go-${id}`, from: at(portal, dim), to: at(exit.portal, dim), variant, label: status === 'crossed' ? t('Ida') : null });
      if (status === 'crossed') {
        far(back.portal);
        lines.push({ kind: 'line', id: `back-${id}`, from: at(exit.portal, dim), to: at(back.portal, dim), variant: 'link-bad', label: t('Vuelta') });
      }
    }
    if (fix?.works && fix.place.dim === dim) {
      const { x, z } = fix.place;
      missing.push({ kind: 'point', id: `fix-${id}`, x, z, variant: dim === 'nether' ? 'nether-portal' : 'portal', label: t('Falta uno: {portal}', { portal: nameOf(portal) }) });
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
  if (r.bad) return tn(r.bad, 'Hay {n} portal por arreglar', 'Hay {n} portales por arreglar');
  return r.maybe ? t('Parece que todos conectan bien') : t('Todos conectan bien');
}

/** Resumen corto para el panel de abajo del teléfono. */
export function portalsSummary(r) {
  if (!r) return t('Revisar mis portales: todavía no marcas ninguno');
  if (r.bad) return tn(r.bad, 'Mis portales: hay {n} portal por arreglar', 'Mis portales: hay {n} portales por arreglar');
  return r.maybe ? t('Mis portales: parece que todos conectan bien') : t('Mis portales: todos conectan bien');
}
