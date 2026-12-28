import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUTE_STOPS } from '../../../core/tools/route.mjs';
import { readPlaceList } from '../../../core/tools/coord-list.mjs';
import { buildItems, indexMarks, markKey } from './marks.mjs';
import { layoutPins } from './pin-layout.mjs';
import {
  PICK_MAX,
  addPicks,
  boxEffect,
  boxOf,
  clearPicks,
  dropMarked,
  dropPicks,
  dropType,
  invertPicks,
  itemsInBox,
  onlyUncheckedPicks,
  pickAgain,
  pickCopyText,
  pickDoneText,
  pickInDim,
  pickNoteText,
  pickOffers,
  pickResult,
  pickRouteStops,
  pickSight,
  pickStatuses,
  pickSummary,
  pickedKeys,
  pickedPart,
  planStatus,
  restorePicks,
  seenItems,
  seenRect,
  setDrag,
  startPick,
  togglePicks,
} from './pick-tool.mjs';

const mark = (type, predX, predZ, status, more = {}) => ({ type, predX, predZ, status, genVersion: '1.21.60', realX: null, realY: null, realZ: null, notes: '', added: false, ...more });
const MARKS = [
  mark('village', 100, 100, 'completed'),
  mark('igloo', 0, 200, 'missing'),
  mark('shipwreck', 300, 0, 'moved', { realX: 320, realY: 60, realZ: 10 }),
  mark('mansion', 900, 900, 'found', { added: true }),
];
const PREDICTED = [
  { type: 'village', x: 0, z: 0 },
  { type: 'village', x: 100, z: 100 },
  { type: 'igloo', x: 0, z: 200 },
  { type: 'shipwreck', x: 300, z: 0 },
  { type: 'monument', x: -200, z: -200 },
];
const ctx = (marks = MARKS, orphanKeys = new Set()) => ({ marks: indexMarks(marks), orphanKeys });
const TYPES = new Set([...PREDICTED, ...MARKS].map((it) => it.type));
const ITEMS = buildItems({ predictions: PREDICTED, marks: indexMarks(MARKS), orphanKeys: new Set(), predictedTypes: TYPES, markedTypes: TYPES, rect: { x0: -1e4, z0: -1e4, x1: 1e4, z1: 1e4 } });
const by = (type, x = undefined) => ITEMS.find((it) => it.type === type && (x === undefined || it.predX === x));
const keys = (tool) => [...pickedKeys(tool)].sort();
const start = (...items) => addPicks(startPick('overworld'), items);
const many = (n, at = 0) => Array.from({ length: n }, (_, i) => ({ ...by('village', 0), key: `village:${at + i}:0`, predX: at + i, x: at + i, z: 0 }));

// --- Elegir y soltar -------------------------------------------------------------------------

test('tocar una la elige y volver a tocarla la suelta', () => {
  const village = by('village', 0);
  const one = togglePicks(startPick('overworld'), [village]);
  assert.deepEqual(keys(one), [village.key]);
  assert.equal(one.note, null);
  const none = togglePicks(one, [village]);
  assert.deepEqual(keys(none), []);
  assert.equal(none.past, null, 'una sola no necesita "Volver a elegirlas"');
});

test('un recuadro o un ícono con número agrega las que faltan y, si ya estaban todas, las suelta', () => {
  const pair = [by('village', 0), by('igloo')];
  const both = togglePicks(start(by('village', 0)), pair);
  assert.deepEqual(keys(both), keys(start(...pair)));
  const out = togglePicks(both, pair);
  assert.deepEqual(keys(out), []);
  assert.deepEqual(out.note, { kind: 'dropped', n: 2 });
  assert.equal(togglePicks(both, []), both, 'un recuadro vacío no hace nada');
});

test('con otra herramienta abierta no cambia nada', () => {
  const route = { id: 'route', stops: [] };
  const list = [by('village', 0)];
  for (const fn of [(t) => addPicks(t, list), (t) => togglePicks(t, list), (t) => dropPicks(t, list), clearPicks, restorePicks, (t) => dropType(t, 'village'), (t) => invertPicks(t, list), (t) => onlyUncheckedPicks(t, [], list), (t) => pickInDim(t, 'end'), (t) => setDrag(t, 'box'), (t) => dropMarked(t, list), (t) => pickAgain(t, list)]) {
    assert.equal(fn(route), route);
    assert.equal(fn(null), null);
  }
});

test('soltar todas o las de un tipo se puede regresar', () => {
  const tool = start(by('village', 0), by('village', 100), by('igloo'));
  const fewer = dropType(tool, 'village');
  assert.deepEqual(keys(fewer), [by('igloo').key]);
  assert.equal(pickNoteText(fewer), 'Soltaste 2 estructuras');
  assert.deepEqual(keys(restorePicks(fewer)), keys(tool));
  const none = clearPicks(tool);
  assert.equal(none.picked.length, 0);
  assert.deepEqual(keys(restorePicks(none)), keys(tool));
  assert.equal(restorePicks(restorePicks(none)).note, null);
  assert.equal(restorePicks(addPicks(none, [by('monument')])).picked.length, 1, 'al elegir otra ya no se regresa');
});

test('invertir cambia lo que se ve, deja lo que no se ve y hacerlo otra vez regresa', () => {
  const tool = start(by('village', 0), by('monument'));
  const seen = [by('village', 0), by('village', 100), by('igloo')];
  const other = invertPicks(tool, seen);
  assert.deepEqual(keys(other), [by('village', 100).key, by('igloo').key, by('monument').key].sort());
  assert.deepEqual(keys(invertPicks(other, seen)), keys(tool));
  assert.equal(invertPicks(tool, []), tool);
});

test('"Sin revisar" suelta las revisadas, agrega las que se ven sin revisar y lo dice', () => {
  const tool = start(by('village', 100), by('igloo'), by('monument'));
  const next = onlyUncheckedPicks(tool, pickResult(tool, ctx()).items, [by('village', 0), by('shipwreck')]);
  assert.deepEqual(keys(next), [by('village', 0).key, by('monument').key].sort());
  assert.equal(pickNoteText(next), 'Soltaste 2 estructuras');
  assert.deepEqual(keys(restorePicks(next)), keys(tool));
});

// --- El tope ---------------------------------------------------------------------------------

test('no pasa del tope: se quedan las del centro y dice cuántas no cupieron', () => {
  const tool = addPicks(startPick('overworld'), many(PICK_MAX + 5), { x: PICK_MAX + 5, z: 0 });
  assert.equal(tool.picked.length, PICK_MAX);
  assert.ok(!pickedKeys(tool).has('village:0:0'), 'quedaron fuera las más lejanas');
  assert.ok(pickedKeys(tool).has(`village:${PICK_MAX + 4}:0`));
  assert.deepEqual(tool.note, { kind: 'full', n: 5 });
  assert.match(pickNoteText(tool), /^Caben 1,?000 a la vez: quedaron 5 fuera\./);
  const more = togglePicks(tool, [by('igloo')]);
  assert.equal(more.picked.length, PICK_MAX);
  assert.match(pickNoteText(more), /quedó 1 fuera/);
  assert.equal(dropPicks(more, [{ key: 'village:900:0' }]).note, null, 'al soltar una se quita el aviso');
});

// --- Otra dimensión, otra zona, otros filtros --------------------------------------------------

test('cada dimensión guarda las suyas y dice cuántas hay en las otras', () => {
  const tool = start(by('village', 0), by('igloo'));
  const nether = pickInDim(tool, 'nether');
  assert.deepEqual(keys(nether), []);
  assert.deepEqual(pickResult(nether, ctx()).elsewhere.map((e) => [e.dim, e.count]), [['overworld', 2]]);
  const end = pickInDim(addPicks(nether, [{ ...by('monument'), key: 'fortress:1:1', type: 'fortress', predX: 1, predZ: 1 }]), 'end');
  assert.deepEqual(Object.keys(end.elsewhere).sort(), ['nether', 'overworld']);
  const back = pickInDim(end, 'overworld');
  assert.deepEqual(keys(back), keys(tool));
  assert.deepEqual(Object.keys(back.elsewhere), ['nether'], 'el End, sin nada, no se anota');
  assert.equal(pickInDim(back, 'overworld'), back);
});

test('dice cuáles de las elegidas no se ven: por el lugar o por los filtros', () => {
  const rect = { x0: -50, z0: -50, x1: 350, z1: 250 };
  const shown = ITEMS.filter((it) => it.type !== 'igloo');
  const seen = seenItems(shown, rect);
  const { items } = pickResult(start(by('village', 0), by('igloo'), by('monument')), ctx());
  const sight = pickSight(items, seen, rect);
  assert.deepEqual([sight.away, sight.far, sight.off], [1, 0, 1]);
  assert.deepEqual(sight.unseen.map((it) => it.type).sort(), ['igloo', 'monument']);
});

test('si el tipo solo se dibuja más de cerca, la razón es la distancia y no los filtros', () => {
  const rect = { x0: -500, z0: -500, x1: 500, z1: 500 };
  const { items } = pickResult(start(by('village', 0), by('village', 100), by('monument')), ctx());
  const sight = pickSight(items, [], rect, new Set(['village']));
  assert.deepEqual([sight.away, sight.far, sight.off], [0, 1, 2], 'una marcada se dibuja a cualquier distancia');
});

test('lo que tapa el panel de abajo no cuenta como a la vista', () => {
  const rect = { x0: -50, z0: 0, x1: 350, z1: 220 };
  assert.deepEqual(seenRect(rect, 0.5), { ...rect, z1: 110 });
  assert.ok(seenItems(ITEMS, rect).some((it) => it.type === 'igloo'));
  assert.ok(!seenItems(ITEMS, rect, 0.5).some((it) => it.type === 'igloo'));
  assert.deepEqual(seenItems(ITEMS, null), []);
  assert.equal(seenRect(null, 0.5), null);
});

// --- Lo que lleva ------------------------------------------------------------------------------

test('el resumen cuenta por tipo y por estado, con las marcas de ahora', () => {
  const tool = start(...ITEMS);
  const r = pickResult(tool, ctx());
  assert.equal(r.items.length, 6);
  assert.deepEqual(r.types.map((x) => [x.type, x.count])[0], ['village', 2]);
  assert.deepEqual(Object.fromEntries(r.statuses.map((s) => [s.key, s.count])), { unchecked: 2, found: 1, completed: 1, missing: 1, moved: 1 });
  assert.ok(r.items.every((it) => it.dim === 'overworld'));
  const later = pickResult(tool, ctx([...MARKS.slice(1), mark('village', 100, 100, 'found')]));
  assert.equal(later.statuses.find((s) => s.key === 'found').count, 2);
});

test('sin ninguna elegida no hay resultado, como en las demás herramientas', () => {
  assert.equal(pickResult(startPick('overworld'), ctx()), null);
  assert.equal(pickResult(pickInDim(start(by('igloo')), 'nether'), ctx()).items.length, 0, 'si hay en otra dimensión, el panel lo dice');
});

test('una agregada o huérfana deja de contar si se borra su marca; una del mapa, no', () => {
  const tool = start(by('mansion'), by('village', 100));
  assert.deepEqual(pickResult(tool, ctx([])).items.map((it) => it.type), ['village']);
  const lost = { ...by('igloo'), orphan: true };
  assert.equal(pickResult(start(lost), ctx([])).items.length, 0);
  assert.equal(pickResult(start(lost), ctx(MARKS, new Set([markKey('igloo', 0, 200)]))).items[0].orphan, true);
});

test('a la vista ofrece solo los tipos que faltan por elegir', () => {
  const offers = pickOffers(start(by('village', 0), by('igloo')), ITEMS);
  assert.deepEqual(Object.fromEntries(offers.map((o) => [o.type, o.count])), { village: 1, shipwreck: 1, monument: 1, mansion: 1 });
});

test('el renglón del panel dice qué hacer y luego qué llevas', () => {
  const tool = startPick('overworld');
  assert.equal(pickSummary(tool, pickResult(tool, ctx())), 'Toca las estructuras que quieras marcar');
  const box = setDrag(tool, 'box');
  assert.equal(pickSummary(box, pickResult(box, ctx())), 'Arrastra para encerrar estructuras');
  const one = start(by('village', 0));
  assert.equal(pickSummary(one, pickResult(one, ctx())), '1 elegida: Aldea');
});

// --- Ponerles un estado --------------------------------------------------------------------------

test('al poner un estado solo cambian las que no estaban así', () => {
  const { items } = pickResult(start(...ITEMS), ctx());
  const plan = planStatus(items, 'completed');
  assert.deepEqual([plan.change.length, plan.same, plan.skipped], [5, 1, 0]);
  const gone = planStatus(items, 'missing');
  assert.deepEqual([gone.change.length, gone.same, gone.skipped], [4, 1, 1], 'la que agregaste tú no puede ser "No existe"');
});

test('"Movida" no se ofrece en grupo: necesita coordenadas propias', () => {
  const { items } = pickResult(start(...ITEMS), ctx());
  assert.deepEqual(pickStatuses(items).map((s) => s.key).sort(), ['completed', 'found', 'hidden', 'missing', 'unchecked']);
  assert.equal(pickStatuses(items).find((s) => s.key === 'completed').change, 5);
});

test('el aviso dice cuántas cambiaron y, si las ocultas ya no se ven, cómo verlas', () => {
  assert.equal(pickDoneText('completed', 12), '12 estructuras completadas');
  assert.equal(pickDoneText('completed', 1), '1 estructura completada');
  assert.equal(pickDoneText('hidden', 2, false), '2 estructuras ocultas');
  assert.match(pickDoneText('hidden', 2, true), /prende «Oculto» en Filtros/);
  assert.equal(pickDoneText('found', 2, true), '2 estructuras encontradas', 'lo de Filtros es solo para las ocultas');
  for (const { key } of pickStatuses([])) assert.ok(pickDoneText(key, 3).includes('3'), key);
});

test('las ya marcadas se sueltan y, al deshacer, vuelven a quedar elegidas', () => {
  const tool = start(by('village', 0), by('igloo'), by('monument'));
  const { items } = pickResult(tool, ctx());
  const some = dropMarked(tool, items.slice(0, 2));
  assert.deepEqual(keys(some), [by('monument').key]);
  assert.equal(some.note, null, 'el aviso del mapa ya dice qué pasó');
  const none = dropMarked(tool, items);
  assert.deepEqual(keys(pickAgain(none, items)), keys(tool));
  const busy = addPicks(none, [by('shipwreck')]);
  assert.equal(pickAgain(busy, items), busy, 'si ya elegiste otras, esas mandan');
  assert.equal(pickAgain(pickInDim(none, 'end'), items).picked.length, 0, 'no se meten en otra dimensión');
});

test('si pasaste a otra dimensión mientras se guardaban, allá también se sueltan', () => {
  const tool = start(by('village', 0), by('igloo'));
  const { items } = pickResult(tool, ctx());
  const away = pickInDim(tool, 'nether');
  assert.deepEqual(dropMarked(away, items).elsewhere, {});
  assert.equal(dropMarked(away, items.slice(0, 1)).elsewhere.overworld.length, 1);
  assert.equal(dropMarked(tool, []), tool);
});

// --- Llevárselas a otro lado -----------------------------------------------------------------------

test('a la ruta van las que caben y no las que ya estaban', () => {
  const list = pickResult(addPicks(startPick('overworld'), many(5)), ctx([])).items;
  const { stops, left } = pickRouteStops(list, [{ x: 2, z: 0 }]);
  assert.deepEqual(stops.map((s) => s.x), [0, 1, 3, 4]);
  assert.equal(left, 0);
  const full = Array.from({ length: MAX_ROUTE_STOPS - 1 }, (_, i) => ({ x: 5000 + i, z: 9 }));
  const tight = pickRouteStops(list, full);
  assert.deepEqual([tight.stops.length, tight.left], [1, 4]);
  assert.deepEqual(Object.keys(stops[0]).sort(), ['status', 'type', 'x', 'z']);
});

test('las coordenadas copiadas se pueden pegar en «Pegar una lista»', () => {
  const { items } = pickResult(start(by('village', 100), by('shipwreck'), by('monument')), ctx());
  const text = pickCopyText(items);
  assert.equal(text.split('\n').length, 3);
  assert.match(text, /320, 60, 10/, 'de una movida, su lugar real');
  const { places, pending } = readPlaceList(text);
  assert.deepEqual(pending, []);
  assert.deepEqual(places.map((p) => [p.x, p.z]), items.map((it) => [it.x, it.z]));
});

// --- El recuadro -------------------------------------------------------------------------------------

const VIEW = { width: 800, height: 600, cx: 0, cz: 0, bpp: 1 };

test('el recuadro encierra lo que tiene su centro adentro, arrastrado hacia cualquier lado', () => {
  const objects = layoutPins(ITEMS, { bpp: 1 });
  const at = (x, z) => ({ x: x + 400, y: z + 300 });
  const a = boxOf(at(-20, -20), at(120, 120));
  assert.deepEqual(boxOf(at(120, 120), at(-20, -20)), a);
  assert.deepEqual(boxOf(at(120, -20), at(-20, 120)), a);
  assert.deepEqual(itemsInBox(objects, VIEW, a).map((it) => it.key).sort(), [by('village', 0).key, by('village', 100).key].sort());
  assert.deepEqual(itemsInBox(objects, VIEW, boxOf(at(5, 5), at(6, 6))), []);
});

test('de un ícono con número entran todas las suyas', () => {
  const pile = many(6);
  const objects = layoutPins(pile, { bpp: 32 });
  assert.equal(objects.length, 1);
  const [o] = objects;
  const box = { x0: o.x + 390, y0: o.y + 290, x1: o.x + 410, y1: o.y + 310 };
  assert.equal(itemsInBox(objects, { ...VIEW, bpp: 32 }, box).length, 6);
});

test('mientras se arrastra dice qué va a pasar al soltar, y es lo que pasa', () => {
  const tool = start(by('village', 0));
  const inside = [by('village', 0), by('igloo'), by('monument')];
  const add = boxEffect(pickedKeys(tool), inside);
  assert.deepEqual([add.drop, add.count], [false, 2]);
  assert.deepEqual([...add.keys].sort(), keys(togglePicks(tool, inside)));
  const full = togglePicks(tool, inside);
  const drop = boxEffect(pickedKeys(full), inside.slice(0, 2));
  assert.deepEqual([drop.drop, drop.count], [true, 2]);
  assert.deepEqual([...drop.keys].sort(), keys(togglePicks(full, inside.slice(0, 2))));
  assert.deepEqual(boxEffect(pickedKeys(tool), []).count, 0);
});

test('un ícono con número puede estar elegido a medias', () => {
  const members = [by('village', 0), by('village', 100)];
  assert.equal(pickedPart({ members }, new Set()), null);
  assert.equal(pickedPart({ members }, null), null);
  assert.equal(pickedPart({ members }, new Set([members[0].key])), 'some');
  assert.equal(pickedPart({ members }, new Set(members.map((m) => m.key))), 'all');
});
