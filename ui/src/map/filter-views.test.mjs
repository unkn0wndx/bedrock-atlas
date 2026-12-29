import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRUCTURE_STATUS } from '../../../core/api/contract.mjs';
import { LOOT_ITEMS } from '../../../core/guides/loot/items.mjs';
import { whereToGet } from '../../../core/guides/loot/plan.mjs';
import {
  BUILT_IN_VIEWS,
  LOOT_TYPES,
  MAX_VIEWS,
  NO_VIEWS,
  VIEW_NAME_MAX,
  addView,
  allViews,
  applyView,
  captureView,
  changeView,
  currentView,
  findView,
  forgottenParts,
  isFull,
  matchesView,
  mosaicTypes,
  moveView,
  nameProblem,
  parseFilterViews,
  putBackView,
  removeView,
  restoreBuiltIn,
  serializeFilterViews,
  settingsMatch,
  shownTypes,
  viewSettings,
  viewSummary,
  withActive,
  withoutView,
} from './filter-views.mjs';
import { onlyUnchecked } from './marks.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';
import { DEFAULT_MAP_LAYERS, hideAllTypes, isTypeOn, setType, showAllTypes, toggleType } from './type-filter.mjs';

const SURFACE = ['village', 'pillager_outpost', 'desert_pyramid', 'monument', 'trial_chambers', 'ruined_portal', 'mineshaft', 'buried_treasure', 'dungeon', 'amethyst_geode'];
const NETHER = ['fortress', 'bastion_remnant', 'ruined_portal_nether'];
const END = ['end_city'];
const HERE = { overworld: SURFACE, nether: NETHER, end: END };

/** Recién instalada la app. */
const fresh = (changes = {}) => ({
  choices: {},
  hidden: new Set(['hidden']),
  layers: { ...DEFAULT_MAP_LAYERS },
  highlight: null,
  settings: { showUnreliable: false, showTerrain: false, showRealMap: true, showSlimeChunks: false },
  real: false,
  ...changes,
});
/** Pone una vista de verdad: lo de aquí y los ajustes, como lo hace use-filter-views.js. */
const put = (view, state) => ({ ...state, ...applyView(view, state), settings: { ...state.settings, ...viewSettings(view, state.real) } });
const app = (id) => findView(NO_VIEWS, `app-${id}`);
const own = (id, changes = {}) => ({ ...captureView(fresh(), { id, name: `Vista ${id}` }), ...changes });

test('recién instalada, lo que se ve es «Lo principal»', () => {
  const { view, changed } = currentView(NO_VIEWS, fresh());
  assert.deepEqual([view.id, changed], ['app-main', false]);
  assert.equal(currentView(NO_VIEWS, fresh({ settings: null })).view, null, 'sin los ajustes todavía no se sabe');
  assert.equal(currentView(NO_VIEWS, fresh({ choices: { village: false } })).view, null, 'con filtros de antes, ninguna');
});

test('al poner una vista queda puesta, vengas de donde vengas', () => {
  const messy = fresh({
    choices: { village: false, mineshaft: true, amethyst_geode: true, fortress: false },
    hidden: new Set(['found', 'hidden']),
    layers: { markers: false, spawn: false, grid: true },
    highlight: 'cherry_grove',
    settings: { showUnreliable: false, showTerrain: true, showRealMap: false, showSlimeChunks: true },
    real: true,
  });
  for (const view of [...BUILT_IN_VIEWS(), own('a'), own('b', { style: 'real' }), own('c', { style: 'terrain', slimes: true, highlight: 'swamp' })]) {
    const after = put(view, messy);
    assert.ok(matchesView(view, after), view.name);
    assert.deepEqual(currentView({ active: view.id, views: [own('a'), own('b', { style: 'real' }), own('c', { style: 'terrain', slimes: true, highlight: 'swamp' })] }, after).changed, false);
  }
});

test('las de la app son distintas entre sí', () => {
  for (const a of BUILT_IN_VIEWS()) for (const b of BUILT_IN_VIEWS()) assert.equal(matchesView(a, put(b, fresh())), a.id === b.id, `${a.id} y ${b.id}`);
});

test('cada cambio a mano hace que la vista diga que cambió, y volver a ponerla lo quita', () => {
  const view = own('a');
  const store = { active: 'a', views: [view] };
  const base = fresh();
  assert.equal(currentView(store, base).changed, false);
  const touched = [
    { choices: toggleType({}, 'village', base.settings) },
    { choices: { cueva_de_hielo: false } },
    { choices: { amethyst_geode: true } },
    { hidden: onlyUnchecked() },
    { layers: { ...base.layers, grid: true } },
    { highlight: 'desert' },
    { settings: { ...base.settings, showSlimeChunks: true } },
    { settings: { ...base.settings, showTerrain: true } },
  ];
  for (const change of touched) {
    const state = fresh(change);
    const now = currentView(store, state);
    assert.deepEqual([now.view.id, now.changed], ['a', true], JSON.stringify(change));
    assert.equal(currentView(store, put(view, state)).changed, false);
  }
});

test('las de la app no tocan la cuadrícula ni el estilo del mapa', () => {
  const mine = fresh({ layers: { ...DEFAULT_MAP_LAYERS, grid: true }, settings: { showUnreliable: false, showTerrain: true, showRealMap: false, showSlimeChunks: false }, real: true });
  for (const view of BUILT_IN_VIEWS()) {
    const after = put(view, mine);
    assert.equal(after.layers.grid, true);
    assert.deepEqual([after.settings.showTerrain, after.settings.showRealMap], [true, false]);
  }
  assert.equal(currentView(withActive(NO_VIEWS, 'app-loot'), put(app('loot'), mine)).changed, false);
});

test('un tipo nuevo del motor sale en una vista guardada antes', () => {
  const lonely = hideAllTypes({}, SURFACE, fresh().settings);
  const view = own('a', { types: setType(lonely, 'village', true, fresh().settings) });
  assert.deepEqual(shownTypes(view, [...SURFACE, 'cueva_de_hielo'], fresh().settings), ['village', 'cueva_de_hielo']);
  assert.deepEqual(shownTypes(app('loot'), ['village', 'cueva_de_hielo'], fresh().settings), ['cueva_de_hielo']);
});

test('un tipo que ya no existe no estorba', () => {
  const view = own('a', { types: { torre_vieja: false, village: false } });
  const after = put(view, fresh());
  assert.ok(matchesView(view, after));
  assert.deepEqual(mosaicTypes(view, SURFACE, after.settings, 2), ['pillager_outpost', 'desert_pyramid']);
});

test('una vista con mapa real no sale cambiada en un mundo que no lo tiene', () => {
  const view = own('a', { style: 'real' });
  const store = { active: 'a', views: [view] };
  assert.equal(currentView(store, put(view, fresh({ real: true }))).changed, false);
  assert.equal(currentView(store, fresh({ real: false })).changed, false);
  assert.equal(currentView(store, fresh({ real: false, settings: { ...fresh().settings, showTerrain: true } })).changed, false);
  assert.equal(currentView(store, fresh({ real: true, settings: { ...fresh().settings, showRealMap: false } })).changed, true);
});

test('donde no hay mapa real, el relieve no apaga el de los otros mundos', () => {
  const view = own('a', { style: 'terrain' });
  assert.deepEqual(viewSettings(view, false), { showSlimeChunks: false, showTerrain: true });
  assert.deepEqual(viewSettings(view, true), { showSlimeChunks: false, showTerrain: true, showRealMap: false });
  assert.equal(settingsMatch({ showRealMap: true }, {}), true, 'encendido por defecto');
});

test('lo que se guarda es lo que está puesto', () => {
  const state = fresh({
    choices: { village: false, amethyst_geode: true },
    hidden: onlyUnchecked(),
    layers: { markers: false, spawn: true, grid: true },
    highlight: 'swamp',
    settings: { showUnreliable: false, showTerrain: true, showRealMap: false, showSlimeChunks: true },
    real: true,
  });
  const view = captureView(state, { id: 'x', name: '  Granja \n de slimes ' });
  assert.equal(view.name, 'Granja de slimes');
  assert.equal(view.style, 'terrain');
  assert.ok(matchesView(view, state));
  const [read] = parseFilterViews(serializeFilterViews({ active: 'x', views: [view] })).views;
  assert.deepEqual(read, view, 'se lee igual que como se guardó');
});

test('las poco confiables y el bioma de la vista puesta regresan al volver al mapa', () => {
  const settings = fresh().settings;
  const view = own('a', { types: { village: false, amethyst_geode: true }, highlight: 'swamp' });
  const back = forgottenParts(view, fresh({ choices: { village: false } }));
  assert.deepEqual(back, { choices: { village: false, amethyst_geode: true }, highlight: 'swamp' });
  assert.equal(forgottenParts(view, fresh(back)), null, 'ya está puesta');
  assert.equal(forgottenParts(view, fresh({ choices: {} })), null, 'cambió algo más: se respeta');
  assert.equal(forgottenParts(view, fresh({ choices: { village: false }, highlight: 'desert' })), null, 'el bioma que se eligió, también');
  // Con el ajuste prendido, «Botín» las apaga y tampoco se guardan.
  const on = { ...settings, showUnreliable: true };
  const loot = put(app('loot'), fresh({ settings: on }));
  assert.equal(isTypeOn(loot.choices, 'ravine', on), false);
  const later = { ...loot, choices: Object.fromEntries(Object.entries(loot.choices).filter(([type]) => type !== 'ravine' && type !== 'lavalake' && type !== 'amethyst_geode')) };
  assert.equal(isTypeOn(forgottenParts(app('loot'), later).choices, 'ravine', on), false);
});

test('leer lo guardado tolera basura y conserva lo que se entiende', () => {
  for (const text of [null, '', 'no es json', '[]', '7', '{"views":{}}', '{"views":[null,3,"a"]}']) assert.deepEqual(parseFilterViews(text), { active: null, views: [] }, String(text));
  const store = parseFilterViews(
    JSON.stringify({
      active: 'no-existe',
      views: [
        { id: 'rota', name: 'Rota', types: { village: false, monument: 'no', 'Mal Tipo': true }, hidden: ['found', 'otro'], layers: { grid: true, markers: 'x' }, slimes: 'sí', style: 'acuarela', highlight: 5 },
        { id: 'rota', name: 'Repetida' },
        { id: 'sin-nombre', name: '   ' },
        { id: 'Mal Id', name: 'Otra' },
        { id: 'app-main', name: 'Se hace pasar por una de la app' },
        { id: 'larga', name: 'x'.repeat(200) },
      ],
    }),
  );
  assert.equal(store.active, null);
  assert.deepEqual(store.views.map((v) => v.id), ['rota', 'larga']);
  assert.deepEqual(store.views[0], { id: 'rota', name: 'Rota', types: { village: false }, hidden: ['found'], layers: { markers: true, spawn: true, grid: true }, slimes: false, highlight: null });
  assert.equal(store.views[1].name.length, VIEW_NAME_MAX);
  assert.deepEqual(store.views[1].hidden, ['hidden'], 'sin decirlo, lo oculto sigue oculto');
  assert.equal(parseFilterViews('{"active":"app-loot"}').active, 'app-loot');
  assert.equal(parseFilterViews(serializeFilterViews({ ...NO_VIEWS, changed: true })).changed, true);
});

test('caben 12 propias, y las de más no se leen', () => {
  let store = NO_VIEWS;
  for (let i = 0; i < MAX_VIEWS + 3; i++) store = addView(store, own(`v${i}`));
  assert.equal(store.views.length, MAX_VIEWS);
  assert.equal(isFull(store), true);
  assert.equal(store.active, `v${MAX_VIEWS - 1}`, 'la que no cupo no queda puesta');
  const many = { active: null, views: Array.from({ length: 40 }, (_, i) => own(`v${i}`)) };
  assert.equal(parseFilterViews(serializeFilterViews(many)).views.length, MAX_VIEWS);
});

test('ordenar, renombrar, borrar y deshacer', () => {
  const ids = (s) => s.views.map((v) => v.id).join('');
  const store = { active: 'b', views: [own('a'), own('b'), own('c')] };
  assert.equal(ids(moveView(store, 'a', 1)), 'bac');
  assert.equal(moveView(store, 'a', -1), store);
  assert.equal(moveView(store, 'c', 1), store);
  assert.equal(moveView(store, 'app-main', 1), store);
  assert.equal(findView(changeView(store, 'b', { name: 'Otra', id: 'z' }), 'b').name, 'Otra');
  const without = removeView(store, 'b');
  assert.deepEqual([ids(without), without.active, without.free], ['ac', null, true], 'era la puesta: sigues sin vista');
  assert.deepEqual(putBackView(without, store, 'b'), store);
  // Si mientras tanto se puso otra, esa sigue puesta… salvo que la borrada fuera la puesta.
  assert.equal(putBackView(withActive(removeView(store, 'a'), 'c'), store, 'a').active, 'c');
  assert.equal(putBackView(store, store, 'b'), store, 'ya está: no se repite');
  assert.deepEqual(allViews(store).map((v) => v.id).slice(0, 4), ['a', 'b', 'c', 'app-main']);
});

test('las de la app se quitan de la lista y se regresan, sin perder las tuyas', () => {
  const ids = (s) => allViews(s).map((v) => v.id);
  const store = { active: 'app-loot', views: [own('a')] };
  const without = removeView(store, 'app-loot');
  assert.deepEqual([without.active, without.gone], [null, ['app-loot']]);
  assert.deepEqual(ids(without), ['a', 'app-main', 'app-all', 'app-left', 'app-trade']);
  assert.deepEqual(removeView(without, 'app-loot').gone, ['app-loot'], 'no se repite');
  assert.deepEqual(putBackView(without, store, 'app-loot'), store, 'deshacer');
  // Lo demás que se hace con las tuyas no las regresa.
  const both = removeView(without, 'app-all');
  for (const s of [addView(both, own('b')), removeView(both, 'a'), moveView(both, 'a', 1), changeView(both, 'a', { name: 'Otra' }), withActive(both, 'a'), putBackView(removeView(both, 'a'), both, 'a')]) assert.deepEqual(s.gone, ['app-loot', 'app-all']);
  assert.deepEqual(putBackView(both, without, 'app-all').gone, ['app-loot'], 'deshacer solo regresa la última');
  assert.deepEqual(restoreBuiltIn(both), { active: null, free: true, views: [own('a')] });
  // Se guarda, y lo que no se entiende se ignora.
  assert.deepEqual(parseFilterViews(serializeFilterViews(both)).gone, ['app-all', 'app-loot']);
  assert.deepEqual(parseFilterViews('{"active":"app-loot","gone":["app-loot","otra",3]}'), { active: null, views: [], gone: ['app-loot'] });
  assert.equal('gone' in parseFilterViews('{"gone":"app-loot"}'), false);
  // Su nombre queda libre, y ya no se reconoce sola.
  assert.equal(nameProblem('Botín', without), null);
  assert.equal(currentView(removeView(NO_VIEWS, 'app-main'), fresh()).view, null);
  // Sin ninguna, la lista queda vacía.
  const none = BUILT_IN_VIEWS().reduce((s, v) => removeView(s, v.id), NO_VIEWS);
  assert.deepEqual(allViews(none), []);
});

test('se puede seguir sin vista, y nada se pone solo ni dice que cambió', () => {
  const store = withoutView({ active: 'app-main', views: [own('a')] });
  for (const state of [fresh(), fresh({ choices: { village: false } })]) assert.deepEqual(currentView(store, state), { view: null, changed: false });
  assert.deepEqual(parseFilterViews(serializeFilterViews(store)), store, 'se recuerda');
  assert.deepEqual(withActive(store, 'a'), { active: 'a', views: [own('a')] }, 'poner una lo quita');
  assert.equal('free' in addView(store, own('b')), false, 'guardar una la deja puesta');
  assert.equal('free' in parseFilterViews('{"active":"app-loot","free":true}'), false);
});

test('«Mis estructuras» va en las vistas nuevas; las de la app y las de antes no la tocan', () => {
  const on = fresh({ layers: { ...DEFAULT_MAP_LAYERS, mine: true } });
  for (const view of BUILT_IN_VIEWS()) assert.equal(put(view, on).layers.mine, true, view.id);
  const [old] = parseFilterViews('{"views":[{"id":"a","name":"De antes","layers":{"markers":true,"spawn":true,"grid":false}}]}').views;
  assert.equal(put(old, on).layers.mine, true);
  assert.ok(matchesView(old, put(old, on)));
  const mine = captureView(on, { id: 'b', name: 'Con las mías' });
  assert.equal(put(mine, fresh()).layers.mine, true);
  assert.equal(matchesView(mine, fresh()), false);
});

test('un nombre no puede faltar ni repetirse', () => {
  const store = { active: null, views: [own('a')] };
  assert.match(nameProblem('  ', store), /Escribe un nombre/);
  assert.match(nameProblem(' vista A ', store), /Ya hay/);
  assert.match(nameProblem('botín', store), /Ya hay/);
  assert.equal(nameProblem('Vista a', store, 'a'), null, 'el suyo sí');
  assert.equal(nameProblem('Solo aldeas', store), null);
});

test('«Todo» es lo mismo que «Mostrar todas» en las tres dimensiones', () => {
  const { settings } = fresh();
  const choices = Object.values(HERE).reduce((c, types) => showAllTypes(c, types, settings), {});
  assert.ok(matchesView(app('all'), fresh({ choices })));
});

test('las de la app sirven en cada dimensión, o dicen en cuál no', () => {
  const { settings } = fresh();
  for (const view of BUILT_IN_VIEWS()) {
    for (const [dim, types] of Object.entries(HERE)) {
      const summary = viewSummary(view, { dim, types, settings });
      if (view.dims && !view.dims.includes(dim)) assert.match(summary, /No aplica/);
      else assert.ok(shownTypes(view, types, settings).length > 0, `${view.id} no muestra nada en ${dim}`);
      assert.ok(mosaicTypes(view, types, settings).length > 0, `${view.id} no tiene dibujos en ${dim}`);
    }
    for (const type of [...Object.keys(view.types), ...(view.icons ?? [])]) assert.ok(STRUCTURE_TYPES()[type], type);
    assert.ok(view.name.length <= VIEW_NAME_MAX);
  }
  assert.deepEqual(shownTypes(app('trade'), SURFACE, settings), ['village']);
  assert.deepEqual(shownTypes(app('trade'), NETHER, settings), ['bastion_remnant']);
});

test('«Botín» son las que en un cofre o bóveda dan, al menos 1 de cada 20 veces, algo que no se fabrica', () => {
  const crafted = (item) => (item.other ?? []).some((o) => /fabrica/.test(o.text));
  const worth = new Set();
  for (const item of LOOT_ITEMS()) {
    if (!(item.group === 'trims' || (item.group === 'treasure' && !crafted(item)))) continue;
    for (const place of whereToGet(item.id, null).groups) {
      const good = place.rows.some((row) => ['chest', 'vault'].includes(row.kind) && row.chance >= 0.05);
      if (good) for (const p of place.places) if (p.kind === 'structure') worth.add(p.id);
    }
  }
  assert.deepEqual([...LOOT_TYPES].sort(), [...worth].sort());
});

test('el mosaico empieza por lo que distingue a la vista', () => {
  const { settings } = fresh();
  assert.deepEqual(mosaicTypes(app('all'), SURFACE, settings, 3), ['mineshaft', 'village', 'buried_treasure']);
  assert.deepEqual(mosaicTypes(own('a', { types: { mineshaft: true } }), SURFACE, settings, 2), ['mineshaft', 'village'], 'lo que empieza oculto, primero');
  assert.deepEqual(mosaicTypes(own('a', { types: hideAllTypes({}, SURFACE, settings) }), SURFACE, settings), []);
});

test('la ficha dice qué muestra aquí', () => {
  const { settings } = fresh();
  const here = { dim: 'overworld', types: SURFACE, settings };
  assert.equal(viewSummary(app('left'), here), 'Solo sin revisar');
  assert.equal(viewSummary(app('trade'), here), '1 tipo');
  assert.equal(viewSummary(app('main'), here), '6 tipos');
  assert.equal(viewSummary(own('a', { types: hideAllTypes({}, SURFACE, settings) }), here), 'Sin estructuras');
  const slimes = own('b', { slimes: true, types: hideAllTypes(hideAllTypes({}, SURFACE, settings), NETHER, settings) });
  assert.equal(viewSummary(slimes, here), 'Chunks de slimes');
  assert.equal(viewSummary(slimes, { ...here, dim: 'nether', types: NETHER }), 'Sin estructuras');
  assert.equal(viewSummary(app('main'), { ...here, types: [] }), '', 'todavía no se sabe');
  assert.deepEqual(new Set(app('left').hidden), new Set(STRUCTURE_STATUS.filter((s) => s !== 'unchecked')));
});
