import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixMarker, portalShapes, portalsHeadline, portalsOf, portalsResult, portalsSummary, rowPoints } from './portals-tool.mjs';

const m = (id, dim, x, z, y = 64, extra = {}) => ({ id, name: id, category: 'portal', dim, x, y, z, ...extra });
const check = (...markers) => portalsResult(portalsOf(markers));

test('solo cuentan los marcadores de categoría Portal de la superficie y el Nether', () => {
  const list = portalsOf([m('a', 'overworld', 0, 0), m('b', 'end', 0, 0), m('c', 'nether', 0, 0, null), m('d', 'overworld', 5, 5, 64, { category: 'base' })]);
  assert.deepEqual(list.map((p) => [p.id, p.y]), [['a', 64], ['c', null]]);
  assert.equal(check(m('d', 'overworld', 5, 5, 64, { category: 'other', name: 'Portal viejo' })), null, 'ni aunque se llame Portal');
});

test('el orden no depende de cómo lleguen los marcadores', () => {
  const markers = [m('Zeta', 'overworld', 5000, 0), m('N', 'nether', 0, 0), m('Árbol', 'overworld', 0, 0), m('Base', 'overworld', 40, 0)];
  const ids = (list) => portalsOf(list).map((p) => p.id);
  assert.deepEqual(ids(markers), ['Árbol', 'Base', 'Zeta', 'N']);
  assert.deepEqual(ids([...markers].reverse()), ids(markers));
});

test('sin portales no hay resultado', () => {
  assert.equal(portalsResult([]), null);
  assert.match(portalsSummary(null), /todavía no marcas ninguno/);
  assert.deepEqual(portalShapes(null, 'overworld'), []);
});

test('un par que conecta bien es un solo renglón', () => {
  const r = check(m('Casa', 'overworld', 800, 0), m('Fortaleza', 'nether', 100, 0));
  assert.equal(r.rows.length, 1);
  assert.deepEqual([r.rows[0].title, r.rows[0].tone, r.rows[0].text, r.rows[0].fix], ['Casa ↔ Fortaleza', 'ok', 'Conectan de ida y vuelta.', null]);
  assert.equal(portalsHeadline(r), 'Todos conectan bien');
  assert.deepEqual(portalShapes(r, 'overworld').map((s) => [s.id, s.variant]), [['go-Casa', 'link-ok'], ['far-Fortaleza', 'far-portal']]);
});

test('un cruzado: qué pasa, con quién comparte y dónde poner el que falta', () => {
  const r = check(m('A', 'overworld', 0, 0), m('B', 'overworld', 40, 0), m('N', 'nether', 0, 0));
  const [bad, ok] = r.rows;
  assert.equal(bad.tone, 'bad');
  assert.equal(bad.text, 'Está cruzado: sales en «N», pero al volver apareces en «A».');
  assert.deepEqual(bad.notes, ['«A» también sale por ahí.']);
  assert.equal(bad.fix, 'Para que conecte bien, pon un portal en el Nether en X 5, Z 0, en Y 64.');
  assert.equal(ok.title, 'A ↔ N');
  assert.deepEqual(ok.notes, ['«B» también sale por uno de estos dos.']);
  assert.equal(portalsHeadline(r), 'Hay 1 portal por arreglar');
  assert.equal(portalsSummary(r), 'Mis portales: hay 1 portal por arreglar');
  const lines = portalShapes(r, 'overworld').filter((s) => s.kind === 'line');
  assert.deepEqual(lines.map((s) => [s.id, s.label]), [['go-A', null], ['go-B', 'Ida'], ['back-B', 'Vuelta']], 'el problema, encima');
  assert.ok(portalShapes(r, 'nether').some((s) => s.id === 'fix-B' && s.x === 5), 'el que falta se dibuja en su dimensión');
  assert.ok(!portalShapes(r, 'nether').some((s) => s.id === 'far-B'), 'B cae justo ahí: no se dibuja encima');
  assert.ok(!portalShapes(r, 'overworld').some((s) => s.id === 'fix-B'));
  assert.deepEqual(portalShapes(r, 'end'), []);
});

test('sin pareja: dónde se buscó y dónde ponerlo', () => {
  const r = check(m('Mina', 'overworld', -1000, 240, null));
  assert.equal(r.rows[0].text, 'No tiene pareja: no marcaste ningún portal cerca de X -125, Z 30 en el Nether. Al cruzarlo, el juego haría uno nuevo.');
  assert.match(r.rows[0].fix, /en X -125, Z 30, a la misma altura que este\.$/);
  assert.deepEqual(fixMarker(r.rows[0].link), { dim: 'nether', category: 'portal', name: 'Portal de Mina (Nether)', x: -125, y: null, z: 30 });
});

test('la vuelta sin portal cerca', () => {
  const r = check(m('A', 'overworld', 0, 0), m('N', 'nether', 100, 0));
  assert.match(r.rows[0].text, /Sales en «N», pero al volver no hay ningún portal tuyo cerca/);
});

test('sin la altura de alguno, "lo más probable" en vez de afirmar', () => {
  const r = check(m('A', 'overworld', 0, 0), m('N', 'nether', 0, 0, null), m('M', 'nether', 6, 0));
  const pair = r.rows.find((x) => x.title === 'A ↔ N');
  assert.equal(pair.tone, 'maybe');
  assert.equal(pair.text, 'Lo más probable es que conecten de ida y vuelta.');
  assert.match(pair.notes[0], /escribe la Y de «N» en su marcador/);
  assert.ok(portalShapes(r, 'nether').some((s) => s.variant === 'link-maybe'));
});

test('un empate se dice como empate', () => {
  const r = check(m('A', 'overworld', 0, 0), m('N', 'nether', 6, 0), m('M', 'nether', -6, 0));
  assert.ok(r.rows.some((x) => x.notes.some((n) => n.includes('misma distancia'))));
});

test('a la altura de este no cabe: da la más cercana que sí', () => {
  const r = check(m('Hondo', 'overworld', 0, 0, -50));
  assert.match(r.rows[0].fix, /en Y 6 \(a la altura de este no cabe\)\.$/);
});

test('si uno nuevo no alcanza, no se ofrece guardarlo', () => {
  const r = check(m('A', 'overworld', 4, 4), m('B', 'overworld', 6, 4), m('N', 'nether', 0, 0));
  const bad = r.rows.find((x) => x.tone === 'bad');
  assert.match(bad.fix, /demasiado cerca de «B»/);
  assert.equal(bad.link.fix.works, false);
  assert.ok(!portalShapes(r, 'nether').some((s) => s.id === 'fix-B'));
});

test('guardar el que falta deja todo conectado', () => {
  const markers = [m('A', 'overworld', 0, 0), m('B', 'overworld', 40, 0), m('N', 'nether', 0, 0)];
  const fix = fixMarker(check(...markers).rows[0].link);
  assert.equal(fix.name, 'Portal de B (Nether)');
  const after = check(...markers, { id: 'nuevo', ...fix });
  assert.deepEqual([after.bad, after.maybe, after.rows.length], [0, 0, 2]);
  const far = portalShapes(after, 'overworld').filter((s) => s.variant === 'far-portal').map((s) => s.label);
  assert.deepEqual(far.sort(), ['N (Nether)', 'Portal de B (Nether)'], 'la dimensión se dice una sola vez');
});

test('el nombre del que falta cabe y no dice "Portal de Portal"', () => {
  const [row] = check(m('Portal al Nether', 'overworld', 0, 0)).rows;
  assert.equal(fixMarker(row.link).name, 'Portal al Nether (Nether)');
  const [long] = check(m('x'.repeat(100), 'nether', 0, 0)).rows;
  assert.ok(fixMarker(long.link).name.length <= 100);
  assert.match(fixMarker(long.link).name, /\(superficie\)$/);
});

test('"Ver en el mapa" muestra los portales del renglón en la dimensión del primero', () => {
  const r = check(m('A', 'overworld', 0, 0), m('B', 'overworld', 40, 0), m('N', 'nether', 0, 0));
  assert.deepEqual(rowPoints(r.rows[0]), { dim: 'overworld', points: [{ x: 40, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 0 }] });
});

test('dos portales que se llaman igual se distinguen por dónde están', () => {
  const named = (id, name, ...rest) => ({ ...m(id, ...rest), name });
  const r = check(named('a', 'Base', 'overworld', 0, 0), m('B', 'overworld', 40, 0), named('n', 'Base', 'nether', 0, 0));
  assert.equal(r.rows[0].text, 'Está cruzado: sales en «Base (Nether)», pero al volver apareces en «Base (superficie)».');
  assert.equal(r.rows[1].title, 'Base (superficie) ↔ Base (Nether)');
  assert.deepEqual(portalShapes(r, 'overworld').filter((s) => s.variant === 'far-portal').map((s) => s.label), ['Base (Nether)'], 'la dimensión se dice una sola vez');
  assert.equal(fixMarker(r.rows[0].link).name, 'Portal de B (Nether)');

  const twins = check(named('a', 'Base', 'overworld', 0, 0), named('b', 'Base', 'overworld', 40, 0), m('N', 'nether', 0, 0));
  assert.equal(twins.rows[0].title, 'Base (superficie, X 40, Z 0)');
  assert.equal(twins.rows[0].text, 'Está cruzado: sales en «N», pero al volver apareces en «Base (superficie, X 0, Z 0)».');
  assert.equal(fixMarker(twins.rows[0].link).name, 'Portal de Base (Nether)');
});
