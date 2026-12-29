// La búsqueda por anillos con el motor real y con uno de mentira.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { distance } from '../../../core/tools/index.mjs';
import { biomeSearchY } from './biomes.mjs';
import { WANTS } from './inside.mjs';
import { SEARCH_LIMIT, advance, requestKey, startSearch } from './nearest-search.mjs';
import { createMapService } from './tiles.mjs';

const engine = await loadEngine();
const service = createMapService(engine);
const world = { seed: '4242', genVersion: '1.21.60' };
const call = async (op, args) => service.handle(op, args).result;

async function run(search, until, callEngine = call) {
  let s = search;
  while (!s.done && !until(s)) s = await advance(s, callEngine);
  return s;
}

test('estructuras: las mismas que una sola consulta del área, desde un punto negativo', async () => {
  const origin = { x: -1500, z: -700 };
  const s = await run(startSearch({ kind: 'structure', id: 'village', world, dim: 'overworld', origin }), (r) => r.reach >= 4000);
  const rect = { x0: origin.x - 4000, z0: origin.z - 4000, x1: origin.x + 4000, z1: origin.z + 4000 };
  const all = (await call('structures', { world, dim: 'overworld', types: ['village'], rect })).village;
  const keys = (list) => list.map((p) => `${p.x},${p.z}`).sort();
  assert.ok(all.length > 5);
  assert.deepEqual(keys(s.structures), keys(all));
  assert.equal(new Set(keys(s.structures)).size, s.structures.length, 'sin repetidas');
});

test('biomas: cada punto encontrado sí es de ese bioma, y van del más cercano al más lejano', async () => {
  for (const [biome, dim] of [['desert', 'overworld'], ['cherry_grove', 'overworld'], ['lush_caves', 'overworld'], ['deep_dark', 'overworld'], ['warped_forest', 'nether'], ['end_highlands', 'end']]) {
    const origin = { x: -333, z: 871 };
    const y = biomeSearchY(biome);
    const s = await run(startSearch({ kind: 'biome', id: biome, world, dim, origin, y }), (r) => r.patches.length >= 2);
    assert.ok(s.patches.length >= 1, biome);
    const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: DIM[dim] });
    for (const p of s.patches) {
      assert.equal(engine.biomeName(world.genVersion, gen.biomeAt(p.x, p.z, y)), biome, `${biome} en ${p.x}, ${p.z}`);
      assert.equal(p.distance, distance(origin, p));
    }
    gen.dispose?.();
    assert.ok(s.patches[0].distance <= s.reach + 200, biome);
  }
});

test('biomas: no hay uno claramente más cerca que el primero', async () => {
  const origin = { x: 0, z: 0 };
  const biome = 'pale_garden';
  const y = biomeSearchY(biome);
  const s = await run(startSearch({ kind: 'biome', id: biome, world, dim: 'overworld', origin, y }), (r) => r.patches.length >= 1);
  const [first] = s.patches;
  const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: DIM.overworld });
  // Todo a 1:4 dentro de ese radio, menos lo que cabe entre dos puntos de la búsqueda (16 bloques).
  const n = Math.ceil(first.distance / 4);
  const side = Math.min(n, 1000);
  const ids = gen.biomes({ scale: 4, x: -side, z: -side, w: 2 * side, h: 2 * side, y });
  let closer = 0;
  for (let j = 0; j < 2 * side; j++) {
    for (let i = 0; i < 2 * side; i++) {
      const d = Math.hypot((i - side) * 4 + 2, (j - side) * 4 + 2);
      if (d < first.distance - 32 && engine.biomeName(world.genVersion, ids[j * 2 * side + i]) === biome) closer++;
    }
  }
  gen.dispose?.();
  assert.equal(closer, 0, `primero a ${first.distance}`);
});

test('si ya estás en el bioma, es ese punto', async () => {
  const origin = { x: 1000, z: 1000 };
  const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: DIM.overworld });
  const biome = engine.biomeName(world.genVersion, gen.biomeAt(origin.x, origin.z, 256));
  gen.dispose?.();
  const s = await advance(startSearch({ kind: 'biome', id: biome, world, dim: 'overworld', origin, y: 256 }), call);
  assert.deepEqual([s.patches[0].x, s.patches[0].z, s.patches[0].distance], [1000, 1000, 0]);
});

test('sin resultados: llega al límite y termina', async () => {
  const nothing = async (op, { types }) => (op === 'structures' ? { [types[0]]: [] } : new Int32Array(0));
  for (const kind of ['structure', 'biome']) {
    const s = await run(startSearch({ kind, id: 'x', world, dim: 'overworld', origin: { x: 0, z: 0 }, y: 0 }), () => false, nothing);
    assert.deepEqual([s.done, s.reach, s.structures, s.patches], [true, SEARCH_LIMIT[kind], [], []]);
    assert.equal(await advance(s, nothing), s, 'ya no pide nada');
  }
});

test('las mazmorras se buscan en anillos chicos y no tan lejos, porque tardan', async () => {
  const origin = { x: 0, z: 300 };
  const ask = { kind: /** @type {const} */ ('structure'), id: 'dungeon', world: { seed: '4242', genVersion: '26.60' }, dim: /** @type {const} */ ('overworld'), origin };
  const any = await run(startSearch(ask), (r) => r.structures.length > 0);
  assert.ok(any.reach <= 300 && any.structures.some((p) => p.x === 10 && p.z === 247));
  const zombie = await run(startSearch({ ...ask, want: 'zombies' }), (r) => r.structures.length > 0);
  assert.deepEqual(zombie.structures, [{ x: 10, z: 247 }]);
  const nothing = async () => ({ dungeon: [] });
  const none = await run(startSearch(ask), () => false, nothing);
  assert.deepEqual([none.done, none.reach, none.limit], [true, 1000, 1000]);
});

test('si se cancela a la mitad no queda un anillo a medias', async () => {
  let calls = 0;
  const cancelled = async (op, args) => (++calls > 1 ? null : { [args.types[0]]: [{ x: 1, z: 1 }] });
  const first = await advance(startSearch({ kind: 'structure', id: 'x', world, dim: 'end', origin: { x: 0, z: 0 } }), cancelled);
  assert.equal(first.structures.length, 1);
  assert.equal(await advance(first, cancelled), null);
  assert.equal(first.step, 1, 'lo ya visto no cambia');
});

test('un bioma desconocido da un error claro', () => {
  assert.throws(() => service.handle('biomeCells', { world, dim: 'overworld', biome: 'no_existe', y: 0, rect: { x0: 0, z0: 0, x1: 0, z1: 0 }, fine: true, origin: { x: 0, z: 0 } }), /Bioma desconocido/);
});

test('los colores salen por nombre, y la búsqueda cambia de llave con cada dato', async () => {
  const colors = await call('biomeColors', { genVersion: '1.21.60', biomes: ['desert', 'cherry_grove'] });
  assert.match(colors.desert, /^#[0-9a-f]{6}$/);
  assert.notEqual(colors.desert, colors.cherry_grove);
  const r = { kind: 'biome', id: 'desert', world, dim: 'overworld', origin: { x: 0, z: 0 }, y: 256 };
  assert.equal(requestKey(null), null);
  assert.equal(requestKey(r), requestKey({ ...r, origin: { x: 0, z: 0 } }));
  assert.notEqual(requestKey(r), requestKey({ ...r, origin: { x: 1, z: 0 } }));
  assert.notEqual(requestKey(r), requestKey({ ...r, id: 'plains' }));
});

test('con una condición: la primera es de verdad la más cercana que la cumple', async () => {
  const origin = { x: 300, z: -900 };
  for (const [id, want, dim] of [['end_city', 'ship', 'end'], ['village', 'weaponsmith', 'overworld'], ['igloo', 'basement', 'overworld'], ['bastion_remnant', 'treasure', 'nether'], ['stronghold', 'eyes', 'overworld']]) {
    const s = await run(startSearch({ kind: 'structure', id, want, world, dim, origin }), (r) => r.structures.some((p) => distance(origin, p) <= r.reach));
    const first = s.structures.map((p) => ({ ...p, distance: distance(origin, p) })).sort((a, b) => a.distance - b.distance)[0];
    assert.ok(first, id);
    const r = Math.ceil(first.distance) + 1;
    const rect = { x0: origin.x - r, z0: origin.z - r, x1: origin.x + r, z1: origin.z + r };
    const all = (await call('structures', { world, dim, types: [id], rect }))[id];
    const details = await call('details', { world, dim, type: id, positions: all });
    const best = Math.min(...all.filter((_, i) => details[i] && WANTS()[want].matches(details[i])).map((p) => distance(origin, p)));
    assert.equal(first.distance, best, id);
  }
});

/** Un motor de mentira: estructuras en fila y lo que tiene cada una. */
const fake = (row, inside) => async (op, args) => (op === 'structures'
  ? { [args.types[0]]: row.filter((p) => p.x >= args.rect.x0 && p.x <= args.rect.x1 && args.rect.z0 <= 0 && args.rect.z1 >= 0) }
  : args.positions.map((p) => inside(p.x)));
const wanted = (id, want, extra) => startSearch({ kind: 'structure', id, want, extra, world, dim: 'overworld', origin: { x: 0, z: 0 } });
const row = Array.from({ length: 200 }, (_, i) => ({ x: (i + 1) * 90, z: 0 }));

test('con una condición: mira solo lo necesario, y cada petición es corta', async () => {
  let looked = 0;
  let biggest = 0;
  const engineCall = fake(row, (x) => ({ zombie: x === 90 * 60 }));
  const s = await run(wanted('village', 'zombie'), (r) => r.structures.length > 0, async (op, args) => {
    if (op === 'details') {
      looked += args.positions.length;
      biggest = Math.max(biggest, args.positions.length);
    }
    return engineCall(op, args);
  });
  assert.deepEqual(s.structures, [{ x: 5400, z: 0 }]);
  assert.ok(looked >= 60 && looked < 70, `vio ${looked}`);
  assert.equal(biggest, 8);
  assert.ok(s.reach >= 5400, 'ya se sabe que no hay otra más cerca');
});

test('con una condición: si ninguna cumple llega al límite, y cuenta las que no se saben', async () => {
  const s = await run(wanted('stronghold', 'eyes'), () => false, fake(row, (x) => (x === 90 ? null : { eyes: x === 180 ? null : 0 })));
  assert.deepEqual([s.done, s.reach, s.structures, s.pending, s.unknown], [true, SEARCH_LIMIT.structure, [], [], 2]);
});

test('con una condición: las que corregiste se ven primero, y una sola vez', async () => {
  const seenAt = [];
  const s = await run(wanted('igloo', 'basement', [{ x: 9000, z: 0 }]), () => false, fake(row, (x) => {
    seenAt.push(x);
    return { basement: x === 9000 };
  }));
  assert.equal(seenAt[0], 9000);
  assert.equal(new Set(seenAt).size, seenAt.length);
  assert.deepEqual(s.structures, [{ x: 9000, z: 0 }]);
});

test('con una condición: si se cancela a la mitad se puede seguir donde iba', async () => {
  const engineCall = fake(row, () => ({ zombie: false }));
  const first = await advance(wanted('village', 'zombie'), engineCall);
  assert.equal(await advance(first, async () => null), null);
  const next = await advance(first, engineCall);
  assert.ok(next.reach > first.reach);
  assert.notEqual(requestKey(first.request), requestKey({ ...first.request, want: 'weaponsmith' }));
});
