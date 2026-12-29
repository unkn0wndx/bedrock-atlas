import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexMarks, markKey } from './marks.mjs';
import { setNearest, startTool, stepNearest } from './map-tools.mjs';
import {
  biomeNotes,
  matchOptions,
  nearestCopyText,
  nearestCount,
  nearestFocus,
  nearestNoneText,
  nearestOptions,
  nearestRequest,
  nearestResult,
  nearestShapes,
  nearestStart,
  nearestSummary,
  nearestWantsMore,
  originPlaces,
  travelText,
  wantNotes,
} from './nearest-tool.mjs';
import { startSearch } from './nearest-search.mjs';
import { GROUP_MIN_BPP } from './pin-layout.mjs';

/** Los números van pegados a su palabra con un espacio que no se parte. */
const plain = (text) => text.replaceAll('\u00a0', ' ');
const world = { seed: '4242', genVersion: '1.21.60' };
const TYPES = ['village', 'igloo', 'amethyst_geode', 'mineshaft'];
const enabled = new Set(['village']);
const villages = (origin = { x: 0, z: 0 }) => setNearest(startTool('nearest', { origin }), { target: { kind: 'structure', id: 'village' } });

/** Una búsqueda que ya vio hasta `reach` y encontró esas posiciones. */
function seen(tool, found, { reach = 2000, done = false } = {}) {
  const s = startSearch(nearestRequest(tool, { world, dim: 'overworld' }));
  return tool.target.kind === 'biome' ? { ...s, reach, done, patches: found } : { ...s, reach, done, structures: found };
}
const ctx = (search, marks = [], orphans = []) => ({ search, marks: indexMarks(marks), orphanKeys: new Set(orphans) });
const mark = (predX, predZ, status, extra = {}) => ({ type: 'village', predX, predZ, status, realX: null, realZ: null, ...extra });
const coords = (r) => r.hits.map((h) => `${h.x},${h.z}`);

test('se ofrecen las estructuras y los biomas de la dimensión, por nombre', () => {
  const options = nearestOptions({ dim: 'overworld', genVersion: '1.21.60', types: TYPES, enabled });
  assert.deepEqual(options.filter((o) => o.kind === 'structure' && !o.want).map((o) => o.id), ['village', 'igloo', 'mineshaft']);
  assert.ok(options.some((o) => o.id === 'cherry_grove'));
  assert.ok(!options.some((o) => o.id === 'warped_forest'));
  assert.ok(options.findIndex((o) => o.kind === 'biome') > options.findLastIndex((o) => o.kind === 'structure'));
});

test('un tipo poco confiable solo se ofrece si está prendido en los filtros', () => {
  const ids = (on) => nearestOptions({ dim: 'overworld', genVersion: '1.21.60', types: TYPES, enabled: new Set(on) }).map((o) => o.id);
  assert.ok(!ids([]).includes('amethyst_geode'));
  assert.ok(ids(['amethyst_geode']).includes('amethyst_geode'));
});

test('buscar en la lista: sin acentos, en plural, por otro nombre o en inglés', () => {
  const options = nearestOptions({ dim: 'overworld', genVersion: '1.21.60', types: TYPES, enabled });
  const find = (text) => matchOptions(options, text).map((o) => o.id);
  assert.equal(find('aldeas')[0], 'village');
  assert.equal(find('oceano calido')[0], 'warm_ocean');
  assert.equal(find('cerezo')[0], 'cherry_grove');
  assert.equal(find('hongos')[0], 'mushroom_fields');
  assert.ok(find('jungla').includes('jungle'));
  assert.ok(find('deep dark').includes('deep_dark'));
  assert.deepEqual(find('zzz'), []);
  assert.equal(find('  ').length, options.length, 'sin nada escrito, todas');
});

test('lo que se pide al motor: la altura solo en los biomas', () => {
  assert.equal(nearestRequest(startTool('nearest', { origin: { x: 0, z: 0 } }), { world, dim: 'overworld' }), null);
  assert.equal(nearestRequest({ ...villages(), origin: null }, { world, dim: 'overworld' }), null);
  assert.equal(nearestRequest(villages(), { world, dim: 'overworld' }).y, undefined);
  const deep = setNearest(villages(), { target: { kind: 'biome', id: 'deep_dark' } });
  assert.equal(nearestRequest(deep, { world, dim: 'overworld' }).y, -51);
});

test('van de la más cercana a la más lejana; un empate siempre igual', () => {
  const tool = villages({ x: -100, z: -100 });
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 400, z: -100 }, { x: -100, z: 0 }, { x: -200, z: -100 }, { x: -100, z: -200 }])));
  assert.deepEqual(coords(r), ['-100,-200', '-200,-100', '-100,0', '400,-100']);
  assert.equal(plain(travelText(r.travel)), 'A 100 bloques hacia el norte');
});

test('"No existe" nunca sale y "Movida" sale donde está de verdad', () => {
  const tool = villages();
  const marks = [mark(100, 0, 'missing'), mark(200, 0, 'found', { realX: 0, realZ: 50 }), mark(300, 0, 'found')];
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 100, z: 0 }, { x: 200, z: 0 }, { x: 300, z: 0 }, { x: 400, z: 0 }]), marks));
  assert.deepEqual(coords(r), ['0,50', '300,0', '400,0']);
  assert.equal(r.hit.item.predX, 200, 'el detalle se abre con la posición predicha');
});

test('una corregida y completada sale en su lugar real aunque su predicción esté lejos', () => {
  const tool = villages();
  const far = [mark(9000, 0, 'completed', { realX: 60, realZ: 0 })];
  assert.deepEqual(coords(nearestResult(tool, ctx(seen(tool, [{ x: 500, z: 0 }]), far))), ['60,0', '500,0']);
});

test('una movida cuenta aunque su predicción esté más lejos de lo ya visto', () => {
  const tool = villages();
  const far = [mark(9000, 0, 'found', { realX: 60, realZ: 0 })];
  assert.deepEqual(coords(nearestResult(tool, ctx(seen(tool, [{ x: 500, z: 0 }]), far))), ['60,0', '500,0']);
});

test('"Solo sin revisar" salta las que ya tienen un estado, no las que solo tienen una nota', () => {
  const tool = setNearest(villages(), { onlyUnchecked: true });
  const marks = [mark(100, 0, 'found'), mark(200, 0, 'completed'), mark(300, 0, 'found', { realX: 10, realZ: 0 }), mark(400, 0, 'missing'), mark(500, 0, 'unchecked', { note: 'Ir con cama' })];
  const found = [100, 200, 300, 400, 500, 600].map((x) => ({ x, z: 0 }));
  assert.deepEqual(coords(nearestResult(tool, ctx(seen(tool, found), marks))), ['500,0', '600,0']);
});

test('una huérfana que ya encontraste sale; una sin revisar, no', () => {
  const tool = villages();
  const marks = [mark(50, 0, 'found'), mark(60, 0, 'unchecked'), mark(70, 0, 'missing')];
  const orphans = marks.map((m) => markKey('village', m.predX, m.predZ));
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 500, z: 0 }]), marks, orphans));
  assert.deepEqual(coords(r), ['50,0', '500,0']);
  assert.equal(r.hit.item.orphan, true);
});

test('la que agregaste cuenta aunque el motor no la vea, y la que ocultaste nunca sale', () => {
  const marks = [mark(50, 0, 'unchecked', { added: true, realX: 50, realZ: 0 }), mark(60, 0, 'hidden', { added: true }), mark(500, 0, 'hidden')];
  const search = (tool) => ctx(seen(tool, [{ x: 500, z: 0 }, { x: 700, z: 0 }]), marks, [markKey('village', 60, 0)]);
  const tool = villages();
  assert.deepEqual(coords(nearestResult(tool, search(tool))), ['50,0', '700,0']);
  const unchecked = setNearest(tool, { onlyUnchecked: true });
  assert.deepEqual(coords(nearestResult(unchecked, search(unchecked))), ['50,0', '700,0']);
});

test('una más lejos de lo ya visto espera al siguiente anillo', () => {
  const tool = villages();
  const corner = [{ x: 1900, z: 1900 }];
  assert.deepEqual(coords(nearestResult(tool, ctx(seen(tool, corner)))), []);
  assert.equal(nearestWantsMore(tool, ctx(seen(tool, corner))), true);
  assert.deepEqual(coords(nearestResult(tool, ctx(seen(tool, corner, { reach: 4000 })))), ['1900,1900']);
});

test('se busca uno más que el que se ve, y al final se para', () => {
  const tool = villages();
  const two = [{ x: 10, z: 0 }, { x: 20, z: 0 }];
  assert.equal(nearestWantsMore(tool, ctx(seen(tool, two))), false);
  const next = stepNearest(tool, 1, nearestCount(nearestResult(tool, ctx(seen(tool, two)))));
  assert.equal(next.at, 1);
  assert.equal(nearestWantsMore(next, ctx(seen(next, two))), true);
  assert.equal(nearestWantsMore(next, ctx(seen(next, two, { done: true }))), false);
});

test('si después del último no había otro, se queda en el último y lo dice', () => {
  const tool = { ...villages(), at: 2 };
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 10, z: 0 }, { x: 20, z: 0 }], { reach: 20_000, done: true })));
  assert.deepEqual([r.at, r.hit.x], [1, 20]);
  assert.equal(plain(nearestNoneText(tool, r)), 'No hay otro a menos de 20,000 bloques.');
});

test('sin ninguno dice hasta dónde se buscó', () => {
  const tool = setNearest(villages(), { onlyUnchecked: true });
  const r = nearestResult(tool, ctx(seen(tool, [], { reach: 20_000, done: true })));
  assert.equal(r.hit, null);
  assert.equal(plain(nearestNoneText(tool, r)), 'No hay ninguno sin revisar a menos de 20,000 bloques.');
  assert.match(plain(nearestSummary(tool, r)), /^Aldea: no hay a menos de 20,000 bloques/);
  assert.equal(nearestFocus(tool, r), null);
  assert.deepEqual(nearestShapes(tool, r).map((s) => s.id), ['origin']);
});

test('lo que se dibuja y se muestra: el encontrado al centro', () => {
  const tool = villages({ x: 0, z: 0 });
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 300, z: -400 }])));
  assert.deepEqual(nearestShapes(tool, r).map((s) => [s.id, s.variant]), [['way', 'guide'], ['hit', 'hit'], ['origin', 'origin']]);
  const f = nearestFocus(tool, r);
  const mid = (k) => (Math.min(...f.points.map((p) => p[k])) + Math.max(...f.points.map((p) => p[k]))) / 2;
  assert.deepEqual([mid('x'), mid('z')], [300, -400]);
  assert.equal(f.maxBpp, GROUP_MIN_BPP, 'por lejos que esté, su ícono se ve solo y no en un grupo');
  assert.equal(nearestCopyText(r.hit), '300 ~ -400');
  assert.equal(plain(nearestSummary(tool, r)), 'Aldea: a 500 bloques hacia el noreste');
});

test('si el punto de partida ya está ahí, no hay línea', () => {
  const tool = setNearest(villages({ x: 5, z: 5 }), { target: { kind: 'biome', id: 'desert' } });
  const r = nearestResult(tool, ctx(seen(tool, [{ x: 5, z: 5, distance: 0, onMap: true }])));
  assert.equal(travelText(r.travel), 'Justo en ese punto');
  assert.deepEqual(nearestShapes(tool, r).map((s) => s.id), ['hit']);
});

test('avisos de los biomas: a qué altura se buscó y con cuánto detalle', () => {
  const biome = (id) => ({ kind: 'biome', id });
  const hit = (distance, onMap) => ({ key: 'k', x: 0, z: 0, distance, onMap });
  assert.deepEqual(biomeNotes({ kind: 'structure', id: 'village' }, hit(1, false)), []);
  assert.deepEqual(biomeNotes(biome('desert'), hit(100, true)), []);
  assert.match(biomeNotes(biome('stony_peaks'), hit(100, false))[0], /muestra ahí la cueva/);
  assert.match(biomeNotes(biome('deep_dark'), null)[0], /en Y -51, la altura de las ciudades antiguas/);
  assert.match(biomeNotes(biome('lush_caves'), null)[0], /en Y 0, la altura donde más hay/);
  assert.equal(biomeNotes(biome('lush_caves'), hit(100, false)).length, 2);
  assert.match(biomeNotes(biome('desert'), hit(5000, true))[0], /menos detalle/);
  assert.ok(biomeNotes(biome('ice_caves'), null).some((n) => n.includes('26.70')));
});

test('abre desde "Tú" si estás en esta dimensión; si no, desde el centro del mapa', () => {
  const center = { x: 1, z: 2 };
  const me = { dim: 'nether', x: 50, z: 60 };
  assert.deepEqual(nearestStart(me, 'nether', center), { origin: { x: 50, z: 60 }, originId: 'me' });
  assert.deepEqual(nearestStart(me, 'overworld', center), { origin: center, originId: 'center' });
  assert.deepEqual(nearestStart(null, 'overworld', center), { origin: center, originId: 'center' });
});

test('de dónde partir: "Tú" y los marcadores de esta dimensión', () => {
  const markers = [{ id: 'a', name: 'Base', dim: 'overworld', x: 1, z: 2 }, { id: 'b', name: ' ', dim: 'nether', x: 3, z: 4 }];
  const me = { dim: 'overworld', x: 9, z: 9 };
  assert.deepEqual(originPlaces(me, markers, 'overworld').map((p) => p.label), ['Tú', 'Base']);
  assert.deepEqual(originPlaces(me, markers, 'nether').map((p) => p.label), ['Sin nombre']);
  assert.deepEqual(originPlaces(null, markers, 'end'), []);
});

test('con una condición: se piden aparte las que corregiste y solo cuentan las que se vieron por dentro', () => {
  const tool = setNearest(villages(), { target: { kind: 'structure', id: 'village', want: 'weaponsmith' } });
  const marks = indexMarks([mark(5000, 0, 'found', { realX: 100, realZ: 0 }), mark(300, 0, 'found'), mark(700, 0, 'found', { realX: 50, realZ: 0 })]);
  const orphanKeys = new Set([markKey('village', 700, 0)]);
  const request = nearestRequest(tool, { world, dim: 'overworld', marks, orphanKeys });
  assert.deepEqual([request.want, request.extra], ['weaponsmith', [{ x: 5000, z: 0 }]]);
  const search = { ...startSearch(request), reach: 2000, structures: [{ x: 5000, z: 0 }, { x: 900, z: 0 }], unknown: 1 };
  assert.deepEqual(coords(nearestResult(tool, { search, marks, orphanKeys })), ['100,0', '900,0']);
  assert.equal(wantNotes(tool.target, search).length, 2);
  assert.deepEqual(wantNotes({ kind: 'structure', id: 'village' }, search), []);
  for (const want of [undefined, /** @type {const} */ ('spiders')]) assert.match(wantNotes({ kind: 'structure', id: 'dungeon', want }, null).join(' '), /posible, no seguro/);
});

test('las condiciones se ofrecen junto a su tipo, y no con generaciones viejas', () => {
  const wants = (genVersion) => nearestOptions({ dim: 'overworld', genVersion, types: TYPES, enabled }).filter((o) => o.want).map((o) => o.want);
  assert.deepEqual(wants('1.21.60').sort(), ['basement', 'weaponsmith', 'zombie']);
  assert.deepEqual(wants('1.17'), []);
});
