// Qué hay adentro de las estructuras: structureDetails().
//
// Los valores marcados con "Chunkbase" se compararon a mano contra su mapa
// (docs/decisions/0024-que-hay-adentro.md). Si cambian, vuelve a comparar antes de
// aceptar el cambio. Los demás solo avisan que el motor cambió.

import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { DIM, loadEngine } from '../index.mjs';

const engine = await loadEngine();
const SEEDS = { a: ['26.60', '4242'], b: ['1.21.60', '-899768065723880815'] };
const TYPES = [
  ['end_city', 'end'], ['village', 'overworld'], ['igloo', 'overworld'],
  ['stronghold', 'overworld'], ['fortress', 'nether'], ['bastion_remnant', 'nether'],
];

const worlds = new Map();
function world(version, seed, dim) {
  const key = `${version} ${seed} ${dim}`;
  if (!worlds.has(key)) worlds.set(key, engine.world({ version, seed, dim: DIM[dim] }));
  return worlds.get(key);
}
after(() => worlds.forEach((w) => w.dispose()));

const square = (r) => ({ x0: -r, z0: -r, x1: r, z1: r });
const at = (...places) => places.map(([x, z]) => ({ x, z }));

test('barcos de las ciudades del End (Chunkbase)', () => {
  const w = world(...SEEDS.b, 'end');
  const cities = w.structures('end_city', square(2000));
  const withShip = cities.filter((_, i) => w.structureDetails('end_city', cities)[i].ship);
  assert.deepEqual(withShip.map((c) => `${c.x},${c.z}`).sort(),
    ['-1224,-568', '-1528,392', '-1576,-856', '1064,-600', '1336,1960', '1992,408']);
  assert.deepEqual(w.structureDetails('end_city', at([1064, -600], [-1544, -568])),
    [{ ship: { x: 1129, z: -597 } }, { ship: null }]);
});

test('aldeas: zombis, edificios y cofres de herrero (Chunkbase)', () => {
  const w = world(...SEEDS.b, 'overworld');
  const places = at([-1016, -3144], [1864, 2920], [-5304, -3448], [216, -2568], [344, -4120], [4936, 3448]);
  const d = w.structureDetails('village', places);
  assert.deepEqual(d.map((v) => v.zombie), [false, false, false, false, true, true]);
  assert.deepEqual(d.slice(0, 4).map((v) => v.buildings), [20, 22, 36, 12]);
  assert.deepEqual(d.map((v) => v.weaponsmiths.filter((h) => h.chest).length), [3, 2, 0, 1, 0, 1]);
  // Los otros dos herreros no los da Chunkbase.
  assert.deepEqual(d[2].armorers, [{ x: -5367, z: -3456 }, { x: -5398, z: -3445 }, { x: -5318, z: -3474 }]);
  assert.deepEqual(d[2].toolsmiths, [{ x: -5380, z: -3456 }, { x: -5287, z: -3452 }]);
});

test('iglús con sótano (Chunkbase)', () => {
  const w = world(...SEEDS.b, 'overworld');
  const igloos = w.structures('igloo', square(6000));
  const details = w.structureDetails('igloo', igloos);
  assert.deepEqual(igloos.filter((_, i) => details[i].basement).map((p) => `${p.x},${p.z}`).sort(),
    ['-1016,1768', '-4968,-3336', '-5336,-3720', '5400,-728', '5432,3224', '5800,1256']);
});

test('ojos en el portal y dónde queda (Chunkbase)', () => {
  const a = world(...SEEDS.a, 'overworld');
  const b = world(...SEEDS.b, 'overworld');
  const eyes = (w, places) => w.structureDetails('stronghold', at(...places)).map((s) => s.eyes);
  assert.deepEqual(eyes(a, [[4308, 964], [-10780, -5484], [1252, -1052]]), [3, 4, 0]);
  assert.deepEqual(eyes(b, [[-4764, 180], [1828, 13988], [1700, -1276], [-1916, 1156]]), [3, 4, 2, 1]);
  // Antes de la 26.50, una aldea en el mismo chunk cambia los ojos según el orden
  // en que se generó: no se puede saber.
  assert.deepEqual(eyes(b, [[-2908, -1484], [212, -2572]]), [null, null]);
  for (const [w, x, z, portal] of [
    [a, 4308, 964, [4309, 33, 895]], [a, 1252, -1052, [1215, -27, -1045]],
    [b, -2908, -1484, [-2877, 40, -1504]], [b, 1700, -1276, [1700, 1, -1238]],
  ]) {
    const p = w.structureY('stronghold', x, z);
    assert.deepEqual([p.x, p.y, p.z], portal);
  }
});

test('tipo de bastión (Chunkbase)', () => {
  const w = world(...SEEDS.a, 'nether');
  const kinds = w.structureDetails('bastion_remnant', at([312, 248], [-472, 408], [648, -840], [520, -248]));
  assert.deepEqual(kinds, [{ kind: 'treasure' }, { kind: 'hoglin_stable' }, { kind: 'housing' }, { kind: 'bridge' }]);
});

test('fortalezas del Nether: generadores y verrugas (sin comparar)', () => {
  const w = world(...SEEDS.a, 'nether');
  assert.deepEqual(w.structureDetails('fortress', at([-1048, 1112], [-648, 792])), [
    { blazeSpawners: [{ x: -1023, y: 68, z: 1122 }, { x: -1038, y: 56, z: 1176 }], wartRooms: [{ x: -1045, z: 1208 }] },
    { blazeSpawners: [{ x: -645, y: 58, z: 780 }, { x: -626, y: 58, z: 780 }], wartRooms: [] },
  ]);
});

test('pedirlas juntas da lo mismo que una por una, y en el mismo orden', () => {
  for (const [type, dim] of TYPES) {
    const w = world(...SEEDS.a, dim);
    const places = w.structures(type, square(type === 'stronghold' ? 9000 : 2500));
    assert.ok(places.length > 1, `${type}: la zona de prueba quedó vacía`);
    const together = w.structureDetails(type, places);
    assert.ok(together.every(Boolean), `${type}: hay predicciones sin contenido`);
    assert.deepEqual(together, places.map((p) => w.structureDetails(type, [p])[0]), type);
    assert.deepEqual(w.structureDetails(type, places.toReversed()), together.toReversed(), type);
  }
});

test('el contenido es el mismo en todas las generaciones desde la 1.18', () => {
  for (const [type, dim] of TYPES.filter(([t]) => t !== 'stronghold')) {
    const ref = world(...SEEDS.a, dim);
    const places = ref.structures(type, square(2000));
    const expected = new Map(places.map((p, i) => [`${p.x},${p.z}`, ref.structureDetails(type, places)[i]]));
    for (const version of ['1.18', '1.20', '1.21.60', '26.30']) {
      const w = world(version, SEEDS.a[1], dim);
      const shared = w.structures(type, square(2000)).filter((p) => expected.has(`${p.x},${p.z}`));
      assert.ok(shared.length > 0, `${type} ${version}`);
      assert.deepEqual(w.structureDetails(type, shared), shared.map((p) => expected.get(`${p.x},${p.z}`)), `${type} ${version}`);
    }
  }
});

test('null cuando no se sabe', () => {
  const w = world(...SEEDS.a, 'overworld');
  const [village] = w.structures('village', square(2500));
  assert.deepEqual(w.structureDetails('village', []), []);
  assert.deepEqual(w.structureDetails('village', [{ x: village.x + 16, z: village.z }, village])[0], null, 'posición no predicha');
  assert.ok(w.structureDetails('village', [{ x: village.x + 16, z: village.z }, village])[1], 'la otra sí');
  assert.deepEqual(w.structureDetails('igloo', [village]), [null], 'otro tipo');
  for (const type of ['monument', 'abandoned_camp', 'no_existe', 'constructor']) {
    assert.deepEqual(w.structureDetails(type, [village]), [null], type);
  }
  assert.deepEqual(w.structureDetails('bastion_remnant', at([312, 248])), [null], 'otra dimensión');
  const old = world('1.17.30', '4242', 'overworld');
  const before = old.structures('village', square(2500));
  assert.ok(before.length > 0);
  assert.ok(old.structureDetails('village', before).every((d) => d === null), 'antes de la 1.18');
});
