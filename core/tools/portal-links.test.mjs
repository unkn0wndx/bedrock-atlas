import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditPortals, portalExit } from './portal-links.mjs';

const ow = (id, x, z, y = 64) => ({ id, dim: 'overworld', x, y, z });
const ne = (id, x, z, y = 64) => ({ id, dim: 'nether', x, y, z });
const byId = (links) => Object.fromEntries(links.map((l) => [l.portal.id, l]));

test('un par bien puesto va y vuelve, también en negativos', () => {
  const links = byId(auditPortals([ow('casa', -801, -17), ne('n', -101, -3)]));
  assert.equal(links.casa.status, 'paired');
  assert.equal(links.casa.exit.portal.id, 'n');
  assert.equal(links.n.status, 'paired');
  assert.equal(links.casa.sure, true);
  assert.equal(links.casa.fix, null);
});

test('Y no se convierte al cruzar', () => {
  assert.deepEqual(portalExit(ow('a', 800, 80, -30), []).target, { dim: 'nether', x: 100, y: -30, z: 10 });
  assert.deepEqual(portalExit(ne('a', 100, 10, 90), []).target, { dim: 'overworld', x: 804, y: 90, z: 84 });
});

test('justo en el límite de 128 bloques lo encuentra; un bloque más allá, no', () => {
  const at = (x, z) => portalExit(ow('a', 0, 0), [ne('n', x, z)]).portal?.id ?? null;
  assert.equal(at(128, 0), 'n');
  assert.equal(at(-128, 128), 'n', 'es un cuadrado: la esquina también cuenta');
  assert.equal(at(129, 0), null);
  assert.equal(at(0, -129), null);
  // De regreso el centro es ×8 + 4.
  const back = (x) => portalExit(ne('n', 0, 0), [ow('a', x, 4)]).portal?.id ?? null;
  assert.equal(back(132), 'a');
  assert.equal(back(133), null);
  assert.equal(back(-124), 'a');
  assert.equal(back(-125), null);
});

test('cruzado: entras por uno y al volver sales en otro', () => {
  // Los dos de la superficie llegan al mismo del Nether, que regresa al más cercano.
  const links = auditPortals([ow('b', 40, 0), ow('a', 0, 0), ne('n', 0, 0)]);
  const { a, b, n } = byId(links);
  assert.equal(a.status, 'paired');
  assert.equal(n.status, 'paired');
  assert.equal(b.status, 'crossed');
  assert.equal(b.exit.portal.id, 'n');
  assert.equal(b.back.portal.id, 'a');
  assert.deepEqual(b.sharedWith.map((p) => p.id), ['a']);
  assert.deepEqual(a.sharedWith.map((p) => p.id), ['b']);
  assert.equal(links[0].portal.id, 'b', 'el problema va primero');
});

test('el arreglo de un cruzado: el portal que falta, sin estorbar al par que ya sirve', () => {
  const { b } = byId(auditPortals([ow('a', 0, 0), ow('b', 40, 0), ne('n', 0, 0)]));
  assert.deepEqual(b.fix.place, { dim: 'nether', x: 5, y: 64, z: 0 });
  assert.equal(b.fix.works, true);
  assert.deepEqual(b.fix.breaks, []);
  const after = byId(auditPortals([ow('a', 0, 0), ow('b', 40, 0), ne('n', 0, 0), { ...b.fix.place, id: 'nuevo' }]));
  assert.deepEqual(Object.values(after).map((l) => l.status), ['paired', 'paired', 'paired', 'paired']);
});

test('sin pareja: dice dónde ponerla, desde la superficie y desde el Nether', () => {
  const { a, n } = byId(auditPortals([ow('a', 1000, -1000, 70), ne('n', -500, 500, 40)]));
  assert.equal(a.status, 'alone');
  assert.equal(a.back, null);
  assert.deepEqual(a.fix.place, { dim: 'nether', x: 125, y: 70, z: -125 });
  assert.equal(a.fix.works, true);
  assert.equal(n.status, 'alone');
  assert.deepEqual(n.fix.place, { dim: 'overworld', x: -3996, y: 40, z: 4004 });
  assert.equal(n.fix.works, true);
});

test('la vuelta sin portal cerca: 128 bloques del Nether son 1024 de la superficie', () => {
  // El del Nether está dentro de los 128 de ida, pero de vuelta cae muy lejos.
  const { a, n } = byId(auditPortals([ow('a', 0, 0), ne('n', 100, 0)]));
  assert.equal(a.exit.portal.id, 'n');
  assert.equal(a.status, 'no-return');
  assert.equal(n.status, 'alone');
  assert.equal(a.fix.works, true);
});

test('la altura decide cuál gana', () => {
  const near = ne('abajo', 0, 0, 20);
  const far = ne('arriba', 10, 0, 100);
  assert.equal(portalExit(ow('a', 0, 0, 25), [near, far]).portal.id, 'abajo');
  assert.equal(portalExit(ow('a', 0, 0, 95), [near, far]).portal.id, 'arriba');
});

test('sin Y: con un solo candidato es seguro; con varios, solo lo más probable', () => {
  const one = portalExit(ow('a', 0, 0, null), [ne('n', 5, 5, null)]);
  assert.deepEqual([one.portal.id, one.sure], ['n', true]);
  const two = portalExit(ow('a', 0, 0, null), [ne('n', 5, 5, 60), ne('m', 9, 9, 60)]);
  assert.deepEqual([two.portal.id, two.sure], ['n', false]);
  assert.equal(portalExit(ow('a', 0, 0, 60), [ne('n', 5, 5, 60), ne('m', 9, 9, null)]).sure, false, 'falta la de un candidato');
  const { a } = byId(auditPortals([ow('a', 0, 0), { ...ne('n', 0, 0), y: undefined }, ne('m', 6, 0)]));
  assert.equal(a.sure, false);
});

test('un empate no se da por seguro', () => {
  const tie = portalExit(ow('a', 0, 0), [ne('m', 6, 0), ne('n', -6, 0)]);
  assert.deepEqual([tie.tie, tie.sure], [true, false]);
});

test('si la altura no cabe en la otra dimensión, da la más cercana que sí', () => {
  const { a, b, c } = byId(auditPortals([ow('a', 0, 0, -40), ow('b', 4000, 0, 200), ow('c', 9000, 0, null)]));
  assert.deepEqual([a.fix.place.y, a.fix.moved, a.fix.works], [6, true, true]);
  assert.deepEqual([b.fix.place.y, b.fix.moved], [119, true]);
  assert.deepEqual([c.fix.place.y, c.fix.moved, c.fix.works], [null, false, true]);
});

test('dos portales casi encimados no se separan con uno nuevo', () => {
  const { b } = byId(auditPortals([ow('a', 4, 4), ow('b', 6, 4), ne('n', 0, 0)]));
  assert.equal(b.status, 'crossed');
  assert.equal(b.fix.works, false);
});

test('avisa si el portal nuevo le quita la conexión a un par', () => {
  // "p" conecta con uno que le queda a 9 bloques; el que le falta a "b" le quedaría a 7.
  const { p, b } = byId(auditPortals([ow('p', 60, 0), ow('b', 4, 0), ne('n', 16, 0)]));
  assert.equal(p.status, 'paired');
  assert.equal(b.status, 'crossed');
  assert.deepEqual(b.fix.place, { dim: 'nether', x: 0, y: 64, z: 0 });
  assert.deepEqual([b.fix.works, b.fix.breaks.map((q) => q.id)], [true, ['p', 'n']]);
});

test('sin portales, o solo del End, no hay nada que revisar', () => {
  assert.deepEqual(auditPortals([]), []);
  assert.deepEqual(auditPortals([{ id: 'e', dim: 'end', x: 0, y: 60, z: 0 }]), []);
});
