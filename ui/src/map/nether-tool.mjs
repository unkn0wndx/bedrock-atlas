// "Atajo por el Nether" en el mapa: el plan de core/tools/nether.mjs con los
// portales que ya conoces, lo que se dibuja en cada dimensión, los portales que se pueden
// guardar como marcadores y los textos. Funciones puras (nether-tool.test.mjs).
// El cálculo del viaje no cambia: es planNetherShortcut (docs/tools.md).
//
// Los cuatro portales del viaje, en el orden en que los cruzas:
//   origin   superficie, en `from`     tu portal de salida
//   entry    Nether, en netherFrom     donde apareces al entrar
//   exit     Nether, en netherTo       el que construyes para volver a salir
//   arrival  superficie, en arrival    por donde sales, cerca de `to`
// Un portal que ya conoces (un marcador de categoría portal) a PORTAL_PLACEMENT_RADIUS
// bloques o menos de uno de estos, en la misma dimensión, se toma como ese mismo portal: si
// el juego no encuentra portal, crea uno a esa distancia como mucho. Ese no se vuelve a
// guardar ni a construir, y no cuenta para los avisos de "el juego puede mandarte a otro
// portal": los avisos son por portales que no son de este viaje. La excepción es el de salida
// en un viaje tan corto que queda cerca de por donde sales, mientras no tengas ahí un portal:
// el juego puede mandarte de vuelta a él.

import { PORTAL_PLACEMENT_RADIUS, auditPortals, distance, planNetherShortcut, toNether } from '../../../core/tools/index.mjs';
import { formatBlocks } from './measure.mjs';
import { t, tn } from '../../../core/i18n/index.mjs';

/** @typedef {import('../../../core/tools/nether.mjs').NetherShortcut} NetherShortcut */
/** @typedef {import('../../../core/tools/nether.mjs').KnownPortal} KnownPortal */
/** @typedef {{ x: number, z: number }} Point */
/** @typedef {'origin'|'entry'|'exit'|'arrival'} PortalRole */
/** @typedef {{ role: PortalRole, dim: 'overworld'|'nether', side: 'from'|'to', x: number, z: number }} PlannedPortal */

export const PORTAL_ROLES = Object.freeze([
  { role: 'origin', dim: 'overworld', side: 'from' },
  { role: 'entry', dim: 'nether', side: 'from' },
  { role: 'exit', dim: 'nether', side: 'to' },
  { role: 'arrival', dim: 'overworld', side: 'to' },
]);

/**
 * Dónde va cada uno de los cuatro portales.
 * @param {NetherShortcut} plan
 * @param {Point} from
 * @returns {PlannedPortal[]}
 */
export function plannedPortals(plan, from) {
  const at = { origin: from, entry: plan.netherFrom, exit: plan.netherTo, arrival: plan.arrival };
  return PORTAL_ROLES.map((r) => ({ ...r, x: at[r.role].x, z: at[r.role].z }));
}

/**
 * Portal conocido más cercano a cada portal del plan, si está en la misma dimensión y a
 * `radius` bloques o menos.
 * @param {PlannedPortal[]} planned
 * @param {KnownPortal[]} known
 * @returns {Partial<Record<PortalRole, KnownPortal & { distance: number }>>}
 */
export function matchPortals(planned, known, radius = PORTAL_PLACEMENT_RADIUS) {
  const out = {};
  for (const p of planned) {
    let best = null;
    for (const k of known) {
      if ((k.dim ?? 'overworld') !== p.dim) continue;
      const d = distance(p, k);
      if (d <= radius && (!best || d < best.d)) best = { k, d };
    }
    if (best) out[p.role] = { ...best.k, distance: Math.round(best.d) };
  }
  return out;
}

const portalKey = (p) => p.id ?? `${p.dim ?? 'overworld'}|${p.x}|${p.z}`;

/**
 * Los portales que ya tienes y que quedarían cruzados con los que faltan por construir: vas por uno
 * y al volver sales en otro. Los que ya lo estaban y no son de este viaje no se cuentan.
 * @param {PlannedPortal[]} planned
 * @param {ReturnType<typeof matchPortals>} matches
 * @param {KnownPortal[]} known
 */
function crossedPortals(planned, matches, known) {
  const before = known.map((p) => ({ ...p, id: portalKey(p), dim: p.dim ?? 'overworld', known: p }));
  const added = planned.filter((p) => !matches[p.role]).map((p) => ({ id: `(${p.role})`, dim: p.dim, x: p.x, y: null, z: p.z }));
  const crossedIn = (portals) => auditPortals(portals).filter((l) => l.status === 'crossed' && l.portal.known);
  const already = new Set(crossedIn(before).map((l) => l.portal.id));
  const trip = new Set(Object.values(matches).map(portalKey));
  return crossedIn([...before, ...added]).filter((l) => trip.has(l.portal.id) || !already.has(l.portal.id)).map((l) => l.portal.known);
}

/**
 * El plan con tus portales. Los que ya son uno de los del viaje no generan avisos (el de
 * salida, solo si ya tienes el de llegada); los demás sí, como en planNetherShortcut.
 * @param {Point} from
 * @param {Point} to
 * @param {KnownPortal[]} [knownPortals]
 * @returns {{ plan: NetherShortcut, planned: PlannedPortal[], matches: ReturnType<typeof matchPortals>, crossed: KnownPortal[] }}
 */
export function planShortcut(from, to, knownPortals = []) {
  const base = planNetherShortcut(from, to);
  const matches = matchPortals(plannedPortals(base, from), knownPortals);
  const own = [matches.entry, matches.exit, matches.arrival, matches.arrival ? matches.origin : null];
  const same = new Set(own.filter(Boolean).map(portalKey));
  const plan = planNetherShortcut(from, to, { knownPortals: knownPortals.filter((p) => !same.has(portalKey(p))) });
  const planned = plannedPortals(plan, from);
  return { plan, planned, matches, crossed: crossedPortals(planned, matches, knownPortals) };
}

/**
 * El plan de la herramienta abierta, o null si le falta un punto.
 * @param {{ from: Point|null, to: Point|null }|null} tool
 * @param {KnownPortal[]} [knownPortals]
 */
export function netherToolPlan(tool, knownPortals = []) {
  if (!tool?.from || !tool?.to) return null;
  return planShortcut(tool.from, tool.to, knownPortals);
}

/** "Portal de Base". Si el lugar ya se llama portal ("Portail", en francés), se queda igual. */
export const portalOf = (place) => (/^(portal|portail)\b/i.test(place) ? place : t('Portal de {place}', { place }));

/** Nombre del marcador de un portal: el del lugar de su lado del viaje, si se sabe. */
export function portalName(side, names = {}) {
  const place = (side === 'from' ? names.fromName : names.toName)?.trim();
  if (!place) return side === 'from' ? t('Portal de salida') : t('Portal de llegada');
  return portalOf(place).slice(0, 100);
}

/**
 * Marcadores para "Guardar los portales": los portales del plan que todavía no
 * tienes. Categoría portal, sin Y (el juego decide la altura).
 * @param {PlannedPortal[]} planned
 * @param {ReturnType<typeof matchPortals>} matches
 * @param {{ fromName?: string|null, toName?: string|null }} [names]
 */
export function portalMarkersToSave(planned, matches, names = {}) {
  return planned
    .filter((p) => !matches[p.role])
    .map((p) => ({ dim: p.dim, category: 'portal', name: portalName(p.side, names), x: p.x, y: null, z: p.z }));
}

/** Lo que dice el panel junto al botón de guardar (sin botón, si ya los tienes). */
export function portalSaveHint(toSave) {
  if (!toSave.length) return t('Ya tienes los portales de este viaje en tus marcadores.');
  const nether = toSave.filter((m) => m.dim === 'nether').length;
  const surface = toSave.length - nether;
  if (!nether) return tn(surface, 'Se guarda {n} marcador: {n} en la superficie.', 'Se guardan {n} marcadores: {n} en la superficie.');
  if (!surface) return tn(nether, 'Se guarda {n} marcador: {n} en el Nether.', 'Se guardan {n} marcadores: {n} en el Nether.');
  return t('Se guardan {count} marcadores: {surface} en la superficie y {nether} en el Nether.', { count: toSave.length, surface, nether });
}

/** Aviso después de guardar. */
export function portalsSavedNotice(count) {
  if (!count) return t('Ya tenías estos portales en tus marcadores');
  return tn(count, 'Se guardó {n} portal en tus marcadores', 'Se guardaron {n} portales en tus marcadores');
}

/** Aviso después de deshacer lo guardado. */
export function portalsRemovedNotice(count) {
  return tn(count, 'Se quitó {n} portal de tus marcadores', 'Se quitaron {n} portales de tus marcadores');
}

/** Aviso si algo falló a la mitad: los que sí se guardaron se quedan. */
export function portalsPartlySavedNotice(count) {
  return tn(count, 'Se guardó {n} portal en tus marcadores. Los demás no', 'Se guardaron {n} portales en tus marcadores. Los demás no');
}

/**
 * Texto para "Copiar coordenadas": los dos portales con sus coordenadas en cada dimensión.
 * @param {PlannedPortal[]} planned
 */
export function netherCopyText(planned) {
  const at = Object.fromEntries(planned.map((p) => [p.role, p]));
  const c = (p) => `X ${p.x}, Z ${p.z}`;
  return [
    t('Portal de salida: superficie {origin} · Nether {entry}', { origin: c(at.origin), entry: c(at.entry) }),
    t('Portal de llegada: Nether {exit} · superficie {arrival}', { exit: c(at.exit), arrival: c(at.arrival) }),
  ].join('\n');
}

/**
 * Los puntos que ya tiene el atajo, en bloques de la dimensión que se ve: lo que el mapa debe
 * mostrar cuando se escriben a mano.
 * @param {{ from: Point|null, to: Point|null }|null} tool
 * @param {'overworld'|'nether'|'end'} dim
 * @returns {Point[]}
 */
export function netherViewPoints(tool, dim) {
  if (!tool || dim === 'end') return [];
  return [tool.from, tool.to].filter(Boolean).map((p) => (dim === 'nether' ? toNether(p) : p));
}

/**
 * Figuras para ToolLayer.jsx en la dimensión que se ve (bloques de esa dimensión).
 * En la superficie: la ruta directa punteada, de dónde sales, a dónde vas y por dónde sales
 * del portal nuevo. En el Nether: dónde apareces, dónde construyes el portal y el camino.
 * @param {{ from: Point|null, to: Point|null }|null} tool
 * @param {NetherShortcut|null} plan
 * @param {'overworld'|'nether'|'end'} dim
 */
export function netherShapes(tool, plan, dim) {
  if (!tool) return [];
  const shapes = [];
  if (dim === 'overworld') {
    if (tool.from && tool.to) {
      shapes.push({ kind: 'line', id: 'surface', from: tool.from, to: tool.to, variant: 'surface', label: plan ? formatBlocks(plan.overworldDistance) : null });
    }
    if (tool.from) shapes.push({ kind: 'point', id: 'from', x: tool.from.x, z: tool.from.z, variant: 'portal', label: t('Desde') });
    if (tool.to) shapes.push({ kind: 'point', id: 'to', x: tool.to.x, z: tool.to.z, variant: 'target', label: t('Hasta') });
    if (plan) shapes.push({ kind: 'point', id: 'arrival', x: plan.arrival.x, z: plan.arrival.z, variant: 'portal', label: t('Sales aquí') });
  } else if (dim === 'nether') {
    const a = tool.from ? toNether(tool.from) : null;
    const b = tool.to ? toNether(tool.to) : null;
    if (a && b) shapes.push({ kind: 'line', id: 'nether', from: a, to: b, variant: 'nether', label: plan ? formatBlocks(plan.netherDistance) : null });
    if (a) shapes.push({ kind: 'point', id: 'entry', x: a.x, z: a.z, variant: 'nether-portal', label: t('Apareces aquí') });
    if (b) shapes.push({ kind: 'point', id: 'exit', x: b.x, z: b.z, variant: 'nether-portal', label: t('Construye aquí') });
  }
  return shapes;
}

/** Resumen corto para el panel de abajo del teléfono. */
export function netherSummary(tool, plan) {
  if (plan) {
    return plan.saved > 0
      ? t('Atajo por el Nether: te ahorras {saved}', { saved: formatBlocks(plan.saved) })
      : t('Atajo por el Nether: {distance} por el Nether', { distance: formatBlocks(plan.netherDistance) });
  }
  if (tool?.waiting === 'from') return t('Atajo por el Nether: toca o escribe la salida');
  if (tool?.waiting === 'to') return t('Atajo por el Nether: toca o escribe el destino');
  return t('Atajo por el Nether: elige los dos puntos');
}
