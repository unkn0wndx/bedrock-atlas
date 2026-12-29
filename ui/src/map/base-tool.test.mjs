import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startBase } from './base-search.mjs';
import {
  BASE_IDEAS,
  SEA,
  baseCopyText,
  baseFocus,
  baseIdeas,
  baseMarker,
  baseNotes,
  baseOptions,
  baseRequest,
  baseResult,
  baseShapes,
  baseStart,
  baseSummary,
  baseWantsMore,
  noPlaceText,
  placeVerdict,
  thingText,
} from './base-tool.mjs';
import { MAX_WISHES, addWish, pickPoint, setBase, showPlace, startTool, typePoint, waitFor } from './map-tools.mjs';
import { indexMarks, markKey } from './marks.mjs';
import { matchOptions } from './nearest-tool.mjs';

/** Los números van pegados a su palabra con un espacio que no se parte. */
const plain = (text) => text.replaceAll('\u00a0', ' ');
const world = { seed: '4242', genVersion: '1.21.60' };
const village = { kind: 'structure', id: 'village' };
const mansion = { kind: 'structure', id: 'mansion' };
const sea = { kind: 'biome', id: SEA };
const tool = setBase(startTool('base', { origin: { x: 0, z: 0 }, originId: 'spawn' }), { wishes: [village, sea] });
const marksCtx = (marks = [], orphans = []) => ({ marks: indexMarks(marks), orphanKeys: new Set(orphans) });
const mark = (type, predX, predZ, status, extra = {}) => ({ type, predX, predZ, status, realX: null, realZ: null, ...extra });

/** Un lugar como lo da la búsqueda. */
const spot = (x, z, near) => ({ x, z, distance: Math.hypot(x, z), biome: 'plains', near });
const near = (x, z, met = true, key) => ({ x, z, met, distance: 0, ...(key && { key: markKey(key, x, z) }) });
const found = (t, spots, extra = {}) => ({ ...startBase(baseRequest(t, { world, dim: 'overworld', ...marksCtx() })), spots, complete: true, done: true, reach: 2000, ...extra });
const two = found(tool, [spot(0, -300, [near(100, -300, true, 'village'), near(0, -500)]), spot(0, 900, [near(0, 1000, true, 'village'), near(0, 700)])]);

test('no se pide una mazmorra: calcularlas en un área tan grande tardaría minutos', () => {
  const options = baseOptions({ dim: 'overworld', genVersion: '26.60', types: ['village', 'dungeon'], enabled: new Set(['dungeon']) });
  assert.ok(options.some((o) => o.id === 'village') && !options.some((o) => o.id === 'dungeon'));
});

test('se ofrece lo mismo que en "Lo más cercano" y el mar, que se encuentra escribiendo "mar"', () => {
  const options = baseOptions({ dim: 'overworld', genVersion: '1.21.60', types: ['village', 'trial_chambers'], enabled: new Set(['village']) });
  assert.equal(matchOptions(options, 'mar')[0].id, SEA);
  assert.deepEqual(baseIdeas(options).map((i) => i.id), BASE_IDEAS().map((i) => i.id));
  const old = baseOptions({ dim: 'overworld', genVersion: '1.16', types: ['village'], enabled: new Set() });
  assert.deepEqual(baseIdeas(old).map((i) => i.id), ['village-sea', 'village-snow'], 'sin lo que ese mundo no tiene');
});

test('empieza en "Tú" si estás en la superficie; si no, en el spawn, y si no se sabe, en el centro', () => {
  const [spawn, center] = [{ x: 8, z: 9 }, { x: 70, z: 80 }];
  assert.deepEqual(baseStart({ dim: 'overworld', x: 1, z: 2 }, spawn, center), { origin: { x: 1, z: 2 }, originId: 'me' });
  assert.deepEqual(baseStart({ dim: 'nether', x: 1, z: 2 }, spawn, center), { origin: spawn, originId: 'spawn' });
  assert.deepEqual(baseStart(null, null, center), { origin: center, originId: 'center' });
});

test('se piden hasta cinco cosas, sin repetir, y cualquier cambio vuelve al primer lugar', () => {
  let t = showPlace(tool, 3);
  assert.equal(addWish(t, village), t);
  assert.equal(setBase(t, { near: 250 }).at, 0);
  for (const id of ['igloo', 'mineshaft', 'trial_chambers', 'shipwreck']) t = addWish(t, { kind: 'structure', id });
  assert.equal(t.wishes.length, MAX_WISHES);
  assert.equal(t.at, 0);
  const picked = pickPoint(waitFor(t, 'origin'), { x: 5.7, z: -3.2 });
  assert.deepEqual([picked.origin, picked.originId, picked.waiting], [{ x: 5, z: -4 }, null, null]);
  assert.deepEqual(typePoint(t, 'origin', { x: 9, z: 9 }).origin, { x: 9, z: 9 });
});

test('lo que se pide de adentro se queda al agregarlo: "Aldea" y "Aldea de zombis" son dos cosas', () => {
  const options = baseOptions({ dim: 'overworld', genVersion: '1.21.60', types: ['village', 'igloo'], enabled: new Set() });
  const zombies = options.find((o) => o.want === 'zombie');
  const t = addWish(tool, zombies);
  assert.deepEqual(t.wishes, [village, sea, { ...village, want: 'zombie' }]);
  assert.equal(addWish(t, zombies), t, 'sin repetir');
  const r = baseRequest(t, { world, dim: 'overworld', ...marksCtx() });
  assert.deepEqual([r.wishes[0].want, r.wishes[2].want, Object.keys(r.fixes)], [undefined, 'zombie', ['village']]);

  const search = found(t, [spot(0, 0, [near(100, 0, true, 'village'), near(0, 200), near(300, 0, true, 'village')])], { unknown: 2 });
  const res = baseResult(t, { search, ...marksCtx() });
  const notes = baseNotes(res.place, res.unknown).map(plain);
  assert.ok(notes.includes('De 2 no se sabe qué hay adentro: no se cuentan.'));
  assert.ok(notes.includes('Aldea de zombis: sale del cálculo, no de tu partida.'));
  assert.ok(!notes.some((n) => n.startsWith('Aldea:')));
  assert.match(baseMarker(res.place).note, /Aldea de zombis · A 300 bloques/);
  assert.deepEqual([baseNotes(null, 1).length, baseNotes(null).length], [1, 0]);
});

test('la búsqueda lleva tus marcas: lo que no existe se salta y lo corregido va donde está', () => {
  const ctx = marksCtx([
    mark('village', 10, 10, 'missing'),
    mark('village', 500, 0, 'found', { realX: 540, realZ: 8 }),
    mark('village', 900, 0, 'found'),
    mark('village', 1300, 0, 'found'),
    mark('igloo', 0, 0, 'missing'),
  ], [markKey('village', 1300, 0)]);
  const r = baseRequest(tool, { world, dim: 'overworld', ...ctx });
  assert.deepEqual(r.fixes, {
    village: {
      skip: [markKey('village', 10, 10), markKey('village', 1300, 0), markKey('village', 500, 0)].sort(),
      add: [{ key: markKey('village', 1300, 0), x: 1300, z: 0 }, { key: markKey('village', 500, 0), x: 540, z: 8 }],
    },
  });
  assert.ok(r.wishes[1].biomes.includes('ocean') && r.wishes[1].wide > 1);
  for (const [t, dim] of [[tool, 'nether'], [setBase(tool, { wishes: [] }), 'overworld'], [{ ...tool, origin: null }, 'overworld']]) {
    assert.equal(baseRequest(t, { world, dim, ...ctx }), null);
  }
});

test('la búsqueda cuenta las que agregaste; una que ocultaste sigue ahí, y una huérfana oculta no', () => {
  const ctx = marksCtx([
    mark('village', 7, 7, 'unchecked', { added: true, realX: 9, realZ: 9 }),
    mark('village', 500, 0, 'hidden'),
    mark('village', 1300, 0, 'hidden'),
  ], [markKey('village', 1300, 0)]);
  const key = markKey('village', 7, 7);
  assert.deepEqual(baseRequest(tool, { world, dim: 'overworld', ...ctx }).fixes.village, { skip: [key], add: [{ key, x: 9, z: 9 }] });
});

test('un lugar que cumple dice a cuánto y hacia dónde queda cada cosa', () => {
  const r = baseResult(tool, { search: two, ...marksCtx([mark('village', 100, -300, 'completed')]) });
  assert.equal(plain(placeVerdict(tool, r)), 'Todo queda a 500 bloques o menos.');
  assert.deepEqual(r.place.things.map((x) => plain(thingText(x, r))), ['A 100 bloques hacia el este', 'A 200 bloques hacia el norte']);
  assert.equal(r.place.things[0].item.status, 'completed');
  assert.equal(plain(baseSummary(tool, r)), 'Lugar 1 de 2: a 300 bloques hacia el norte');
  assert.equal(baseCopyText(r.place), '0 ~ -300');
  const shapes = baseShapes(tool, r);
  assert.deepEqual(shapes.filter((s) => s.variant === 'place').map((s) => [s.text, s.step]), [['2', 1]]);
  assert.equal(shapes.at(-1).variant, 'base', 'nada tapa el lugar');
  const second = baseResult(showPlace(tool, 1), { search: two, ...marksCtx() });
  assert.equal(second.place.z, 900);
  assert.notEqual(baseFocus(tool, r).key, baseFocus(tool, second).key);
});

test('si nada cumple todo, dice qué falta; si no hay, también', () => {
  const partial = found(tool, [spot(0, 0, [near(100, 0, true, 'village'), near(3000, 0, false)])], { complete: false });
  const r = baseResult(tool, { search: partial, ...marksCtx() });
  assert.equal(placeVerdict(tool, r), 'Ningún lugar cumple todo. Este es de los que más se acercan; le falta: Mar.');
  assert.ok(baseShapes(tool, r).some((s) => s.variant === 'link-maybe'));
  assert.ok(baseFocus(tool, r).points.every((p) => Math.abs(p.x) < 1000), 'lo lejano no aleja el mapa');

  const none = baseResult(tool, { search: found(tool, [], { complete: false, absent: [0, 1] }), ...marksCtx() });
  assert.equal(plain(noPlaceText(none)), 'No hay a menos de 10,000 bloques: Aldea y Mar.');
  assert.equal(baseFocus(tool, none), null);
  const wet = baseResult(tool, { search: found(tool, [], { complete: false }), ...marksCtx() });
  assert.match(noPlaceText(wet), /No hay tierra/);
});

test('lo que depende del terreno puede no existir, hasta que digas que está', () => {
  const t = setBase(tool, { wishes: [mansion] });
  const search = found(t, [spot(0, 0, [near(100, 0, true, 'mansion')])]);
  const place = (marks) => baseResult(t, { search, ...marksCtx(marks) }).place;
  assert.equal(place([]).things[0].maybe, true);
  assert.match(baseNotes(place([]))[0], /Puede no existir/);
  assert.match(baseMarker(place([])).note, /Puede no existir/);
  assert.equal(place([mark('mansion', 100, 0, 'found')]).things[0].maybe, false);
  assert.equal(place([mark('mansion', 100, 0, 'hidden')]).things[0].maybe, true, 'ocultarla no dice que exista');
  assert.equal(place([mark('mansion', 100, 0, 'unchecked', { added: true })]).things[0].maybe, false);
  assert.match(baseNotes(place([])).at(-1), /no sabe si el terreno es plano/);
});

test('el marcador lleva lo que tiene cerca en la nota', () => {
  const m = baseMarker(baseResult(tool, { search: two, ...marksCtx() }).place);
  assert.deepEqual([m.dim, m.category, m.x, m.y, m.z], ['overworld', 'base', 0, null, -300]);
  assert.equal(m.note, 'Aldea · A 100 bloques hacia el este\nMar · A 200 bloques hacia el norte');
});

test('sigue buscando hasta terminar, y mientras lo dice', () => {
  const going = found(tool, [], { complete: false, done: false });
  assert.equal(baseWantsMore(tool, { search: going }), true);
  assert.equal(baseWantsMore(tool, { search: two }), false);
  assert.match(baseSummary(tool, baseResult(tool, { search: going, ...marksCtx() })), /buscando/);
  assert.match(baseSummary(startTool('base'), null), /elige qué quieres cerca/);
});
