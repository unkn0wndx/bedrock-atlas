import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addStops, pickPoint, removeStop, setRoute, setVisited, startTool, toolAfterMenu, waitFor } from './map-tools.mjs';
import { indexMarks, toItem } from './marks.mjs';
import { pendingStops, routeFocus, routeResult, routeShapes, routeSummary } from './route-tool.mjs';
import { MAX_ROUTE_STOPS } from '../../../core/tools/index.mjs';

const START = { x: 0, z: 0 };
const village = (x, z, extra = {}) => ({ x, z, type: 'village', ...extra });
const mark = (type, predX, predZ, status, extra = {}) => ({ type, predX, predZ, status, realX: null, realY: null, realZ: null, ...extra });
const ctx = ({ marks = [], markers = [] } = {}) => ({ marks: indexMarks(marks), orphanKeys: new Set(), worldMarkers: markers });
const route = (...stops) => addStops(startTool('route', { origin: START, originId: 'center' }), stops);
const xs = (r) => r.steps.map((s) => s.x);

test('los lugares salen en el orden de caminar menos, con lo que falta para cada uno', () => {
  const r = routeResult(route(village(300, 0), { x: 100, z: 0 }, { x: 200, z: 0, markerId: 'm1' }), ctx({ markers: [{ id: 'm1', name: 'Mina', x: 200, z: 0 }] }));
  assert.deepEqual(xs(r), [100, 200, 300]);
  assert.deepEqual(r.steps.map((s) => s.name), ['Un punto del mapa', 'Mina', 'Aldea']);
  assert.deepEqual(r.steps.map((s) => s.travel.distance), [100, 100, 100]);
  assert.deepEqual([r.distance, r.back], [300, null]);
});

test('regresar al inicio cuenta el regreso', () => {
  const tool = setRoute(route({ x: 100, z: 0 }), { back: true });
  const r = routeResult(tool, ctx());
  assert.deepEqual([r.distance, r.back], [200, 100]);
  assert.deepEqual(routeShapes(tool, r).map((s) => s.id), ['way-0', 'stop-0', 'way-back', 'origin']);
});

test('lo que revisas sale de la ruta, y se puede regresar', () => {
  let tool = route(village(100, 0), village(200, 0));
  const world = ctx({ marks: [mark('village', 100, 0, 'completed')] });
  let r = routeResult(tool, world);
  assert.deepEqual([xs(r), r.visited.map((v) => v.x)], [[200], [100]]);
  tool = setVisited(tool, r.visited[0].stop, false, r.visited[0].item.status);
  assert.deepEqual(xs(routeResult(tool, world)), [100, 200], 'cuenta desde el estado de ahora');
  tool = setVisited(tool, { x: 200, z: 0 }, true);
  r = routeResult(tool, world);
  assert.deepEqual(xs(r), [100]);
  assert.match(routeSummary(setVisited(tool, { x: 100, z: 0 }, true), routeResult(setVisited(tool, { x: 100, z: 0 }, true), world)), /Ruta terminada/);
});

test('una estructura que ya habías encontrado se puede agregar: sale cuando cambia otra vez', () => {
  const tool = route(village(100, 0, { status: 'found' }));
  assert.equal(routeResult(tool, ctx({ marks: [mark('village', 100, 0, 'found')] })).steps.length, 1);
  assert.equal(routeResult(tool, ctx({ marks: [mark('village', 100, 0, 'completed')] })).steps.length, 0);
});

test('va a donde está de verdad: la estructura corregida y el marcador que moviste', () => {
  const moved = mark('village', 100, 0, 'moved', { realX: 140, realZ: 8 });
  const [byPrediction] = routeResult(route(village(100, 0, { status: 'moved' })), ctx({ marks: [moved] })).steps;
  assert.deepEqual([byPrediction.x, byPrediction.z], [140, 8]);
  const [byReal] = routeResult(route(village(140, 8, { status: 'moved' })), ctx({ marks: [moved] })).steps;
  assert.deepEqual([byReal.item.predX, byReal.x], [100, 140]);
  const [marker] = routeResult(route({ x: 5, z: 5, markerId: 'm1' }), ctx({ markers: [{ id: 'm1', name: 'Mina', x: 50, z: 60 }] })).steps;
  assert.deepEqual([marker.x, marker.z], [50, 60]);
});

test('en el mapa: tocar agrega, tocar otra vez quita, y sigue esperando', () => {
  let tool = waitFor(startTool('route', { origin: START }), 'stop');
  tool = pickPoint(tool, { x: 10.7, z: 20.2 }, 'overworld', { type: 'village', status: 'unchecked' });
  assert.deepEqual([tool.stops, tool.waiting], [[{ x: 10, z: 20, markerId: null, type: 'village', was: 'unchecked', done: false }], 'stop']);
  assert.equal(routeFocus(tool, routeResult(tool, ctx())), null, 'el mapa no se mueve bajo el dedo');
  assert.deepEqual(pickPoint(tool, { x: 10, z: 20 }, 'overworld').stops, []);
  const from = pickPoint(waitFor(tool, 'origin'), { x: 7, z: 7 }, 'overworld');
  assert.deepEqual([from.origin, from.waiting, from.stops.length], [{ x: 7, z: 7 }, null, 1]);
  const menu = toolAfterMenu(null, 'route', { x: 1, z: 2 }, 'nether', {}, { route: { stops: tool.stops, origin: START } });
  assert.deepEqual([menu.stops.length, menu.waiting], [2, null]);
  assert.equal(removeStop(menu, { x: 1, z: 2 }).stops.length, 1);
});

test('lo pendiente de la zona: lo más cercano primero, sin lo revisado ni lo que ya está, y hasta donde cabe', () => {
  const item = (x, m = null) => toItem('village', x, 0, m);
  const tool = route(village(300, 0));
  const list = pendingStops([item(900), item(300), item(50, mark('village', 50, 0, 'found')), item(100)], tool);
  assert.deepEqual(list.map((s) => s.x), [100, 900]);
  const many = addStops(tool, Array.from({ length: 90 }, (_, i) => village(1000 + i, 0)));
  assert.equal(many.stops.length, MAX_ROUTE_STOPS);
  assert.ok(routeResult(many, ctx()));
});
