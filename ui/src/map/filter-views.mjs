// Vistas guardadas: combinaciones de filtros con nombre (ADR 0040). Funciones puras, sin DOM ni React
// (filter-views.test.mjs); quien las aplica es ui/src/screens/map/use-filter-views.js.
//
// - Una vista dice qué estructuras, estados y capas se ven, el estilo del mapa y el bioma resaltado.
//   Nunca un lugar ni un acercamiento.
// - Los tipos van como en type-filter.mjs: solo lo que se eligió. Un tipo nuevo del motor sale con su
//   valor por defecto también en una vista vieja, y uno que ya no existe no estorba.
// - Las de la app no se cambian. Se pueden quitar de la lista (`gone`) y regresar. No dicen nada del
//   estilo ni de la cuadrícula: eso es gusto de cada quien y se queda como esté.
// - Una vista "cambió" cuando volver a ponerla haría algo. Así, una con mapa real no sale cambiada
//   en un mundo que no lo tiene.

import { STRUCTURE_STATUS } from '../../../core/api/contract.mjs';
import { perLanguage, t, tn } from '../../../core/i18n/index.mjs';
import { onlyUnchecked } from './marks.mjs';
import { stylePatch, styleOf, stylesFor } from './map-style.mjs';
import { LAYER_GROUPS, STRUCTURE_TYPES } from './structure-types.mjs';
import { DEFAULT_MAP_LAYERS, defaultTypeOn, isTypeOn, isUnreliable, readChoices, setType, withoutUnreliable } from './type-filter.mjs';

/** Llave de localStorage: las tuyas, en su orden, y cuál está puesta. Son las mismas en todos los mundos. */
export const FILTER_VIEWS_KEY = 'atlas.map.filterViews';
/** Cuántas propias caben. */
export const MAX_VIEWS = 12;
/** Letras que caben en el nombre: con más, la ficha y el botón del mapa lo cortan. */
export const VIEW_NAME_MAX = 30;

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 *
 * @typedef {object} FilterView
 * @property {string} id
 * @property {string} name
 * @property {Record<string, boolean>} types     elecciones, como las de type-filter.mjs
 * @property {string[]} hidden                   estados apagados
 * @property {{ markers?: boolean, spawn?: boolean, grid?: boolean }} layers  sin una, se queda como esté
 * @property {boolean} slimes
 * @property {import('./map-style.mjs').MapStyle} [style]  sin él, se queda el que esté
 * @property {string|null} highlight             el bioma que se resalta
 * @property {true} [builtIn]                    es de la app: no se cambia ni se borra
 * @property {string} [hint]                     qué muestra, en las de la app
 * @property {Dim[]} [dims]                      dónde sirve, si no es en todas
 * @property {string[]} [icons]                  qué estructuras la representan mejor
 *
 * @typedef {object} FilterState  Lo que está puesto en el mapa.
 * @property {Record<string, boolean>} choices
 * @property {Set<string>} hidden
 * @property {{ markers: boolean, spawn: boolean, grid: boolean }} layers
 * @property {string|null} highlight
 * @property {{ showTerrain?: boolean, showRealMap?: boolean, showSlimeChunks?: boolean, showUnreliable?: boolean }|null} settings
 * @property {boolean} real  este mundo tiene mapa real
 *
 * @typedef {{ active: string|null, views: FilterView[], changed?: boolean, gone?: string[], free?: true }} ViewStore
 *   active: la última que se puso. changed: si había cambiado la última vez que se guardó. gone: las de
 *   la app que quitaste de la lista; si no hay, no va. free: elegiste seguir sin vista, así que no se
 *   reconoce ninguna aunque lo que se ve sea igual
 */

// --- Las de la app ----------------------------------------------------------------------------

/**
 * Las que tienen cofres que valen el viaje. Es una regla, no una opinión: en un cofre o una bóveda
 * suya sale, al menos 1 de cada 20 veces, un tesoro que no se fabrica o una plantilla de herrería
 * (core/guides/loot; la prueba hace la cuenta). Por eso no están las minas ni los portales en ruinas.
 */
export const LOOT_TYPES = Object.freeze([
  'trial_chambers',
  'ancient_city',
  'mansion',
  'desert_pyramid',
  'jungle_pyramid',
  'stronghold',
  'shipwreck',
  'pillager_outpost',
  'buried_treasure',
  'bastion_remnant',
  'fortress',
  'end_city',
]);

/** Con quién se comercia: aldeanos en la superficie y piglins en el Nether. En el End no hay nadie. */
const TRADE_TYPES = Object.freeze(['village', 'bastion_remnant']);

const typesOf = (group) => LAYER_GROUPS().find((g) => g.id === group).types;
/** Solo estos: los demás van apagados uno por uno, para que uno nuevo del motor sí salga. */
const only = (on, except = []) => Object.fromEntries(Object.keys(STRUCTURE_TYPES()).filter((type) => !except.includes(type)).map((type) => [type, on.includes(type)]));

/** Lo que tienen todas: lo de adentro se ve y nada de otra vista se queda encima. */
const BASE = Object.freeze({ builtIn: true, hidden: ['hidden'], layers: { markers: true, spawn: true }, slimes: false, highlight: null });

/** @type {() => readonly FilterView[]} */
export const BUILT_IN_VIEWS = perLanguage(() =>
  Object.freeze([
    {
      ...BASE,
      id: 'app-main',
      name: t('Lo principal'),
      hint: t('Todas las estructuras, menos las minas, los tesoros y las mazmorras, que son muchos.'),
      types: {},
      icons: ['village', 'desert_pyramid', 'monument', 'fortress', 'bastion_remnant', 'end_city'],
    },
    {
      ...BASE,
      id: 'app-all',
      name: t('Todo'),
      hint: t('También las minas, los tesoros y las mazmorras. Las poco confiables se prenden una por una.'),
      types: Object.fromEntries(typesOf('numerous').map((type) => [type, true])),
      icons: ['mineshaft', 'village', 'buried_treasure', 'ruined_portal_nether', 'fortress', 'bastion_remnant', 'end_city'],
    },
    {
      ...BASE,
      id: 'app-left',
      name: t('Lo que me falta'),
      hint: t('Solo las estructuras que no has revisado.'),
      types: {},
      hidden: STRUCTURE_STATUS.filter((s) => onlyUnchecked().has(s)),
      icons: ['ancient_city', 'mansion', 'stronghold', 'bastion_remnant', 'fortress', 'end_city'],
    },
    {
      ...BASE,
      id: 'app-loot',
      name: t('Botín'),
      hint: t('Las que tienen cofres con tesoros que no se fabrican o plantillas de herrería.'),
      types: only(LOOT_TYPES),
      icons: ['buried_treasure', 'trial_chambers', 'desert_pyramid', 'bastion_remnant', 'fortress', 'end_city'],
    },
    {
      ...BASE,
      id: 'app-trade',
      name: t('Aldeas y comercio'),
      hint: t('Aldeas en la superficie y, en el Nether, bastiones con sus piglins.'),
      types: only(TRADE_TYPES, typesOf('end')),
      dims: ['overworld', 'nether'],
    },
  ]),
);

const isBuiltIn = (id) => BUILT_IN_VIEWS().some((v) => v.id === id);

/** Las que salen en la lista, en su orden: las tuyas primero. @param {ViewStore} store */
export const allViews = (store) => [...store.views, ...BUILT_IN_VIEWS().filter((v) => !store.gone?.includes(v.id))];
export const findView = (store, id) => allViews(store).find((v) => v.id === id) ?? null;

// --- Guardar y leer ---------------------------------------------------------------------------

export const NO_VIEWS = Object.freeze({ active: null, views: Object.freeze([]) });
const VIEW_ID = /^[a-z0-9-]{1,40}$/;
const BIOME_ID = /^[a-z0-9_]{1,64}$/;
const STYLES = stylesFor({ dim: 'overworld', real: true });

/** Un nombre en un solo renglón, sin espacios de más y que cabe. */
export const cleanName = (name) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, VIEW_NAME_MAX).trim() : '');

/** @returns {FilterView|null} null si no se entiende ni cómo se llama */
function readView(data) {
  if (!data || typeof data !== 'object' || !VIEW_ID.test(data.id) || isBuiltIn(data.id)) return null;
  const name = cleanName(data.name);
  if (!name) return null;
  const layers = Object.fromEntries(Object.entries(DEFAULT_MAP_LAYERS).map(([key, value]) => [key, typeof data.layers?.[key] === 'boolean' ? data.layers[key] : value]));
  // Una de antes de «Mis estructuras» no dice nada de ellas: se quedan como estén.
  if (typeof data.layers?.mine !== 'boolean') delete layers.mine;
  return {
    id: data.id,
    name,
    types: readChoices(data.types),
    hidden: Array.isArray(data.hidden) ? STRUCTURE_STATUS.filter((s) => data.hidden.includes(s)) : ['hidden'],
    layers,
    slimes: data.slimes === true,
    ...(STYLES.includes(data.style) && { style: data.style }),
    highlight: typeof data.highlight === 'string' && BIOME_ID.test(data.highlight) ? data.highlight : null,
  };
}

/** Lee lo guardado. De lo que venga roto se conserva lo que se entienda; nunca falla. @returns {ViewStore} */
export function parseFilterViews(text) {
  let data;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return NO_VIEWS;
  }
  const views = [];
  for (const item of Array.isArray(data?.views) ? data.views : []) {
    const view = readView(item);
    if (view && views.length < MAX_VIEWS && !views.some((v) => v.id === view.id)) views.push(view);
  }
  const gone = Array.isArray(data?.gone) ? BUILT_IN_VIEWS().map((v) => v.id).filter((id) => data.gone.includes(id)) : [];
  const store = { active: null, views, ...(data?.changed === true && { changed: true }), ...(gone.length > 0 && { gone }) };
  if (typeof data?.active === 'string' && findView(store, data.active)) return { ...store, active: data.active };
  return data?.free === true ? { ...store, free: true } : store;
}

/** @param {ViewStore} store */
export const serializeFilterViews = ({ active, views, changed, gone, free }) => JSON.stringify({ active, changed: Boolean(changed), views, gone, free });

// --- Comparar, aplicar y capturar ----------------------------------------------------------------

/** Una vista vale en todas las dimensiones: su estilo se mira como en la superficie, que los tiene todos. */
const everywhere = (real) => ({ dim: 'overworld', real });

/** Los ajustes que pone una vista. @param {FilterView} view @param {boolean} real */
export const viewSettings = (view, real) => ({ showSlimeChunks: view.slimes, ...(view.style && stylePatch(view.style, everywhere(real))) });

/** El mapa real está prendido mientras no se apague (core/db/settings.mjs). */
const settingOf = (settings, key) => (key === 'showRealMap' ? settings?.[key] !== false : Boolean(settings?.[key]));

/** true si esos ajustes ya están así. */
export const settingsMatch = (patch, settings) => Object.entries(patch).every(([key, value]) => settingOf(settings, key) === value);

function sameTypes(a, b, settings) {
  const types = new Set([...Object.keys(STRUCTURE_TYPES()), ...Object.keys(a), ...Object.keys(b)]);
  return [...types].every((type) => isTypeOn(a, type, settings) === isTypeOn(b, type, settings));
}

/** true si lo que está puesto es justo esa vista: ponerla otra vez no cambiaría nada. @param {FilterView} view @param {FilterState} state */
export function matchesView(view, state) {
  return (
    sameTypes(view.types, state.choices, state.settings) &&
    STRUCTURE_STATUS.every((s) => view.hidden.includes(s) === state.hidden.has(s)) &&
    Object.entries(view.layers).every(([key, on]) => state.layers[key] === on) &&
    view.highlight === state.highlight &&
    settingsMatch(viewSettings(view, state.real), state.settings)
  );
}

/** Las elecciones de una vista con lo justo: lo que ya es así por defecto no se guarda. */
const shortChoices = (types, settings) => Object.entries(types).reduce((out, [type, on]) => setType(out, type, on, settings), {});

/**
 * Lo que hay que poner para ver una vista. Lo que ella no dice se queda como estaba.
 * @param {FilterView} view
 * @param {FilterState} state
 * @returns {Pick<FilterState, 'choices'|'hidden'|'layers'|'highlight'>}  los ajustes van aparte: viewSettings()
 */
export function applyView(view, state) {
  return {
    choices: shortChoices(view.types, state.settings),
    hidden: new Set(view.hidden),
    layers: { ...state.layers, ...view.layers },
    highlight: view.highlight,
  };
}

/** Lo que está puesto, como vista. @param {FilterState} state @param {{ id: string, name: string }} of @returns {FilterView} */
export function captureView(state, { id, name }) {
  return {
    id,
    name: cleanName(name),
    types: { ...state.choices },
    hidden: STRUCTURE_STATUS.filter((s) => state.hidden.has(s)),
    layers: { ...state.layers },
    slimes: settingOf(state.settings, 'showSlimeChunks'),
    style: styleOf(state.settings, everywhere(state.real)),
    highlight: state.highlight,
  };
}

/**
 * Al salir del mapa se olvidan las poco confiables que se prendieron en él (type-filter.mjs) y el
 * bioma resaltado, pero no los de una vista: si la puesta solo cambió por eso, aquí está lo que falta.
 * @param {FilterView} view
 * @param {FilterState} state
 * @returns {Pick<FilterState, 'choices'|'highlight'>|null}
 */
export function forgottenParts(view, state) {
  if (matchesView(view, state)) return null;
  const unreliable = Object.entries(view.types).filter(([type]) => isUnreliable(type));
  const choices = shortChoices({ ...withoutUnreliable(state.choices), ...Object.fromEntries(unreliable) }, state.settings);
  const parts = { choices, highlight: state.highlight ?? view.highlight };
  return matchesView(view, { ...state, ...parts }) ? parts : null;
}

/**
 * La que está puesta y si cambió desde entonces. Si no se ha puesto ninguna, la que sea igual a lo
 * que se ve: recién instalada la app, «Lo principal».
 * @param {ViewStore} store
 * @param {FilterState} state
 * @returns {{ view: FilterView|null, changed: boolean }}
 */
export function currentView(store, state) {
  const chosen = store.active && findView(store, store.active);
  if (chosen) return { view: chosen, changed: !matchesView(chosen, state) };
  // Sin los ajustes todavía no se sabe qué se ve.
  return { view: (state.settings && !store.free && allViews(store).find((v) => matchesView(v, state))) || null, changed: false };
}

// --- Tus vistas -------------------------------------------------------------------------------

/** Qué tiene de malo un nombre, o null. @param {string} name @param {ViewStore} store @param {string|null} [id] la que se está renombrando */
export function nameProblem(name, store, id = null) {
  const clean = cleanName(name);
  if (!clean) return t('Escribe un nombre para la vista.');
  const same = allViews(store).some((v) => v.id !== id && v.name.toLocaleLowerCase() === clean.toLocaleLowerCase());
  return same ? t('Ya hay una vista con ese nombre.') : null;
}

export const isFull = (store) => store.views.length >= MAX_VIEWS;

/** La deja puesta. @param {ViewStore} store @returns {ViewStore} */
export const withActive = ({ free, ...store }, id) => ({ ...store, active: id });
/** Ninguna puesta: los filtros quedan como están y ya nada dice que cambió. @param {ViewStore} store @returns {ViewStore} */
export const withoutView = (store) => ({ ...store, active: null, free: true });

/** Agrega una al final de las tuyas y la deja puesta. Si ya no cabe, no cambia nada. @param {ViewStore} store @param {FilterView} view */
export const addView = (store, view) => (isFull(store) ? store : withActive({ ...store, views: [...store.views, view] }, view.id));

/** Cambia una de las tuyas. @param {ViewStore} store @param {string} id @param {Partial<FilterView>} patch */
export const changeView = (store, id, patch) => ({ ...store, views: store.views.map((v) => (v.id === id ? { ...v, ...patch, id } : v)) });

/** La pasa un lugar antes (-1) o después (1). En la orilla se queda donde está. */
export function moveView(store, id, step) {
  const from = store.views.findIndex((v) => v.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= store.views.length) return store;
  const views = [...store.views];
  [views[from], views[to]] = [views[to], views[from]];
  return { ...store, views };
}

/** Borra una de las tuyas, o quita de la lista una de la app. Lo que se ve en el mapa no cambia; si era la puesta, sigues sin vista. @returns {ViewStore} */
export function removeView(store, id) {
  const rest = store.active === id ? withoutView(store) : store;
  if (isBuiltIn(id)) return { ...rest, gone: [...new Set([...(store.gone ?? []), id])] };
  return { ...rest, views: store.views.filter((v) => v.id !== id) };
}

/** Regresa a la lista las de la app que quitaste; con `id`, solo esa. @param {ViewStore} store @returns {ViewStore} */
export function restoreBuiltIn({ gone = [], ...store }, id = null) {
  const left = id ? gone.filter((g) => g !== id) : [];
  return left.length ? { ...store, gone: left } : store;
}

/** Regresa la que se quitó a su lugar, si todavía cabe y no se guardó otra con su id. @param {ViewStore} store @param {ViewStore} before cómo estaba */
export function putBackView(store, before, id) {
  const back = (s) => (before.active === id ? withActive(s, id) : s);
  if (isBuiltIn(id)) return back(restoreBuiltIn(store, id));
  const index = before.views.findIndex((v) => v.id === id);
  if (index < 0 || isFull(store) || store.views.some((v) => v.id === id)) return store;
  const views = [...store.views];
  views.splice(index, 0, before.views[index]);
  return back({ ...store, views });
}

// --- Cómo se ve su ficha ------------------------------------------------------------------------

/** ¿Sirve en esta dimensión? @param {FilterView} view @param {Dim} dim */
export const viewServes = (view, dim) => !view.dims || view.dims.includes(dim);

/** De los tipos de esta dimensión, los que muestra. @param {FilterView} view @param {string[]} types */
export const shownTypes = (view, types, settings) => types.filter((type) => isTypeOn(view.types, type, settings));

/**
 * Los dibujos de su mosaico: primero los que mejor la representan, luego los que solo salen en ella
 * (empiezan ocultos) y al final los demás.
 * @param {FilterView} view
 * @param {string[]} types  los de esta dimensión
 * @param {number} [max]
 */
export function mosaicTypes(view, types, settings, max = 4) {
  const rank = (type) => {
    const known = view.icons?.indexOf(type) ?? -1;
    if (known >= 0) return known;
    return defaultTypeOn(type, settings) ? 200 : 100;
  };
  return shownTypes(view, types, settings)
    .map((type, i) => ({ type, order: rank(type) + i / 100 }))
    .sort((a, b) => a.order - b.order)
    .slice(0, max)
    .map(({ type }) => type);
}

/** ¿Solo deja ver las que faltan por revisar? */
export const onlyShowsUnchecked = (view) => STRUCTURE_STATUS.every((s) => view.hidden.includes(s) !== (s === 'unchecked'));

/**
 * Lo que muestra aquí, en pocas palabras.
 * @param {FilterView} view
 * @param {{ dim: Dim, types: string[], settings: FilterState['settings'] }} here
 */
export function viewSummary(view, { dim, types, settings }) {
  if (!viewServes(view, dim)) return t('No aplica en el End');
  if (onlyShowsUnchecked(view)) return t('Solo sin revisar');
  if (!types.length) return '';
  const n = shownTypes(view, types, settings).length;
  if (!n) return view.slimes && dim === 'overworld' ? t('Chunks de slimes') : t('Sin estructuras');
  return tn(n, '{n} tipo', '{n} tipos');
}
