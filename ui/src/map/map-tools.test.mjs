import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toNether } from '../../../core/tools/coords.mjs';
import {
  MAP_TOOLS,
  ME_ID,
  menuGroups,
  netherStart,
  pickPoint,
  pointFromText,
  pointFromView,
  pointMenuItems,
  setDestination,
  setMarkerList,
  setMe,
  setNearest,
  setNetherPoint,
  slimeStart,
  startTool,
  stepNearest,
  textFromPoint,
  togglePicked,
  toolAfterDimChange,
  toolAfterMenu,
  toolAvailable,
  toolMenuItems,
  toolsForDim,
  typePoint,
  waitFor,
} from './map-tools.mjs';

const ids = (items) => items.map((i) => i.id);

test('cada herramienta declara lo que necesita el mapa', () => {
  for (const t of MAP_TOOLS()) {
    assert.ok(t.id && t.label && t.icon, t.id);
    assert.ok(Array.isArray(t.dims) && t.dims.length > 0, t.id);
    assert.ok(Array.isArray(t.points) && Array.isArray(t.menu), t.id);
    assert.equal(startTool(t.id)?.id, t.id, 'se puede abrir');
  }
  assert.equal(new Set(MAP_TOOLS().map((t) => t.id)).size, MAP_TOOLS().length, 'ids únicos');
  assert.equal(startTool('no-existe'), null);
});

test('en qué dimensiones sirve cada una: el atajo no va en el End y los slimes solo en la superficie', () => {
  assert.deepEqual(ids(toolsForDim('overworld')), ['nearest', 'base', 'here', 'markers', 'zone', 'pick', 'route', 'measure', 'nether', 'portals', 'slime']);
  assert.deepEqual(ids(toolsForDim('nether')), ['nearest', 'here', 'markers', 'zone', 'pick', 'route', 'measure', 'nether', 'portals']);
  assert.deepEqual(ids(toolsForDim('end')), ['nearest', 'here', 'markers', 'zone', 'pick', 'route', 'measure']);
  assert.equal(toolAvailable('portals', 'end'), false);
  assert.equal(toolAvailable('nether', 'end'), false);
  assert.equal(toolAvailable('slime', 'nether'), false);
});

test('menú del punto según la dimensión', () => {
  assert.deepEqual(ids(pointMenuItems('overworld')), ['marker', 'structure', 'death', 'zone', 'pick', 'slime', 'here', 'route', 'measure', 'nether-from', 'nether-to', 'copy']);
  assert.deepEqual(ids(pointMenuItems('nether')), ['marker', 'structure', 'death', 'zone', 'pick', 'here', 'route', 'measure', 'nether-from', 'nether-to', 'copy']);
  assert.deepEqual(ids(pointMenuItems('end')), ['marker', 'structure', 'death', 'zone', 'pick', 'here', 'route', 'measure', 'copy']);
  assert.equal(ids(pointMenuItems('end', null, { share: true })).at(-1), 'share');
  assert.ok(!ids(pointMenuItems('end', null, { taken: true })).includes('structure'), 'donde ya hay una estructura no se agrega otra');
  const hide = (hidden) => pointMenuItems('end', null, { marker: { hidden } }).find((i) => i.id === 'hide').label;
  assert.deepEqual([hide(false), hide(true)], ['Ocultar marcador', 'Dejar de ocultar']);
  const labels = Object.fromEntries(pointMenuItems('overworld').map((i) => [i.id, i.label]));
  assert.equal(labels.marker, 'Agregar marcador aquí');
  assert.equal(labels.measure, 'Medir desde aquí');
  assert.equal(labels['nether-from'], 'Ir por el Nether desde aquí');
  assert.equal(labels['nether-to'], 'Ir por el Nether hasta aquí');
  assert.equal(labels.slime, 'Chunk de slimes más cercano');
  assert.equal(labels.copy, 'Copiar coordenadas');
});

test('los dos menús van por grupos, cada uno con su título y en el orden en que se recorren', () => {
  const shape = (items) => menuGroups(items).map((g) => [g.label, ids(g.items)]);
  const everything = { biome: 'plains', share: true, marker: { hidden: false } };
  assert.deepEqual(shape(pointMenuItems('overworld', null, everything)), [
    ['Anotar', ['marker', 'structure', 'death', 'zone', 'pick']],
    ['Ver', ['slime', 'highlight', 'hide']],
    ['Moverte', ['here', 'route', 'measure', 'nether-from', 'nether-to']],
    ['Copiar y compartir', ['copy', 'share']],
  ]);
  assert.deepEqual(shape(pointMenuItems('end')).map(([label]) => label), ['Anotar', 'Moverte', 'Copiar y compartir'], 'un grupo vacío no sale');
  assert.deepEqual(shape(toolMenuItems('overworld')), [
    ['Buscar', ['nearest', 'base', 'slime']],
    ['Anotar', ['markers', 'zone', 'pick', 'structure', 'death']],
    ['Moverte', ['here', 'route', 'measure', 'nether', 'portals']],
  ]);
  for (const dim of ['overworld', 'nether', 'end']) {
    const moving = shape(toolMenuItems(dim, { companion: true })).at(-1)[1];
    assert.deepEqual(moving.slice(0, 2), ['here', 'companion'], `${dim}: donde existe, la ventana compañera va junto a «Estoy aquí»`);
    for (const items of [pointMenuItems(dim, null, everything), toolMenuItems(dim), toolMenuItems(dim, { companion: true })]) {
      const grouped = menuGroups(items).flatMap((g) => g.items);
      assert.deepEqual(grouped, items, `${dim}: ninguna opción se queda sin grupo`);
    }
  }
});

test('mientras se mide, la opción de medir agrega a la medición', () => {
  const measuring = pointMenuItems('overworld', startTool('measure'));
  assert.equal(measuring.find((i) => i.id === 'measure').label, 'Agregar a la medición');
  const other = pointMenuItems('overworld', startTool('nether'));
  assert.equal(other.find((i) => i.id === 'measure').label, 'Medir desde aquí');
});

test('con "Marcar varias" abierta, el menú del punto ya no la ofrece: ahí se elige con un clic', () => {
  assert.ok(!ids(pointMenuItems('overworld', startTool('pick', { dim: 'overworld' }))).includes('pick'));
  assert.ok(ids(pointMenuItems('overworld', startTool('zone', { dim: 'overworld' }))).includes('pick'));
});

test('"Marcar varias" sigue abierta en otra dimensión y guarda ahí lo que llevas', () => {
  const tool = startTool('pick', { dim: 'overworld' });
  const picked = [{ key: 'village:0:0', type: 'village', predX: 0, predZ: 0 }];
  const nether = toolAfterDimChange({ ...tool, picked }, 'nether');
  assert.deepEqual([nether.id, nether.dim, nether.picked], ['pick', 'nether', []]);
  assert.deepEqual(toolAfterDimChange(nether, 'overworld').picked, picked);
});

test('un punto del Nether se guarda en la superficie y vuelve al mismo bloque del Nether', () => {
  assert.deepEqual(pointFromView({ x: 120.7, z: -3.2 }, 'overworld'), { x: 120, z: -4 });
  assert.deepEqual(pointFromView({ x: 15, z: -15 }, 'nether'), { x: 124, z: -116 });
  for (const p of [{ x: 0, z: 0 }, { x: -1, z: -1 }, { x: 15, z: -15 }, { x: -3, z: 7 }, { x: 1234, z: -5678 }]) {
    assert.deepEqual(toNether(pointFromView(p, 'nether')), p, `${p.x}, ${p.z}`);
  }
  assert.equal(pointFromView({ x: 1, z: 1 }, 'end'), null);
});

test('el atajo espera primero la salida, después la llegada y luego nada', () => {
  let t = startTool('nether');
  assert.equal(t.waiting, 'from');
  t = pickPoint(t, { x: 100, z: 200 }, 'overworld');
  assert.deepEqual(t.from, { x: 100, z: 200 });
  assert.equal(t.waiting, 'to');
  t = pickPoint(t, { x: 15, z: -15 }, 'nether', { markerId: 'm-1' });
  assert.deepEqual(t.to, { x: 124, z: -116 });
  assert.equal(t.toId, 'm-1');
  assert.equal(t.waiting, null);
  assert.equal(pickPoint(t, { x: 1, z: 1 }, 'overworld'), t, 'sin esperar, un clic no cambia nada');
  assert.equal(pickPoint(startTool('nether'), { x: 1, z: 1 }, 'end').from, null, 'en el End no hay punto');
});

test('un doble clic no pone la salida y la llegada del atajo en el mismo bloque', () => {
  for (const dim of ['overworld', 'nether']) {
    const from = pickPoint(startTool('nether'), { x: 15, z: -15 }, dim);
    assert.equal(pickPoint(from, { x: 15.4, z: -14.6 }, dim), from, dim);
    assert.equal(pickPoint(from, { x: 16, z: -15 }, dim).waiting, null);
  }
  const to = setNetherPoint(startTool('nether'), 'to', { x: 5, z: 5 });
  assert.equal(pickPoint(to, { x: 5, z: 5 }, 'overworld'), to);
});

test('poner la llegada primero hace esperar la salida; quitar un punto lo vuelve a pedir', () => {
  let t = setNetherPoint(startTool('nether'), 'to', { x: 5, z: 5 }, { markerId: 'm-2' });
  assert.equal(t.waiting, 'from');
  assert.equal(t.toId, 'm-2');
  t = setNetherPoint(t, 'from', { x: 0, z: 0 });
  assert.equal(t.waiting, null);
  t = setNetherPoint(t, 'to', null, { markerId: 'm-2' });
  assert.equal(t.to, null);
  assert.equal(t.toId, null, 'sin punto no queda marcador');
  assert.equal(t.waiting, 'to');
});

test('"Elegir en el mapa" espera ese punto y, otra vez, deja de esperar', () => {
  const full = setNetherPoint(setNetherPoint(startTool('nether'), 'from', { x: 0, z: 0 }), 'to', { x: 9, z: 9 });
  const w = waitFor(full, 'from');
  assert.equal(w.waiting, 'from');
  assert.equal(waitFor(w, 'from').waiting, null);
  const moved = pickPoint(w, { x: 50, z: 60 }, 'overworld');
  assert.deepEqual(moved.from, { x: 50, z: 60 });
  assert.equal(moved.waiting, null);
  assert.equal(waitFor(startTool('measure'), 'next').waiting, 'next', 'medir siempre espera');
});

test('un punto elegido en una estructura recuerda de qué tipo es, hasta que se corrige a mano', () => {
  let t = pickPoint(startTool('nether'), { x: 136, z: -264 }, 'overworld', { type: 'village' });
  assert.deepEqual([t.fromType, t.fromId], ['village', null]);
  t = toolAfterMenu(t, 'nether-to', { x: 10, z: 10 }, 'nether', { type: 'fortress' });
  assert.deepEqual([t.fromType, t.toType, t.waiting], ['village', 'fortress', null]);
  t = setNetherPoint(t, 'to', { x: 1, z: 1 }, { markerId: 'm', type: 'village' });
  assert.deepEqual([t.toId, t.toType], ['m', null], 'el nombre del marcador va primero');
  t = typePoint(t, 'from', { x: 137, z: -264 });
  assert.equal(t.fromType, null);
});

test('los campos X y Z: solo hay punto con los dos enteros', () => {
  assert.deepEqual(pointFromText({ x: '120', z: ' -340 ' }), { x: 120, z: -340 });
  assert.deepEqual(pointFromText({ x: '-0', z: '+5' }), { x: 0, z: 5 });
  assert.equal(pointFromText({ x: '120', z: '' }), null);
  assert.equal(pointFromText({ x: '-', z: '5' }), null);
  assert.equal(pointFromText({ x: '1.5', z: '5' }), null);
  assert.equal(pointFromText({ x: '3000000000', z: '5' }), null, 'fuera del mundo');
  assert.deepEqual(textFromPoint({ x: -16, z: 0 }), { x: '-16', z: '0' });
  assert.deepEqual(textFromPoint(null), { x: '', z: '' });
});

test('escribir los dos puntos del atajo da la ruta sin tocar el mapa', () => {
  let t = typePoint(startTool('nether'), 'from', { x: 120, z: -120 });
  assert.deepEqual(t.from, { x: 120, z: -120 });
  assert.equal(t.waiting, 'to');
  t = typePoint(t, 'to', { x: -340, z: 210 });
  assert.deepEqual(t.to, { x: -340, z: 210 });
  assert.equal(t.waiting, null);
});

test('corregir un punto a mano le quita el marcador y no vuelve a esperar un clic', () => {
  let t = setNetherPoint(setNetherPoint(startTool('nether'), 'from', { x: 1, z: 2 }, { markerId: 'base' }), 'to', { x: 9, z: 9 }, { markerId: 'granja' });
  t = typePoint(t, 'from', null);
  assert.deepEqual([t.from, t.fromId, t.waiting], [null, null, null]);
  t = typePoint(t, 'to', null);
  t = typePoint(t, 'from', { x: 5, z: 6 });
  assert.deepEqual([t.from, t.to, t.toId, t.waiting], [{ x: 5, z: 6 }, null, null, null]);
});

test('"Morí aquí" sale en Herramientas y en el menú del punto, en las tres dimensiones', () => {
  for (const dim of ['overworld', 'nether', 'end']) {
    assert.ok(ids(toolMenuItems(dim)).includes('death'), dim);
    assert.ok(ids(pointMenuItems(dim)).includes('death'), dim);
  }
  assert.deepEqual(ids(toolMenuItems('overworld')), ['nearest', 'base', 'slime', 'markers', 'zone', 'pick', 'structure', 'death', 'here', 'route', 'measure', 'nether', 'portals']);
});

test('con "Tú" puesto, el atajo y los slimes empiezan ahí', () => {
  const me = { dim: 'overworld', x: 100, z: -40 };
  const nether = startTool('nether', netherStart(me));
  assert.deepEqual([nether.from, nether.fromId, nether.waiting], [{ x: 100, z: -40 }, ME_ID, 'to']);
  const slime = startTool('slime', slimeStart(me));
  assert.deepEqual([slime.origin, slime.originId, slime.waiting], [{ x: 100, z: -40 }, ME_ID, null]);

  // En el Nether, el atajo sale del punto de la superficie que le toca; para los slimes no sirve.
  const below = { dim: 'nether', x: 10, z: -5 };
  assert.deepEqual(startTool('nether', netherStart(below)).from, { x: 84, z: -36 });
  assert.deepEqual(startTool('slime', slimeStart(below)), startTool('slime'));
  // En el End, o sin "Tú", se elige como siempre.
  for (const other of [null, { dim: 'end', x: 1, z: 1 }]) {
    assert.equal(startTool('nether', netherStart(other)).waiting, 'from');
    assert.equal(startTool('slime', slimeStart(other)).waiting, 'origin');
  }
});

test('"Ir por el Nether hasta aquí" sale de "Tú" si lo hay', () => {
  const saved = { nether: netherStart({ dim: 'overworld', x: 0, z: 0 }) };
  const tool = toolAfterMenu(null, 'nether-to', { x: 800, z: 0 }, 'overworld', {}, saved);
  assert.deepEqual([tool.from, tool.to, tool.waiting], [{ x: 0, z: 0 }, { x: 800, z: 0 }, null]);
  const from = toolAfterMenu(null, 'nether-from', { x: 800, z: 0 }, 'overworld', {}, saved);
  assert.deepEqual([from.from, from.fromId, from.waiting], [{ x: 800, z: 0 }, null, 'to']);
});

test('escribir el punto de los slimes', () => {
  const t = typePoint(startTool('slime'), 'origin', { x: 1744, z: 48 });
  assert.deepEqual(t, { id: 'slime', origin: { x: 1744, z: 48 }, originId: null, waiting: null });
  assert.deepEqual(typePoint(t, 'origin', null), { id: 'slime', origin: null, originId: null, waiting: null });
  assert.equal(typePoint(startTool('slime'), 'origin', null).waiting, 'origin', 'si esperaba un clic, lo sigue esperando');
  const measuring = startTool('measure');
  assert.equal(typePoint(measuring, 'origin', { x: 1, z: 1 }), measuring);
  assert.equal(typePoint(null, 'from', { x: 1, z: 1 }), null);
});

test('medir agrega cada clic y la opción del menú empieza o sigue la medición', () => {
  let t = toolAfterMenu(null, 'measure', { x: 1, z: 2 }, 'overworld');
  assert.deepEqual(t, { id: 'measure', points: [{ x: 1, z: 2 }], waiting: 'next' });
  t = pickPoint(t, { x: 10.5, z: 2 }, 'overworld');
  t = toolAfterMenu(t, 'measure', { x: 10, z: 20 }, 'overworld');
  assert.deepEqual(t.points, [{ x: 1, z: 2 }, { x: 10, z: 2 }, { x: 10, z: 20 }]);
  assert.equal(pickPoint(t, { x: 10, z: 20 }, 'overworld'), t, 'el mismo bloque no se repite');
});

test('el menú abre el atajo desde o hasta un punto, también desde otra herramienta', () => {
  const from = toolAfterMenu(startTool('measure'), 'nether-from', { x: 40, z: 10 }, 'overworld', { markerId: 'p' });
  assert.equal(from.id, 'nether');
  assert.deepEqual(from.from, { x: 40, z: 10 });
  assert.equal(from.fromId, 'p');
  assert.equal(from.waiting, 'to');
  const both = toolAfterMenu(from, 'nether-to', { x: -3, z: 7 }, 'nether');
  assert.deepEqual(both.to, { x: -20, z: 60 });
  assert.equal(both.waiting, null);
  assert.equal(toolAfterMenu(null, 'nether-to', { x: 1, z: 1 }, 'end'), null, 'no en el End');
});

test('el menú busca el chunk de slimes solo en la superficie', () => {
  assert.deepEqual(toolAfterMenu(null, 'slime', { x: 33.9, z: -0.5 }, 'overworld'), { id: 'slime', origin: { x: 33, z: -1 }, originId: null, waiting: null });
  const open = startTool('nether');
  assert.equal(toolAfterMenu(open, 'slime', { x: 1, z: 1 }, 'nether'), open);
  assert.equal(toolAfterMenu(open, 'copy', { x: 1, z: 1 }, 'overworld'), open, 'lo que no es de una herramienta no la cambia');
  const picked = pickPoint(startTool('slime'), { x: -16, z: 0 }, 'overworld');
  assert.deepEqual(picked.origin, { x: -16, z: 0 });
  assert.equal(picked.waiting, null);
});

test('al cambiar de dimensión: medir se cierra, el atajo sigue salvo en el End, los slimes se cierran', () => {
  const nether = setNetherPoint(startTool('nether'), 'from', { x: 0, z: 0 });
  assert.equal(toolAfterDimChange(nether, 'nether'), nether);
  assert.equal(toolAfterDimChange(nether, 'overworld'), nether);
  assert.equal(toolAfterDimChange(nether, 'end'), null);
  assert.equal(toolAfterDimChange(startTool('measure'), 'nether'), null);
  assert.equal(toolAfterDimChange(startTool('slime'), 'nether'), null);
  assert.equal(toolAfterDimChange(null, 'nether'), null);
});

test('lo más cercano: abre desde el centro del mapa sin esperar un clic', () => {
  const t = startTool('nearest', { origin: { x: 5, z: -6 }, originId: 'center' });
  assert.deepEqual([t.origin, t.originId, t.waiting, t.at], [{ x: 5, z: -6 }, 'center', null, 0]);
  assert.equal(startTool('nearest').origin, null);
});

test('lo más cercano: cambiar qué o desde dónde vuelve al primero', () => {
  let t = setNearest(startTool('nearest', { origin: { x: 0, z: 0 } }), { target: { kind: 'biome', id: 'desert' } });
  t = stepNearest(t, 1, 5);
  assert.equal(t.at, 1);
  assert.equal(setNearest(t, { onlyUnchecked: true }).at, 0);
  const picked = pickPoint(waitFor(t, 'origin'), { x: -8.5, z: 3 }, 'nether', { markerId: 'm' });
  assert.deepEqual([picked.origin, picked.originId, picked.at, picked.waiting], [{ x: -9, z: 3 }, 'm', 0, null]);
  const typed = typePoint(picked, 'origin', { x: 7, z: 7 }, 'nether');
  assert.deepEqual([typed.origin, typed.originId], [{ x: 7, z: 7 }, null]);
  assert.equal(typePoint(typed, 'origin', null).origin, null);
  const other = startTool('slime');
  assert.equal(setNearest(other, { at: 3 }), other);
});

test('"Siguiente" y "Anterior" no se salen de lo que se puede ver', () => {
  const t = { ...startTool('nearest'), at: 2 };
  assert.equal(stepNearest(t, 1, 3), t, 'ya es el último');
  assert.equal(stepNearest(t, 1, 4).at, 3, 'el que sigue se está buscando');
  assert.equal(stepNearest({ ...t, at: 0 }, -1, 3).at, 0);
  assert.equal(stepNearest({ ...t, at: 3 }, -1, 3).at, 1, 'si el que venía no existió, se regresa desde el último');
  assert.equal(stepNearest({ ...t, at: 0 }, 1, 0).at, 0);
});

test('estoy aquí: "Tú" y el destino guardan su dimensión', () => {
  let t = startTool('here');
  assert.deepEqual([t.me, t.dest, t.waiting], [null, null, null]);
  t = setMe(t, { x: -0.5, z: 12.9 }, 'nether');
  assert.deepEqual(t.me, { dim: 'nether', x: -1, z: 12 });
  t = pickPoint(waitFor(t, 'dest'), { x: 136, z: -264 }, 'overworld', { type: 'village' });
  assert.deepEqual(t.dest, { dim: 'overworld', x: 136, z: -264, markerId: null, type: 'village', death: false });
  assert.equal(t.waiting, null);
  t = setDestination(t, { x: 1, z: 2 }, 'end', { markerId: 'm', death: true });
  assert.deepEqual(t.dest, { dim: 'end', x: 1, z: 2, markerId: 'm', type: null, death: true });
  assert.equal(setDestination(t, null).dest, null);
  assert.equal(setMe(t, null).me, null);
  assert.deepEqual(typePoint(t, 'me', { x: 3, z: 4 }, 'end').me, { dim: 'end', x: 3, z: 4 });
});

test('estoy aquí: el menú del punto te mueve sin perder el destino', () => {
  const dest = { dim: 'overworld', x: 9, z: 9, markerId: null, type: null, death: false };
  const opened = toolAfterMenu(startTool('measure'), 'here', { x: 5, z: 5 }, 'overworld', {}, { here: { me: null, dest } });
  assert.deepEqual([opened.id, opened.me, opened.dest], ['here', { dim: 'overworld', x: 5, z: 5 }, dest]);
  const moved = toolAfterMenu(opened, 'here', { x: 6, z: 6 }, 'nether', {}, { here: null });
  assert.deepEqual([moved.me, moved.dest], [{ dim: 'nether', x: 6, z: 6 }, dest]);
});

test('"Mis marcadores": al filtrar se sueltan los elegidos, y sigue abierta en otra dimensión', () => {
  const open = startTool('markers', { sort: 'me' });
  assert.deepEqual(open, { id: 'markers', category: null, sort: 'me', picked: null, waiting: null });
  assert.equal(togglePicked(open, 'a'), open, 'sin "Elegir varios" no se elige nada');
  const picking = togglePicked(togglePicked(setMarkerList(open, { picked: [] }), 'a'), 'b');
  assert.deepEqual(picking.picked, ['a', 'b']);
  assert.deepEqual(togglePicked(picking, 'a').picked, ['b']);
  assert.deepEqual(setMarkerList(picking, { sort: 'name' }).picked, ['a', 'b']);
  assert.deepEqual(setMarkerList(picking, { category: 'farm' }).picked, []);
  assert.equal(waitFor(open, 'origin'), open);
  assert.equal(toolAfterDimChange(picking, 'end'), picking);
});

test('al cambiar de dimensión: "Estoy aquí" y los portales siguen; lo más cercano se cierra', () => {
  const here = startTool('here');
  assert.equal(toolAfterDimChange(here, 'end'), here);
  const portals = startTool('portals');
  assert.equal(toolAfterDimChange(portals, 'nether'), portals);
  assert.equal(toolAfterDimChange(portals, 'end'), null);
  assert.equal(toolAfterDimChange(startTool('nearest'), 'nether'), null);
  assert.equal(waitFor(portals, 'x'), portals, 'no pide puntos');
});

test('"Zonas" espera el dibujo, un toque pone puntos y en otra dimensión empieza otra', () => {
  const tool = startTool('zone', { dim: 'nether', mode: 'free' });
  assert.equal(tool.id, 'zone');
  assert.equal(tool.mode, 'free');
  assert.equal(tool.dim, 'nether');
  const one = pickPoint(tool, { x: 10, z: 20 }, 'nether', { at: { x: 10.1, z: 20.2 } });
  assert.deepEqual(one.path, [[10, 20]]);
  // Desde un pin no hay punto exacto: cuenta el centro de su bloque, que cae en la línea que sigue.
  assert.deepEqual(pickPoint(tool, { x: 10, z: 20 }, 'nether').path, [[11, 21]]);
  const there = toolAfterDimChange(one, 'overworld');
  assert.deepEqual([there.dim, there.path, there.away.nether.path], ['overworld', [], [[10, 20]]]);
});

test('"Dibujar una zona aquí" empieza con una forma lista, alrededor de ese punto', () => {
  const tool = toolAfterMenu(null, 'zone', { x: 100, z: -40 }, 'overworld', {}, { zone: { dim: 'overworld', mode: 'rect', seen: 400 } });
  assert.equal(tool.id, 'zone');
  assert.ok(tool.zone);
  assert.ok(Math.abs(tool.zone.x - 100) <= 1 && Math.abs(tool.zone.z + 40) <= 1);
  // Con una sin guardar, el punto nuevo la mueve ahí y se puede deshacer.
  const moved = toolAfterMenu(tool, 'zone', { x: 500, z: 500 }, 'overworld', {}, { zone: { dim: 'overworld', mode: 'rect', seen: 400 } });
  assert.ok(moved.steps.length > 0);
});
