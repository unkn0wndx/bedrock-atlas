import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deathMarker,
  deathName,
  hereConvertedText,
  hereDistanceText,
  hereFocus,
  hereFromText,
  hereResult,
  hereShapes,
  hereStepsText,
  hereSummary,
  hereTimeText,
  meShape,
  needleTurn,
} from './here-tool.mjs';
import { setDestination, setMe, startTool } from './map-tools.mjs';

/** Los números van pegados a su palabra con un espacio que no se parte. */
const plain = (text) => text.replaceAll('\u00a0', ' ');
const at = (me, dim, dest, destDim, info) => setDestination(setMe(startTool('here'), me, dim), dest, destDim, info);

test('lo escrito: dos campos, o todo pegado en X', () => {
  assert.deepEqual(hereFromText({ x: '120', z: '-340' }), { x: 120, z: -340 });
  assert.deepEqual(hereFromText({ x: '184 70 -96', z: '' }), { x: 184, z: -96 });
  assert.deepEqual(hereFromText({ x: 'Posición: -12, 64, 7', z: ' ' }), { x: -12, z: 7 });
  assert.equal(hereFromText({ x: '120', z: '' }), null);
  assert.equal(hereFromText({ x: '', z: '' }), null);
  assert.equal(hereFromText({ x: '1 2 3', z: '5' }), null, 'con Z escrita, X tiene que ser un número');
});

test('en la misma dimensión: cuánto, hacia dónde y en cuánto tiempo', () => {
  const r = hereResult(at({ x: 0, z: 0 }, 'overworld', { x: -300, z: -400 }, 'overworld'), {});
  assert.equal(plain(hereDistanceText(r)), 'A 500 bloques hacia el noroeste');
  assert.equal(plain(hereStepsText(r)), '300 bloques al oeste y 400 al norte');
  assert.equal(plain(hereTimeText(r)), '1.9 min caminando · 1.5 min corriendo');
  assert.equal(r.converted, false);
  assert.equal(hereConvertedText(r, { dim: 'overworld' }), null);
});

test('lo que cambian X y Z, hacia los cuatro lados', () => {
  const steps = (dx, dz) => plain(hereStepsText({ travel: { dx, dz } }));
  assert.equal(steps(1240, -1200), '1,240 bloques al este y 1,200 al norte');
  assert.equal(steps(1, 1), '1 bloque al este y 1 al sur');
  assert.equal(steps(-20, 5), '20 bloques al oeste y 5 al sur');
  assert.equal(steps(-20, 0), '20 bloques al oeste');
  assert.equal(steps(20, 0), '20 bloques al este');
  assert.equal(steps(0, -7), '7 bloques al norte');
});

test('muy cerca y ya ahí', () => {
  const near = hereResult(at({ x: 0, z: 0 }, 'end', { x: 0, z: 1 }, 'end'), {});
  assert.equal(plain(hereDistanceText(near)), 'A 1 bloque hacia el sur');
  assert.equal(plain(hereStepsText(near)), '1 bloque al sur');
  assert.equal(plain(hereTimeText(near)), 'Menos de 1 min caminando');
  const there = at({ x: 5, z: 5 }, 'end', { x: 5, z: 5 }, 'end');
  assert.equal(plain(hereDistanceText(hereResult(there, {}))), 'Ya llegaste');
  assert.match(hereSummary(there, hereResult(there, {})), /ya llegaste/);
});

test('el destino en la otra dimensión se convierte a donde estás', () => {
  const tool = at({ x: 0, z: 0 }, 'nether', { x: 800, z: -80 }, 'overworld');
  const r = hereResult(tool, {});
  assert.deepEqual(r.goal, { x: 100, z: -10 });
  assert.equal(hereConvertedText(r, tool.me), 'Tu destino está en la superficie. En el Nether le corresponde X 100, Z -10.');
  const back = at({ x: 0, z: 0 }, 'overworld', { x: 10, z: -1 }, 'nether');
  assert.deepEqual(hereResult(back, {}).goal, { x: 84, z: -4 });
  assert.equal(hereConvertedText(hereResult(back, {}), back.me), 'Tu destino está en el Nether. En la superficie le corresponde X 84, Z -4.');
});

test('hacia el End no hay camino, y no se inventa', () => {
  const tool = at({ x: 0, z: 0 }, 'overworld', { x: 1000, z: 0 }, 'end');
  const r = hereResult(tool, {});
  assert.deepEqual([r.goal, r.travel], [null, null]);
  const lost = (destDim, meDim) => hereConvertedText({ converted: true, goal: null, dest: { dim: destDim } }, { dim: meDim });
  assert.equal(hereConvertedText(r, tool.me), 'Tu destino está en el End y tú en la superficie: ahí no hay un camino directo.');
  assert.match(lost('end', 'nether'), /en el End y tú en el Nether/);
  assert.match(lost('overworld', 'end'), /en la superficie y tú en el End/);
  assert.match(lost('nether', 'end'), /en el Nether y tú en el End/);
  assert.ok(hereSummary(tool, r).length > 0);
  assert.deepEqual(hereShapes(tool, r, 'overworld'), []);
  assert.equal(hereShapes(tool, r, 'end').length, 1);
});

test('el marcador de destino se sigue si lo mueven; si lo borran, queda el punto', () => {
  const tool = at({ x: 0, z: 0 }, 'overworld', { x: 10, z: 0 }, 'overworld', { markerId: 'm' });
  const moved = hereResult(tool, { worldMarkers: [{ id: 'm', dim: 'overworld', x: 0, z: 50, name: 'Base' }] });
  assert.deepEqual([moved.name, moved.goal], ['Base', { x: 0, z: 50 }]);
  const gone = hereResult(tool, { worldMarkers: [] });
  assert.deepEqual([gone.name, gone.goal], ['Un punto del mapa', { x: 10, z: 0 }]);
  const village = at({ x: 0, z: 0 }, 'overworld', { x: 10, z: 0 }, 'overworld', { type: 'village' });
  assert.equal(hereResult(village, {}).name, 'Aldea');
});

test('"Morí aquí": calavera roja con la fecha y la hora', () => {
  const when = new Date(2026, 11, 23, 9, 5);
  assert.equal(deathName(when), 'Morí aquí (23 dic, 09:05)');
  assert.deepEqual(deathMarker({ dim: 'nether', x: -4, z: 9 }, when), {
    dim: 'nether', category: 'other', name: 'Morí aquí (23 dic, 09:05)', x: -4, y: null, z: 9, icon: 'skull', color: 'red',
  });
});

test('"Tú" solo se dibuja en su dimensión', () => {
  assert.equal(meShape(null, 'nether'), null);
  assert.equal(meShape({ dim: 'nether', x: 1, z: 2 }, 'overworld'), null);
  assert.deepEqual(meShape({ dim: 'nether', x: 1, z: 2 }, 'nether'), { kind: 'point', id: 'me', x: 1, z: 2, variant: 'me', label: 'Tú' });
});

test('la línea va de "Tú" al destino, solo donde estás', () => {
  const tool = at({ x: 0, z: 0 }, 'overworld', { x: 30, z: 0 }, 'overworld');
  const r = hereResult(tool, {});
  assert.deepEqual(hereShapes(tool, r, 'overworld').map((s) => s.id), ['way', 'dest']);
  assert.deepEqual(hereShapes(tool, r, 'nether'), []);
  assert.deepEqual(hereFocus(tool, r, 'overworld').points, [{ x: 0, z: 0 }, { x: 30, z: 0 }]);
  assert.equal(hereFocus(tool, r, 'nether'), null);
  const onlyDest = setMe(tool, null);
  assert.deepEqual(hereShapes(onlyDest, hereResult(onlyDest, {}), 'overworld').map((s) => s.id), ['dest']);
});

test('el destino no tapa lo que ya se ve ahí', () => {
  const village = at({ x: 0, z: 0 }, 'overworld', { x: 30, z: 0 }, 'overworld', { type: 'village' });
  assert.equal(hereShapes(village, hereResult(village, {}), 'overworld').at(-1).variant, 'hit', 'un aro alrededor de la estructura');
  const arrived = at({ x: 30, z: 0 }, 'overworld', { x: 30, z: 0 }, 'overworld');
  assert.deepEqual(hereShapes(arrived, hereResult(arrived, {}), 'overworld'), [], 'al llegar, solo "Tú"');
  assert.equal(hereFocus(arrived, hereResult(arrived, {}), 'overworld').points.length, 1, 'y no se acerca de más');
});

test('la aguja de la brújula gira por el lado corto y termina en el rumbo', () => {
  assert.equal(needleTurn(350, 10), 370);
  assert.equal(needleTurn(10, 350), -10);
  assert.equal(needleTurn(0, 90), 90);
  let turn = 0;
  for (const deg of [270, 180, 90, 0, 315, 45, 200]) {
    const next = needleTurn(turn, deg);
    assert.ok(Math.abs(next - turn) <= 180, `${turn} a ${deg}`);
    assert.equal(((next % 360) + 360) % 360, deg);
    turn = next;
  }
});
