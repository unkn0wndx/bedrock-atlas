// Herramientas del mapa: cuáles hay, en qué dimensiones sirven, qué agregan al menú del
// punto y cómo cambia la herramienta abierta al elegir un punto. Funciones puras
// (map-tools.test.mjs).
//
// Cada herramienta de MAP_TOOLS declara:
// - id, label (como sale en el botón "Herramientas" del mapa) e icon (llave de MenuIcon);
// - dims: dónde sirve. Al pasar a una dimensión que no está, se cierra;
// - keepOnDimChange: si sigue abierta al pasar a otra dimensión donde también sirve (sus
//   puntos no dependen de la vista);
// - points: los puntos que pide, en orden ({ key, label });
// - group: con cuáles va en el botón "Herramientas" (MENU_GROUPS);
// - menu: lo que agrega al menú del punto ({ id, label, group, activeLabel? }; activeLabel es el
//   texto mientras está abierta, o null si entonces no sale).
// Lo que calcula, dibuja y resume va en tool-views.mjs, y su panel, en ToolPanel.jsx. "Medir"
// dibuja con MeasureLayer.jsx y "Zonas" con ZoneLayer.jsx, porque sus puntos se arrastran.
//
// Solo hay una herramienta abierta a la vez. Su estado:
//   { id: 'measure', points, waiting: 'next' }   bloques de la dimensión que se ve
//   { id: 'nether', from, to, fromId, toId, fromType, toType, waiting: 'from'|'to'|null }
//   { id: 'slime', origin, originId, waiting: 'origin'|null }
//   { id: 'nearest', target, origin, originId, onlyUnchecked, at, waiting: 'origin'|null }
//   { id: 'base', wishes, near, origin, originId, at, waiting: 'origin'|null }
//   { id: 'here', me, dest, waiting: 'dest'|null }       me y dest llevan su dimensión
//   { id: 'markers', category, sort, picked, waiting: null }  la lista de tus marcadores
//   { id: 'pick', dim, picked, elsewhere, drag, past, note, waiting: null }  "Marcar varias" (pick-tool.mjs)
//   { id: 'route', stops, back, origin, originId, waiting: 'stop'|'origin'|null }  sigue esperando 'stop' hasta que la sueltas
//   { id: 'portals', waiting: null }                     usa los portales que marcaste
//   { id: 'zone', mode, zone, path, …, waiting: 'draw'|null }  la zona que se dibuja (zone-tool.mjs)
// Casi todas abren con algo puesto (`saved` en startTool): "Tú", si dijiste dónde estás, y en "Lo
// más cercano", si no, el centro del mapa (en "Dónde hacer mi base", el spawn). "Tú" es el lugar
// con id ME_ID.
// "Morí aquí" sale en los menús pero no es una herramienta: abre el diálogo del marcador.
// `waiting` dice qué punto espera: mientras no es null, un clic o toque en el mapa elige ese
// punto en lugar de elegir una estructura. Con null, un clic elige como siempre.
// Los puntos del atajo por el Nether se guardan en bloques de la superficie aunque se elijan
// en la vista del Nether (pointFromView); fromId y toId son el marcador de donde salieron (o ME_ID), y
// fromType y toType, el tipo de la estructura (para decir su nombre).
// Un punto también se puede escribir en el panel (typePoint): en bloques de la superficie en el
// atajo y los slimes; en los de la dimensión que se ve, en las demás.

import { NETHER_SCALE, parseCoordinate, toOverworld } from '../../../core/tools/coords.mjs';
import { MAX_ROUTE_STOPS } from '../../../core/tools/route.mjs';
import { pickInDim, startPick } from './pick-tool.mjs';
import { addPoint, samePoint, toBlock } from './measure.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';
import { startAt, startZone, tapZone, zoneInDim } from './zone-tool.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {{ x: number, z: number }} Point
 * @typedef {{ id: 'measure', points: Point[], waiting: 'next' }} MeasureTool
 * @typedef {{ id: 'nether', from: Point|null, to: Point|null, fromId: string|null, toId: string|null, fromType: string|null, toType: string|null, waiting: 'from'|'to'|null }} NetherTool
 * @typedef {{ markerId?: string|null, type?: string|null }} PlaceInfo  de dónde salió un punto: un marcador o el tipo de una estructura
 * @typedef {{ id: 'slime', origin: Point|null, originId: string|null, waiting: 'origin'|null }} SlimeTool
 * @typedef {{ kind: 'structure'|'biome', id: string, want?: import('./inside.mjs').WantId }} NearestTarget
 *   want: lo que la estructura tiene que tener adentro (inside.mjs)
 * @typedef {{ id: 'nearest', target: NearestTarget|null, origin: Point|null, originId: string|null, onlyUnchecked: boolean, at: number, waiting: 'origin'|null }} NearestTool
 *   originId: 'center' (el centro del mapa al abrirla), 'me' ("Tú") o el id de un marcador; null
 *   si es un punto suelto. at: cuál de los encontrados se ve (0, el más cercano)
 * @typedef {{ id: 'base', wishes: NearestTarget[], near: number, origin: Point|null, originId: string|null, at: number, waiting: 'origin'|null }} BaseTool
 *   wishes: lo que se quiere cerca (base-tool.mjs), y near, a cuántos bloques. at: cuál de los
 *   lugares se ve
 * @typedef {{ dim: Dim, x: number, z: number }} Place
 * @typedef {Place & { markerId: string|null, type: string|null, death: boolean, bed?: true }} Destination
 *   death: es donde moriste (lo pone "Morí aquí"). bed: es la cama que se leyó del juego
 * @typedef {{ id: 'here', me: Place|null, dest: Destination|null, waiting: 'dest'|null }} HereTool
 * @typedef {{ id: 'markers', category: string|null, sort: import('./marker-list.mjs').MarkerSort, picked: string[]|null, waiting: null }} MarkersTool
 *   category: null son todas. picked: los elegidos para cambiarlos juntos; null si no se están eligiendo
 * @typedef {{ id: 'portals', waiting: null }} PortalsTool
 * @typedef {import('../../../core/api/contract.mjs').StructureStatus} StructureStatus
 * @typedef {Point & { markerId: string|null, type: string|null, was: StructureStatus|null, done: boolean }} RouteStop
 *   was: el estado de la estructura al agregarla; si cambió, ya fuiste. done: dijiste "Ya fui"
 * @typedef {Point & { markerId?: string|null, type?: string|null, status?: StructureStatus }} NewStop
 * @typedef {{ id: 'route', stops: RouteStop[], back: boolean, origin: Point|null, originId: string|null, waiting: 'stop'|'origin'|null }} RouteTool
 *   back: terminar donde se empezó. stops: en el orden en que se agregaron; el de la ruta lo da route-tool.mjs
 * @typedef {MeasureTool|NetherTool|SlimeTool|NearestTool|BaseTool|HereTool|MarkersTool|RouteTool|PortalsTool|import('./pick-tool.mjs').PickTool|import('./zone-tool.mjs').ZoneTool} MapTool
 */

/** El id de "Tú" entre los lugares para elegir; los demás son marcadores. */
export const ME_ID = 'me';
/** El id del spawn, en "Dónde hacer mi base". */
export const SPAWN_ID = 'spawn';
/** Cuántas cosas se pueden pedir cerca. */
export const MAX_WISHES = 5;
const DEFAULT_NEAR = 500;

/** En el orden del menú: buscar y ubicarse, medir, los portales y al final los slimes. */
export const MAP_TOOLS = perLanguage(() => Object.freeze([
  {
    id: 'nearest',
    label: t('Lo más cercano'),
    icon: 'search',
    group: 'find',
    dims: ['overworld', 'nether', 'end'],
    // El punto y lo que se busca son de la dimensión que se ve.
    keepOnDimChange: false,
    points: [{ key: 'origin', label: t('Desde') }],
    menu: [],
  },
  {
    id: 'base',
    label: t('Dónde hacer mi base'),
    icon: 'base',
    group: 'find',
    dims: ['overworld'],
    keepOnDimChange: false,
    points: [{ key: 'origin', label: t('Desde') }],
    menu: [],
  },
  {
    id: 'here',
    label: t('Estoy aquí'),
    icon: 'here',
    group: 'move',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: true,
    points: [
      { key: 'me', label: t('Estoy en') },
      { key: 'dest', label: t('Voy a') },
    ],
    menu: [{ id: 'here', label: t('Estoy aquí'), group: 'move' }],
  },
  {
    id: 'markers',
    label: t('Mis marcadores'),
    icon: 'pin',
    group: 'note',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: true,
    points: [],
    menu: [],
  },
  {
    id: 'zone',
    label: t('Zonas'),
    icon: 'zone',
    group: 'note',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: true,
    points: [],
    menu: [{ id: 'zone', label: t('Dibujar una zona aquí'), group: 'note' }],
  },
  {
    id: 'pick',
    label: t('Marcar varias'),
    icon: 'pick',
    group: 'note',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: true,
    points: [],
    menu: [{ id: 'pick', label: t('Elegir varias'), group: 'note', activeLabel: null }],
  },
  {
    id: 'route',
    label: t('Ruta de exploración'),
    icon: 'route',
    group: 'move',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: false,
    points: [{ key: 'origin', label: t('Desde') }],
    menu: [{ id: 'route', label: t('Agregar a mi ruta'), group: 'move' }],
  },
  {
    id: 'measure',
    label: t('Medir distancia'),
    icon: 'measure',
    group: 'move',
    dims: ['overworld', 'nether', 'end'],
    keepOnDimChange: false,
    points: [],
    menu: [{ id: 'measure', label: t('Medir desde aquí'), activeLabel: t('Agregar a la medición'), group: 'move' }],
  },
  {
    id: 'nether',
    label: t('Atajo por el Nether'),
    icon: 'portal',
    group: 'move',
    dims: ['overworld', 'nether'],
    keepOnDimChange: true,
    points: [
      { key: 'from', label: t('Desde') },
      { key: 'to', label: t('Hasta') },
    ],
    menu: [
      { id: 'nether-from', label: t('Ir por el Nether desde aquí'), group: 'move' },
      { id: 'nether-to', label: t('Ir por el Nether hasta aquí'), group: 'move' },
    ],
  },
  {
    id: 'portals',
    label: t('Revisar mis portales'),
    icon: 'flint_and_steel',
    group: 'move',
    dims: ['overworld', 'nether'],
    keepOnDimChange: true,
    points: [],
    menu: [],
  },
  {
    id: 'slime',
    label: t('Chunk de slimes más cercano'),
    icon: 'slime',
    group: 'find',
    dims: ['overworld'],
    keepOnDimChange: true,
    points: [{ key: 'origin', label: t('Desde') }],
    menu: [{ id: 'slime', label: t('Chunk de slimes más cercano'), group: 'see' }],
  },
]));

export function toolDef(id) {
  return MAP_TOOLS().find((tool) => tool.id === id) ?? null;
}

/** true si la herramienta sirve en esa dimensión. */
export function toolAvailable(id, dim) {
  return Boolean(toolDef(id)?.dims.includes(dim));
}

/** Herramientas del botón "Herramientas" en esta dimensión. */
export function toolsForDim(dim) {
  return MAP_TOOLS().filter((tool) => tool.dims.includes(dim));
}

/**
 * Los grupos de los dos menús, en el orden en que salen, con su título. Una opción nueva solo dice en cuál va
 * (`group`): menuGroups() la pone con las suyas.
 */
const MENU_GROUPS = perLanguage(() => ({
  find: t('Buscar'),
  note: t('Anotar||menú'),
  see: t('Ver||menú'),
  move: t('Moverte'),
  share: t('Copiar y compartir'),
}));

/**
 * @typedef {'find'|'note'|'move'|'see'|'share'} MenuGroupId
 * @typedef {{ id: string, label: string, icon: string, group: MenuGroupId, tool?: string }} MenuItem
 */

/**
 * Las opciones de un menú, por grupos. Un grupo sin opciones no sale, y dentro de cada uno se respeta el orden.
 * @template {{ group: MenuGroupId }} T
 * @param {T[]} items
 * @returns {{ id: MenuGroupId, label: string, items: T[] }[]}
 */
export function menuGroups(items) {
  return Object.entries(MENU_GROUPS())
    .map(([id, label]) => ({ id: /** @type {MenuGroupId} */ (id), label, items: items.filter((item) => item.group === id) }))
    .filter((g) => g.items.length);
}
/** Las mismas opciones, en el orden en que se ven. */
const inGroups = (items) => menuGroups(items).flatMap((g) => g.items);

const deathItem = () => ({ id: 'death', label: t('Morí aquí'), icon: 'skull', group: /** @type {const} */ ('note') });

/** Las opciones de los menús que no son una herramienta: abren un diálogo u otra ventana (map-intent.mjs, mismo nombre). */
export const DIALOG_ITEMS = Object.freeze(['death', 'structure', 'companion']);

/**
 * Lo que sale en el botón "Herramientas": las que sirven aquí, "Morí aquí" y agregar una estructura que
 * el mapa no trae. Donde existe, junto a «Estoy aquí» va la ventana compañera.
 * @param {Dim} dim
 * @param {{ companion?: boolean }} [can]  lo que hay en esta plataforma
 * @returns {MenuItem[]}
 */
export function toolMenuItems(dim, { companion = false } = {}) {
  const tools = toolsForDim(dim).map(({ id, label, icon, group }) => ({ id, label, icon, group }));
  if (companion) tools.splice(tools.findIndex((tool) => tool.id === 'here') + 1, 0, { id: 'companion', label: t('Ventana compañera'), icon: 'monitor', group: 'move' });
  return inGroups([...tools, { id: 'structure', label: t('Agregar estructura'), icon: 'structure', group: 'note' }, deathItem()]);
}

/**
 * Opciones del menú del punto, por grupos: anotar algo ahí (un marcador, una estructura, "Morí aquí"), lo de
 * cada herramienta que sirve aquí, resaltar su bioma y copiar o compartir el punto. Sobre un marcador,
 * también ocultarlo.
 * @param {Dim} dim
 * @param {MapTool|null} [tool]  la herramienta abierta
 * @param {{ biome?: string|null, highlight?: string|null, share?: boolean, taken?: boolean, marker?: { hidden: boolean }|null }} [here]
 *   el bioma del punto, si se puede resaltar, y el que se está resaltando; taken: ya hay una estructura
 *   ahí; marker: el marcador del punto
 * @returns {MenuItem[]}
 */
export function pointMenuItems(dim, tool = null, { biome = null, highlight = null, share = false, taken = false, marker = null } = {}) {
  /** @type {MenuItem[]} */
  const items = [{ id: 'marker', label: t('Agregar marcador aquí'), icon: 'pin', group: 'note' }];
  if (!taken) items.push({ id: 'structure', label: t('Agregar estructura aquí'), icon: 'structure', group: 'note' });
  items.push(deathItem());
  for (const def of toolsForDim(dim)) {
    for (const m of def.menu) {
      const open = tool?.id === def.id;
      if (open && m.activeLabel === null) continue;
      const label = open && m.activeLabel ? m.activeLabel : m.label;
      items.push({ id: m.id, label, icon: def.icon, group: m.group, tool: def.id });
    }
  }
  if (biome) items.push({ id: 'highlight', label: biome === highlight ? t('Quitar el resaltado') : t('Resaltar este bioma'), icon: 'eye', group: 'see' });
  if (marker) items.push({ id: 'hide', label: marker.hidden ? t('Dejar de ocultar') : t('Ocultar marcador'), icon: marker.hidden ? 'eye' : 'eye_off', group: 'see' });
  items.push({ id: 'copy', label: t('Copiar coordenadas'), icon: 'copy', group: 'share' });
  if (share) items.push({ id: 'share', label: t('Compartir este lugar'), icon: 'export', group: 'share' });
  return inGroups(items);
}

/**
 * Un bloque de la vista en bloques de la superficie. En el Nether, el centro de los 8 × 8
 * bloques de la superficie que le tocan: así toNether() devuelve el mismo bloque del Nether.
 * En el End no hay equivalente (null).
 * @param {Point} p
 * @param {Dim} dim
 * @returns {Point|null}
 */
export function pointFromView(p, dim) {
  const b = toBlock(p);
  if (dim === 'overworld') return b;
  if (dim !== 'nether') return null;
  const o = toOverworld(b);
  const half = NETHER_SCALE / 2;
  return { x: o.x + half, z: o.z + half };
}

/**
 * Herramienta recién abierta. Las que se usan tocando el mapa esperan su primer punto; las que
 * se usan desde su panel, no (en el teléfono, esperar un punto lo baja).
 * @param {string} id
 * @param {object} [saved]  con lo que abre: { origin, originId } en "Lo más cercano", la base y los slimes
 *   (y en las dos primeras, lo elegido la última vez: tool-memory.mjs);
 *   { me, dest } en "Estoy aquí"; { from, fromId } en el atajo por el Nether; { dim, mode, color, chunks } en
 *   "Zonas"
 * @returns {MapTool|null}
 */
export function startTool(id, saved = {}) {
  switch (id) {
    case 'nearest':
      return { id, target: saved?.target ?? null, origin: saved?.origin ?? null, originId: saved?.originId ?? null, onlyUnchecked: saved?.onlyUnchecked ?? false, at: 0, waiting: null };
    case 'base':
      return { id, wishes: saved?.wishes ?? [], near: saved?.near ?? DEFAULT_NEAR, origin: saved?.origin ?? null, originId: saved?.originId ?? null, at: 0, waiting: null };
    case 'here':
      return { id, me: saved?.me ?? null, dest: saved?.dest ?? null, waiting: null };
    case 'markers':
      return { id, category: null, sort: saved?.sort ?? 'center', picked: null, waiting: null };
    case 'route':
      return { id, stops: saved?.stops ?? [], back: saved?.back ?? false, origin: saved?.origin ?? null, originId: saved?.originId ?? null, waiting: null };
    case 'portals':
      return { id, waiting: null };
    case 'pick':
      return startPick(saved?.dim ?? 'overworld');
    case 'zone':
      return saved?.draft ? zoneInDim(saved.draft, saved.dim) : startZone(saved);
    case 'measure':
      return { id, points: [], waiting: 'next' };
    case 'nether':
      return { id, from: saved?.from ?? null, to: null, fromId: saved?.fromId ?? null, toId: null, fromType: null, toType: null, waiting: saved?.from ? 'to' : 'from' };
    case 'slime':
      return { id, origin: saved?.origin ?? null, originId: saved?.originId ?? null, waiting: saved?.origin ? null : 'origin' };
    default:
      return null;
  }
}

/** El atajo por el Nether empieza en "Tú", también si estás en el Nether. */
export function netherStart(me) {
  const from = me ? pointFromView(me, me.dim) : null;
  return from ? { from, fromId: ME_ID } : {};
}

/** Los slimes, en "Tú" si estás en la superficie. */
export function slimeStart(me) {
  return me?.dim === 'overworld' ? { origin: { x: me.x, z: me.z }, originId: ME_ID } : {};
}

/** Qué punto le falta al atajo por el Nether (el de salida primero). */
function netherMissing(tool) {
  if (!tool.from) return 'from';
  if (!tool.to) return 'to';
  return null;
}

/**
 * Pone el punto de salida ('from') o de llegada ('to') del atajo, en bloques de la
 * superficie. Después espera el que falte, o nada si ya están los dos.
 * @param {NetherTool} tool
 * @param {'from'|'to'} key
 * @param {Point|null} point
 * @param {PlaceInfo} [info]  de dónde salió el punto (para su nombre)
 * @returns {NetherTool}
 */
export function setNetherPoint(tool, key, point, { markerId = null, type = null } = {}) {
  if (tool?.id !== 'nether' || (key !== 'from' && key !== 'to')) return tool;
  const p = point ? toBlock(point) : null;
  const next = { ...tool, [key]: p, [`${key}Id`]: p ? markerId : null, [`${key}Type`]: p && !markerId ? type : null };
  return { ...next, waiting: netherMissing(next) };
}

// --- Lo más cercano ---------------------------------------------------------------------

/**
 * Cambia desde dónde o qué se busca. Siempre se vuelve al más cercano.
 * @param {MapTool|null} tool
 * @param {Partial<Pick<NearestTool, 'target'|'origin'|'originId'|'onlyUnchecked'>>} patch
 */
export function setNearest(tool, patch) {
  if (tool?.id !== 'nearest') return tool;
  const next = { ...tool, ...patch, at: 0 };
  return next.origin ? { ...next, waiting: null } : next;
}

/**
 * "Siguiente" (1) y "Anterior" (-1).
 * @param {MapTool|null} tool
 * @param {number} delta
 * @param {number} count  cuántos se pueden ver: los conocidos, y uno más si se sigue buscando
 */
export function stepNearest(tool, delta, count) {
  if (tool?.id !== 'nearest') return tool;
  const last = Math.max(0, count - 1);
  const at = Math.max(0, Math.min(Math.min(tool.at, last) + delta, last));
  return at === tool.at ? tool : { ...tool, at };
}

// --- Dónde hacer mi base ----------------------------------------------------------------

/**
 * Cambia qué se quiere cerca, qué tanto o desde dónde se busca. Siempre se vuelve al primer lugar.
 * @param {MapTool|null} tool
 * @param {Partial<Pick<BaseTool, 'wishes'|'near'|'origin'|'originId'>>} patch
 */
export function setBase(tool, patch) {
  if (tool?.id !== 'base') return tool;
  const next = { ...tool, ...patch, at: 0 };
  return next.origin ? { ...next, waiting: null } : next;
}

/** Agrega algo a lo que se quiere cerca, si cabe y no estaba. */
export function addWish(tool, wish) {
  if (tool?.id !== 'base') return tool;
  const wishes = withWish(tool.wishes, wish);
  return wishes === tool.wishes ? tool : setBase(tool, { wishes });
}

/** Lo mismo, con la misma condición: "Aldea" y "Aldea de zombis" son dos cosas. */
export const sameTarget = (a, b) => a.kind === b.kind && a.id === b.id && (a.want ?? null) === (b.want ?? null);

/** La lista con algo más, si cabe y no estaba; si no, la misma lista. */
export function withWish(wishes, { kind, id, want }) {
  const wish = { kind, id, ...(want ? { want } : {}) };
  return wishes.length >= MAX_WISHES || wishes.some((w) => sameTarget(w, wish)) ? wishes : [...wishes, wish];
}

/** Pasa a otro de los lugares encontrados. */
export function showPlace(tool, at) {
  return tool?.id === 'base' && at !== tool.at ? { ...tool, at } : tool;
}

// --- Mis marcadores ---------------------------------------------------------------------

/** Cambia el filtro o el orden. Al filtrar se sueltan los elegidos: no se cambia ni se borra lo que no se ve. */
export function setMarkerList(tool, patch) {
  if (tool?.id !== 'markers') return tool;
  const next = { ...tool, ...patch };
  return next.category !== tool.category && next.picked ? { ...next, picked: [] } : next;
}

/** Elige un marcador de la lista o lo suelta. */
export function togglePicked(tool, id) {
  if (tool?.id !== 'markers' || !tool.picked) return tool;
  return { ...tool, picked: tool.picked.includes(id) ? tool.picked.filter((p) => p !== id) : [...tool.picked, id] };
}

// --- Ruta de exploración ----------------------------------------------------------------

const sameStop = (a, b) => a.x === b.x && a.z === b.z;

/** @param {NewStop} p @returns {RouteStop} */
const newStop = ({ x, z, markerId = null, type = null, status = 'unchecked' }) => ({ ...toBlock({ x, z }), markerId, type: markerId ? null : type, was: type && !markerId ? status : null, done: false });

/**
 * Agrega lugares a la ruta, hasta donde quepan. Uno que ya estaba y ya visitaste vuelve a quedar pendiente.
 * @param {MapTool|null} tool
 * @param {NewStop[]} list
 */
export function addStops(tool, list) {
  if (tool?.id !== 'route') return tool;
  const stops = [...tool.stops];
  for (const stop of list.map(newStop)) {
    const at = stops.findIndex((s) => sameStop(s, stop));
    if (at >= 0) stops[at] = stop;
    else if (stops.length < MAX_ROUTE_STOPS) stops.push(stop);
  }
  return { ...tool, stops };
}

/** @param {MapTool|null} tool @param {Point} stop */
export function removeStop(tool, stop) {
  return tool?.id === 'route' ? { ...tool, stops: tool.stops.filter((s) => !sameStop(s, stop)) } : tool;
}

/** "Ya fui", o regresarlo a la ruta: entonces cuenta desde el estado que tiene ahora. */
export function setVisited(tool, stop, done, status = null) {
  if (tool?.id !== 'route') return tool;
  return { ...tool, stops: tool.stops.map((s) => (sameStop(s, stop) ? { ...s, done, was: !done && s.type ? status ?? s.was : s.was } : s)) };
}

/** Cambia de dónde sales o si regresas. */
export function setRoute(tool, patch) {
  return tool?.id === 'route' ? { ...tool, ...patch, waiting: patch.origin && tool.waiting === 'origin' ? null : tool.waiting } : tool;
}

// --- Estoy aquí -------------------------------------------------------------------------

/** Pone "Tú" en un bloque de una dimensión (null: lo quita). El destino se queda. */
export function setMe(tool, point, dim) {
  if (tool?.id !== 'here') return tool;
  return { ...tool, me: point ? { dim, ...toBlock(point) } : null };
}

/**
 * Pone o quita (null) el destino.
 * @param {MapTool|null} tool
 * @param {Point|null} point
 * @param {Dim} dim
 * @param {PlaceInfo & { death?: boolean, bed?: boolean }} [info]
 */
export function setDestination(tool, point, dim, { markerId = null, type = null, death = false, bed = false } = {}) {
  if (tool?.id !== 'here') return tool;
  const dest = point ? { dim, ...toBlock(point), markerId, type: markerId ? null : type, death, ...(bed ? { bed: true } : {}) } : null;
  return { ...tool, dest, waiting: null };
}

/**
 * Un clic o toque en el mapa mientras la herramienta espera un punto.
 * @param {MapTool|null} tool
 * @param {Point} p  bloque de la vista
 * @param {Dim} dim  dimensión que se ve
 * @param {PlaceInfo & { at?: Point, near?: number }} [info]  si se tocó un marcador o una estructura. En el
 *   mapa vacío, `at` es el punto con decimales y `near`, a cuántos bloques cuenta como tocar otro punto
 * @returns {MapTool|null}
 */
export function pickPoint(tool, p, dim, info = {}) {
  if (!tool?.waiting) return tool;
  if (tool.id === 'measure') {
    const points = addPoint(tool.points, p);
    return points === tool.points ? tool : { ...tool, points };
  }
  if (tool.id === 'nether') {
    const q = pointFromView(p, dim);
    // El segundo clic de un doble clic no puede ser también el otro punto.
    const other = tool.waiting === 'from' ? tool.to : tool.from;
    return q && !samePoint(other, q) ? setNetherPoint(tool, tool.waiting, q, info) : tool;
  }
  if (tool.id === 'slime') return dim === 'overworld' ? { ...tool, origin: toBlock(p), originId: info.markerId ?? null, waiting: null } : tool;
  if (tool.id === 'nearest') return setNearest(tool, { origin: toBlock(p), originId: info.markerId ?? null });
  if (tool.id === 'base') return setBase(tool, { origin: toBlock(p), originId: info.markerId ?? null });
  if (tool.id === 'here') return setDestination(tool, p, dim, info);
  // En el lugar de un marcador o una estructura, la mitad de su bloque.
  if (tool.id === 'zone') return tapZone(tool, info.at ?? { x: p.x + 0.5, z: p.z + 0.5 }, info.near);
  if (tool.id === 'route') {
    const at = toBlock(p);
    if (tool.waiting === 'origin') return setRoute(tool, { origin: at, originId: info.markerId ?? null });
    return tool.stops.some((s) => sameStop(s, at)) ? removeStop(tool, at) : addStops(tool, [{ ...at, ...info }]);
  }
  return tool;
}

/**
 * Lo escrito en los campos X y Z, como punto. null si falta uno, no es un entero o queda fuera
 * del mundo.
 * @param {{ x: string, z: string }} text
 * @returns {Point|null}
 */
export function pointFromText({ x, z }) {
  const px = parseCoordinate(x);
  const pz = parseCoordinate(z);
  return px === null || pz === null ? null : { x: px, z: pz };
}

/** Un punto como texto para los campos X y Z (vacíos si no hay punto). */
export function textFromPoint(p) {
  return p ? { x: String(p.x), z: String(p.z) } : { x: '', z: '' };
}

/**
 * Un punto escrito en el panel (null: lo escrito no sirve o se borró). Escribir nunca hace que
 * la herramienta empiece a esperar un clic: en el teléfono eso bajaría el panel a medio
 * escribir. Si ya esperaba, pasa al punto que falte.
 * @param {MapTool|null} tool
 * @param {string} key  'from' o 'to' en el atajo; 'origin' en los slimes, la base y lo más cercano; 'me'
 *   en "Estoy aquí"
 * @param {Point|null} point
 * @param {Dim} [dim]  la dimensión que se ve ("Estoy aquí" la necesita)
 * @returns {MapTool|null}
 */
export function typePoint(tool, key, point, dim = 'overworld') {
  if (tool?.id === 'nether' && (key === 'from' || key === 'to')) {
    const next = setNetherPoint(tool, key, point);
    return tool.waiting ? next : { ...next, waiting: null };
  }
  if (tool?.id === 'slime' && key === 'origin') {
    return { ...tool, origin: point ? toBlock(point) : null, originId: null, waiting: point ? null : tool.waiting };
  }
  if (tool?.id === 'nearest' && key === 'origin') return setNearest(tool, { origin: point ? toBlock(point) : null, originId: null });
  if (tool?.id === 'base' && key === 'origin') return setBase(tool, { origin: point ? toBlock(point) : null, originId: null });
  if (tool?.id === 'route' && key === 'origin') return setRoute(tool, { origin: point ? toBlock(point) : null, originId: null });
  if (tool?.id === 'here' && key === 'me') return setMe(tool, point, dim);
  return tool;
}

/**
 * "Elegir en el mapa": espera ese punto; si ya lo esperaba, deja de esperar.
 * @param {MapTool|null} tool
 * @param {string} key
 */
export function waitFor(tool, key) {
  if (!tool || ['measure', 'markers', 'pick', 'portals', 'zone'].includes(tool.id)) return tool;
  return { ...tool, waiting: tool.waiting === key ? null : key };
}

/**
 * Una opción de herramienta del menú del punto (ver pointMenuItems).
 * @param {MapTool|null} tool  la abierta ahora
 * @param {string} itemId
 * @param {Point} p  bloque de la vista
 * @param {Dim} dim
 * @param {PlaceInfo} [info]
 * @param {Record<string, object>} [saved]  con lo que abre cada herramienta (ver startTool)
 * @returns {MapTool|null}
 */
export function toolAfterMenu(tool, itemId, p, dim, info = {}, saved = {}) {
  switch (itemId) {
    case 'here':
      return { ...setMe(tool?.id === 'here' ? tool : startTool('here', saved.here), p, dim), waiting: null };
    case 'measure':
      if (tool?.id === 'measure') return pickPoint({ ...tool, waiting: 'next' }, p, dim);
      return { id: 'measure', points: addPoint([], p), waiting: 'next' };
    case 'nether-from':
    case 'nether-to': {
      if (!toolAvailable('nether', dim)) return tool;
      const base = tool?.id === 'nether' ? tool : startTool('nether', saved.nether);
      return setNetherPoint(base, itemId === 'nether-from' ? 'from' : 'to', pointFromView(p, dim), info);
    }
    case 'route':
      return { ...addStops(tool?.id === 'route' ? tool : startTool('route', saved.route), [{ ...p, ...info }]), waiting: null };
    case 'zone':
      return startAt(tool?.id === 'zone' && !tool.editing ? tool : startTool('zone', saved.zone), { x: p.x + 0.5, z: p.z + 0.5 }, saved.zone?.seen ?? 0);
    case 'slime':
      return toolAvailable('slime', dim) ? { id: 'slime', origin: toBlock(p), originId: info.markerId ?? null, waiting: null } : tool;
    default:
      return tool;
  }
}

/**
 * Lo que queda abierto al pasar a otra dimensión: "Medir" se cierra (sus puntos son de la
 * vista) y las demás siguen si sirven allá. Lo que llevan "Marcar varias" y "Zonas" se queda en su dimensión.
 * @param {MapTool|null} tool
 * @param {Dim} dim  la dimensión nueva
 */
export function toolAfterDimChange(tool, dim) {
  if (!tool) return null;
  const def = toolDef(tool.id);
  if (!def?.keepOnDimChange || !def.dims.includes(dim)) return null;
  return tool.id === 'zone' ? zoneInDim(tool, dim) : pickInDim(tool, dim);
}
