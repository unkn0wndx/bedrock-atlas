// "Marcar varias": las estructuras que vas eligiendo en el mapa y lo que cambia al ponerles un estado de
// una vez. Funciones puras (pick-tool.test.mjs); el recuadro es PickBox.jsx, su panel,
// screens/map/PickToolPanel.jsx, y cómo se ve una elegida, pick-mark.mjs.
//
// - Lo elegido se queda aunque muevas el mapa, cambies los filtros o pases a otra dimensión: el panel
//   dice cuántas no se ven y cuántas tienes en otra. Solo se cambian las de la dimensión que se ve.
// - De cada una se guarda cuál es, no su estado: ese sale siempre de tus marcas de ahora.
// - Lo que suelta varias a la vez deja las de antes en `past`, para volver a elegirlas.
// - Corregir dónde está no se hace en grupo: cada una necesita las coordenadas de su lugar.

import { MAX_ROUTE_STOPS } from '../../../core/tools/route.mjs';
import { formatNumber, perLanguage, t, tn } from '../../../core/i18n/index.mjs';
import { markKey, toItem } from './marks.mjs';
import { groupSummary } from './pin-layout.mjs';
import { DIM_LABELS, STATUS_INFO, itemName, statusChoices } from './structure-types.mjs';
import { countByType } from './type-filter.mjs';
import { inRect } from './view.mjs';

/** Cuántas se pueden elegir. Más, y ya no se sabe qué se está cambiando. */
export const PICK_MAX = 1000;

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {import('./marks.mjs').StructureItem} StructureItem
 * @typedef {StructureItem & { dim: Dim }} DimItem
 * @typedef {{ key: string, type: string, predX: number, predZ: number, ship?: true, mob?: 'zombie'|'skeleton'|'spider', onlyMark?: true }} Pick
 *   onlyMark: existe porque la marcaste (la agregaste tú, o es huérfana): si su marca se borra, ya no está
 * @typedef {{ id: 'pick', dim: Dim, picked: Pick[], elsewhere: Partial<Record<Dim, Pick[]>>, drag: 'move'|'box',
 *   past: Pick[]|null, note: { kind: 'full'|'dropped', n: number }|null, waiting: null }} PickTool
 *   drag: qué hace arrastrar en el mapa. past: las de antes de soltar varias. note: lo que hay que decir del último cambio
 */

const isPick = (tool) => tool?.id === 'pick';
const keysOf = (list) => new Set(list.map((p) => p.key));

/** @param {StructureItem} item @returns {Pick} */
const pickOf = ({ key, type, predX, predZ, ship, mob, added, orphan }) => ({ key, type, predX, predZ, ...(ship ? { ship } : {}), ...(mob ? { mob } : {}), ...(added || orphan ? { onlyMark: true } : {}) });

/** @param {Dim} dim @returns {PickTool} */
export const startPick = (dim) => ({ id: 'pick', dim, picked: [], elsewhere: {}, drag: 'move', past: null, note: null, waiting: null });

/** Lo de antes de un cambio que soltó varias; una sola se vuelve a tocar. */
function changed(tool, picked, note = null) {
  const dropped = tool.picked.length - picked.length;
  return { ...tool, picked, past: null, note, ...(dropped > 1 ? { past: tool.picked, note: { kind: 'dropped', n: dropped } } : {}) };
}

/** Las más cercanas primero: si no caben todas, se quedan las del centro. */
function nearestFirst(items, from) {
  if (!from) return items;
  const away = (it) => (it.x - from.x) ** 2 + (it.z - from.z) ** 2;
  return [...items].sort((a, b) => away(a) - away(b));
}

/**
 * Elige varias, hasta donde quepan.
 * @template {PickTool|object|null} T
 * @param {T} tool
 * @param {StructureItem[]} items
 * @param {{ x: number, z: number }|null} [center]  de lo que se ve
 * @returns {T}
 */
export function addPicks(tool, items, center = null) {
  if (!isPick(tool)) return tool;
  const has = keysOf(tool.picked);
  const fresh = items.filter((it) => !has.has(it.key));
  if (!fresh.length) return tool;
  const room = Math.max(0, PICK_MAX - tool.picked.length);
  const left = fresh.length - room;
  const fit = left > 0 ? nearestFirst(fresh, center).slice(0, room) : fresh;
  return { ...tool, picked: [...tool.picked, ...fit.map(pickOf)], past: null, note: left > 0 ? { kind: 'full', n: left } : null };
}

/** Suelta las que digas. */
export function dropPicks(tool, items) {
  if (!isPick(tool)) return tool;
  const out = keysOf(items);
  const picked = tool.picked.filter((p) => !out.has(p.key));
  return picked.length === tool.picked.length ? tool : changed(tool, picked);
}

/** ¿Están todas? Entonces tocarlas o encerrarlas las suelta. */
const allPicked = (has, items) => items.length > 0 && items.every((it) => has.has(it.key));

/**
 * Tocar un pin, o uno con número: elige sus estructuras o, si ya estaban todas, las suelta. Lo mismo
 * hace un recuadro, así que con un solo gesto se agregan y se quitan.
 */
export function togglePicks(tool, items, center = null) {
  if (!isPick(tool)) return tool;
  return allPicked(keysOf(tool.picked), items) ? dropPicks(tool, items) : addPicks(tool, items, center);
}

/** Suelta todas. */
export const clearPicks = (tool) => (isPick(tool) && tool.picked.length ? changed(tool, []) : tool);

/** Suelta las de un tipo. */
export const dropType = (tool, type) => dropPicks(tool, isPick(tool) ? tool.picked.filter((p) => p.type === type) : []);

/** Regresa a las que había antes de soltar varias. */
export const restorePicks = (tool) => (isPick(tool) && tool.past ? { ...tool, picked: tool.past, past: null, note: null } : tool);

/**
 * Las que ya quedaron marcadas se sueltan: si siguieran elegidas, el siguiente estado también se les
 * pondría. También si pasaste a otra dimensión mientras se guardaban.
 * @param {PickTool|null} tool
 * @param {DimItem[]} items
 */
export function dropMarked(tool, items) {
  if (!isPick(tool) || !items.length) return tool;
  const out = keysOf(items);
  const keep = (list) => list.filter((p) => !out.has(p.key));
  const { dim } = items[0];
  if (dim === tool.dim) return { ...tool, picked: keep(tool.picked), past: null, note: null };
  const { [dim]: there = [], ...others } = tool.elsewhere;
  const left = keep(there);
  return { ...tool, elsewhere: left.length ? { ...others, [dim]: left } : others };
}

/** Al deshacer un estado, esas vuelven a quedar elegidas, si no te has puesto a elegir otras. */
export const pickAgain = (tool, items) => (isPick(tool) && !tool.picked.length && tool.dim === items[0]?.dim ? { ...tool, picked: items.map(pickOf), past: null, note: null } : tool);

/** De las que se ven, elige las que no estaban y suelta las demás. Las que no se ven se quedan como están. */
export function invertPicks(tool, seen, center = null) {
  if (!isPick(tool) || !seen.length) return tool;
  const has = keysOf(tool.picked);
  const out = keysOf(seen);
  const base = { ...tool, picked: tool.picked.filter((p) => !out.has(p.key)), past: null, note: null };
  return addPicks(base, seen.filter((it) => !has.has(it.key)), center);
}

/**
 * "Solo sin revisar": quita de las elegidas lo que ya revisaste y agrega lo que se ve sin revisar.
 * @param {PickTool|null} tool
 * @param {DimItem[]} items  las elegidas, con su estado (pickResult)
 */
export function onlyUncheckedPicks(tool, items, seen, center = null) {
  if (!isPick(tool)) return tool;
  const fresh = (list) => list.filter((it) => it.status === 'unchecked');
  const keep = keysOf(fresh(items));
  const picked = tool.picked.filter((p) => keep.has(p.key));
  const n = tool.picked.length - picked.length;
  const next = addPicks({ ...tool, picked, past: null, note: null }, fresh(seen), center);
  return n ? { ...next, past: tool.picked, note: next.note ?? { kind: 'dropped', n } } : next;
}

/** Al pasar a otra dimensión lo elegido se guarda, y al volver sigue ahí. */
export function pickInDim(tool, dim) {
  if (!isPick(tool) || tool.dim === dim) return tool;
  const { [dim]: here = [], ...others } = tool.elsewhere;
  const elsewhere = tool.picked.length ? { ...others, [tool.dim]: tool.picked } : others;
  return { ...tool, dim, picked: here, elsewhere, past: null, note: null };
}

/** Arrastrar en el mapa: moverlo o encerrar estructuras. */
export const setDrag = (tool, drag) => (isPick(tool) ? { ...tool, drag } : tool);

// --- Lo que lleva --------------------------------------------------------------------------

/**
 * @typedef {{ items: DimItem[], types: { type: string, label: string, count: number }[],
 *   statuses: { key: string, label: string, count: number }[], elsewhere: { dim: Dim, label: string, count: number }[] }} PickResult
 */

/**
 * Las elegidas como están ahora, y cuántas hay de cada tipo y de cada estado. Null si no hay ninguna, ni
 * en otra dimensión.
 * @param {PickTool} tool
 * @param {{ marks: Map<string, any>, orphanKeys: Set<string> }} ctx
 * @returns {PickResult|null}
 */
export function pickResult(tool, { marks, orphanKeys }) {
  if (!tool.picked.length && !Object.keys(tool.elsewhere).length) return null;
  const items = [];
  for (const p of tool.picked) {
    const mark = marks.get(p.key) ?? null;
    if (p.onlyMark && !mark) continue;
    items.push({ ...toItem(p.type, p.predX, p.predZ, mark, orphanKeys.has(markKey(p.type, p.predX, p.predZ))), ...(p.ship ? { ship: p.ship } : {}), ...(p.mob ? { mob: p.mob } : {}), dim: tool.dim });
  }
  return {
    items,
    types: countByType(items),
    statuses: STATUS_INFO().map((s) => ({ ...s, count: items.filter((it) => it.status === s.key).length })).filter((s) => s.count),
    elsewhere: Object.entries(tool.elsewhere).map(([dim, list]) => ({ dim: /** @type {Dim} */ (dim), label: DIM_LABELS()[dim], count: list.length })),
  };
}

/** Lo que muestra el panel sin ninguna elegida. @type {PickResult} */
export const NO_PICKS = Object.freeze({ items: [], types: [], statuses: [], elsewhere: [] });

/** Las llaves de las elegidas, para dibujarlas en el mapa. */
export const pickedKeys = (tool) => keysOf(isPick(tool) ? tool.picked : []);

/**
 * Lo que de verdad se ve del mapa: con el panel de abajo a media pantalla, lo de atrás no.
 * @param {StructureItem[]} items  las que pasan los filtros
 * @param {import('./view.mjs').Rect|null} rect
 * @param {number} covered  parte del alto que tapa el panel, de 0 a 1
 */
export function seenItems(items, rect, covered = 0) {
  const area = seenRect(rect, covered);
  return area ? items.filter((it) => inRect(area, it.x, it.z)) : [];
}

export const seenRect = (rect, covered = 0) => rect && { ...rect, z1: rect.z1 - (rect.z1 - rect.z0) * covered };

/**
 * De las elegidas, cuántas no tienes a la vista y por qué: `away`, fuera de lo que se ve; `far`, son de
 * un tipo que solo se dibuja más de cerca; `off`, apagadas en los filtros. Se van a cambiar igual, así
 * que el panel lo dice.
 * @param {DimItem[]} items
 * @param {StructureItem[]} seen  de seenItems
 * @param {import('./view.mjs').Rect|null} rect  de seenRect
 * @param {Set<string>|string[]} [farTypes]  los que no se dibujan a esta distancia
 */
export function pickSight(items, seen, rect, farTypes = []) {
  const keys = keysOf(seen);
  const far = new Set(farTypes);
  const sight = { away: 0, far: 0, off: 0, unseen: items.filter((it) => !keys.has(it.key)) };
  for (const it of sight.unseen) {
    if (!rect || !inRect(rect, it.x, it.z)) sight.away++;
    else if (far.has(it.type) && !it.mark) sight.far++;
    else sight.off++;
  }
  return sight;
}

/** De lo que se ve, lo que falta por elegir: cuántas de cada tipo. */
export function pickOffers(tool, seen) {
  const has = pickedKeys(tool);
  return countByType(seen.filter((it) => !has.has(it.key)));
}

// --- Ponerles un estado --------------------------------------------------------------------

/**
 * Lo que cambia al poner un estado.
 * @param {DimItem[]} items
 * @param {string} status
 * @returns {{ change: DimItem[], same: number, skipped: number }}
 *   same: ya estaban así. skipped: no les va ese estado (una que agregaste tú no puede ser "No existe")
 */
export function planStatus(items, status) {
  const allowed = items.filter((it) => status === it.status || statusChoices(it).some((s) => s.key === status));
  const change = allowed.filter((it) => it.status !== status);
  return { change, same: allowed.length - change.length, skipped: items.length - allowed.length };
}

/** Los estados que se ponen en grupo, con cuántas cambiarían. */
export const pickStatuses = (items) =>
  STATUS_INFO().map((s) => ({ ...s, change: planStatus(items, s.key).change.length }));

/** Lo que dice el aviso después de cambiarlas. */
const DONE = perLanguage(() => ({
  unchecked: (n) => tn(n, '{n} estructura regresó a «Sin revisar»', '{n} estructuras regresaron a «Sin revisar»', { n: formatNumber(n) }),
  found: (n) => tn(n, '{n} estructura encontrada', '{n} estructuras encontradas', { n: formatNumber(n) }),
  completed: (n) => tn(n, '{n} estructura completada', '{n} estructuras completadas', { n: formatNumber(n) }),
  missing: (n) => tn(n, '{n} estructura marcada como «No existe»', '{n} estructuras marcadas como «No existe»', { n: formatNumber(n) }),
  hidden: (n) => tn(n, '{n} estructura oculta', '{n} estructuras ocultas', { n: formatNumber(n) }),
}));

/**
 * @param {string} status
 * @param {number} n  las que cambiaron
 * @param {boolean} gone  ya no se ven: "Oculto" está apagado en Filtros
 */
export function pickDoneText(status, n, gone = false) {
  if (status === 'hidden' && gone) return tn(n, '{n} estructura ya no se ve en el mapa. Para verla, prende «Oculto» en Filtros.', '{n} estructuras ya no se ven en el mapa. Para verlas, prende «Oculto» en Filtros.', { n: formatNumber(n) });
  return DONE()[status](n);
}

export const pickUndoneText = (n) => tn(n, '{n} estructura quedó como estaba', '{n} estructuras quedaron como estaban', { n: formatNumber(n) });

// --- Llevárselas a otro lado -----------------------------------------------------------------

/**
 * Las que caben en la ruta que ya tienes.
 * @param {DimItem[]} items
 * @param {{ type?: string|null, x: number, z: number }[]} [stops]  las que ya están en ella
 * @returns {{ stops: import('./map-tools.mjs').NewStop[], left: number }}  left: las que no caben
 */
export function pickRouteStops(items, stops = []) {
  const inRoute = new Set(stops.map((s) => `${s.x}|${s.z}`));
  const fresh = items.filter((it) => !inRoute.has(`${it.x}|${it.z}`));
  const room = Math.max(0, MAX_ROUTE_STOPS - stops.length);
  return { stops: fresh.slice(0, room).map(({ x, z, type, status }) => ({ x, z, type, status })), left: Math.max(0, fresh.length - room) };
}

/** Un renglón por estructura, como los lee «Pegar una lista». */
export const pickCopyText = (items) => items.map((it) => `${itemName(it)}: ${it.x}, ${it.mark?.realY != null ? `${it.mark.realY}, ` : ''}${it.z}`).join('\n');

// --- El recuadro -----------------------------------------------------------------------------

/**
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box  en pixeles del mapa
 */

/** De dos esquinas, en cualquier orden. @returns {Box} */
export const boxOf = (a, b) => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) });

/**
 * Las estructuras cuyo ícono tiene el centro adentro; de uno con número, todas las suyas. Cuenta dónde
 * está dibujado, que puede no ser su bloque (pin-layout.mjs).
 * @param {import('./pin-layout.mjs').MapObject[]} objects
 * @param {import('./view.mjs').View} view
 * @param {Box} box
 * @returns {StructureItem[]}
 */
export function itemsInBox(objects, view, box) {
  const dx = view.width / 2 - view.cx / view.bpp;
  const dy = view.height / 2 - view.cz / view.bpp;
  return objects.filter((o) => o.x + dx >= box.x0 && o.x + dx <= box.x1 && o.y + dy >= box.y0 && o.y + dy <= box.y1).flatMap((o) => o.members);
}

/**
 * Lo que va a pasar al soltar el recuadro, para verlo mientras se arrastra.
 * @param {Set<string>} picked
 * @param {StructureItem[]} inside
 * @returns {{ drop: boolean, count: number, keys: Set<string>, types: ReturnType<typeof countByType> }}
 *   count: cuántas se agregan o se sueltan. keys: las que quedarían elegidas
 */
export function boxEffect(picked, inside) {
  const drop = allPicked(picked, inside);
  const touched = drop ? inside : inside.filter((it) => !picked.has(it.key));
  const keys = new Set(picked);
  for (const it of touched) {
    if (drop) keys.delete(it.key);
    else keys.add(it.key);
  }
  return { drop, count: touched.length, keys, types: countByType(touched) };
}

/** Cuánto de un ícono del mapa está elegido: 'all', 'some' (de uno con número) o null. */
export function pickedPart(object, keys) {
  if (!keys?.size) return null;
  let n = 0;
  for (const m of object.members) if (keys.has(m.key)) n++;
  if (!n) return null;
  return n === object.members.length ? 'all' : 'some';
}

// --- Textos ------------------------------------------------------------------------------------

/** Lo que hay que decir del último cambio, o null. */
export function pickNoteText(tool) {
  const { kind, n } = tool.note ?? {};
  if (kind === 'full') return tn(n, 'Caben {max} a la vez: quedó {n} fuera. Marca estas y sigue con la que falta.', 'Caben {max} a la vez: quedaron {n} fuera. Marca estas y sigue con las demás.', { n: formatNumber(n), max: formatNumber(PICK_MAX) });
  if (kind === 'dropped') return tn(n, 'Soltaste {n} estructura', 'Soltaste {n} estructuras', { n: formatNumber(n) });
  return null;
}

/** El nombre de un ícono con número mientras se elige: tocarlo elige las suyas en vez de acercar el mapa. */
export const pickGroupName = ({ members, item }) =>
  tn(members.length, 'Grupo de {n} estructura cerca de X {x}, Z {z}: {members}', 'Grupo de {n} estructuras cerca de X {x}, Z {z}: {members}', { n: members.length, x: item.x, z: item.z, members: groupSummary(members) });

/** El renglón del panel de abajo. */
export function pickSummary(tool, result) {
  const n = result?.items.length ?? 0;
  if (!n) return tool.drag === 'box' ? t('Arrastra para encerrar estructuras') : t('Toca las estructuras que quieras marcar');
  return tn(n, '{n} elegida: {types}', '{n} elegidas: {types}', { n: formatNumber(n), types: groupSummary(result.items) });
}
