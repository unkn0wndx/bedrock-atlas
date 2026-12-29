// "Dónde hacer mi base" con el motor real, comparada con revisar todo el área de una vez.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { BASE_CELL, distance } from '../../../core/tools/index.mjs';
import { SURFACE_Y } from './biomes.mjs';
import { MAX_SPOTS, advanceBase, baseKey, startBase } from './base-search.mjs';
import { SEA, baseRequest } from './base-tool.mjs';
import { WANTS } from './inside.mjs';
import { startTool } from './map-tools.mjs';
import { createMapService } from './tiles.mjs';

const engine = await loadEngine();
const service = createMapService(engine);
const call = async (op, args) => service.handle(op, args).result;
const village = { kind: 'structure', id: 'village' };
const smith = { ...village, want: 'weaponsmith' };
const zombies = { ...village, want: 'zombie' };
const trials = { kind: 'structure', id: 'trial_chambers' };
const sea = { kind: 'biome', id: SEA };
const cherry = { kind: 'biome', id: 'cherry_grove' };

function request({ seed = '4242', genVersion = '1.21.60', origin = { x: 0, z: 0 }, near = 500, wishes, marks = new Map() }) {
  const tool = { ...startTool('base', { origin }), near, wishes };
  return baseRequest(tool, { world: { seed, genVersion }, dim: 'overworld', marks, orphanKeys: new Set() });
}

async function run(req, callEngine = call) {
  let s = startBase(req);
  while (!s.done) s = await advanceBase(s, callEngine);
  return s;
}

/** Los cuadros que cumplen hasta `reach`, mirando cada cuadro contra todo lo que hay. */
function exhaustive({ world, origin, near, wishes }, reach) {
  const gen = engine.world({ version: world.genVersion, seed: world.seed, dim: DIM.overworld });
  const from = Math.floor(-(reach + near) / BASE_CELL) - 6;
  const w = 2 * -from;
  const c0 = { x: Math.floor(origin.x / BASE_CELL) + from, z: Math.floor(origin.z / BASE_CELL) + from };
  const names = Array.from(gen.biomes({ scale: BASE_CELL, x: c0.x, z: c0.z, w, h: w, y: SURFACE_Y }), (id) => engine.biomeName(world.genVersion, id));
  const at = (k) => ({ x: (c0.x + (k % w)) * BASE_CELL + 16, z: (c0.z + Math.floor(k / w)) * BASE_CELL + 16 });
  const area = { x0: origin.x - reach - near, z0: origin.z - reach - near, x1: origin.x + reach + near, z1: origin.z + reach + near };
  const lists = wishes.map((wish) => {
    if (wish.kind === 'structure') {
      const all = gen.structures(wish.id, area);
      if (!wish.want) return all;
      const inside = gen.structureDetails(wish.id, all);
      return all.filter((_, i) => WANTS()[wish.want].matches(inside[i]));
    }
    const has = names.map((n) => wish.biomes.includes(n));
    // El mar, solo donde cabe un cuadrado de 5 × 5 cuadros.
    const wide = (k) => Array.from({ length: 25 }, (_, s) => k - (s % 5) - Math.floor(s / 5) * w).some((c) => c >= 0 && Array.from({ length: 25 }, (_, s) => c + (s % 5) + Math.floor(s / 5) * w).every((q) => has[q]));
    return names.flatMap((_, k) => (has[k] && (!wish.wide || wide(k)) ? [at(k)] : []));
  });
  gen.dispose();
  return names.flatMap((n, k) => {
    const p = at(k);
    return !/ocean|river/.test(n) && distance(p, origin) <= reach && lists.every((list) => list.some((q) => distance(p, q) <= near)) ? [p] : [];
  });
}

test('los lugares son los que salen de revisar todo el mapa, cuadro por cuadro', async () => {
  for (const [seed, wishes, near, origin] of [
    ['4242', [village, sea], 250, { x: 0, z: 0 }],
    ['4242', [village, cherry, trials], 500, { x: -1300, z: 721 }],
    ['-899768065723880815', [village, trials], 250, { x: 340, z: -77 }],
    ['4242', [smith, sea], 500, { x: 0, z: 0 }],
  ]) {
    const req = request({ seed, wishes, near, origin });
    const s = await run(req);
    assert.ok(s.complete && s.spots.length === MAX_SPOTS, seed);
    const farthest = s.spots.at(-1).distance;
    const good = exhaustive(req, Math.ceil(farthest) + near);
    // Afinar el punto (en tierra, en el bloque) lo mueve menos de un cuadro.
    for (const p of s.spots) assert.ok(good.some((c) => distance(c, p) <= BASE_CELL * 1.5), 'cumple');
    // Ninguna zona que cumple queda sin decirse: lo más cercano que falta está más lejos.
    const left = good.filter((c) => s.spots.every((p) => distance(c, p) > 2 * near + BASE_CELL * 1.5));
    for (const c of left) assert.ok(distance(c, origin) + near + BASE_CELL * 1.5 >= farthest, `falta ${c.x}, ${c.z}`);
  }
});

test('lo que hay cerca existe donde dice, y la base queda en tierra', async () => {
  const req = request({ wishes: [village, cherry, sea], near: 500 });
  const s = await run(req);
  const gen = engine.world({ version: '1.21.60', seed: '4242', dim: DIM.overworld });
  for (const p of s.spots) {
    assert.doesNotMatch(engine.biomeName('1.21.60', gen.biomeAt(p.x, p.z, SURFACE_Y)), /ocean|river/);
    const [v, c, o] = p.near;
    assert.deepEqual(gen.structures('village', { x0: v.x, z0: v.z, x1: v.x, z1: v.z }).map(({ x, z }) => ({ x, z })), [{ x: v.x, z: v.z }]);
    assert.equal(engine.biomeName('1.21.60', gen.biomeAt(c.x, c.z, SURFACE_Y)), 'cherry_grove');
    assert.match(engine.biomeName('1.21.60', gen.biomeAt(o.x, o.z, SURFACE_Y)), /ocean$/);
    for (const q of p.near) assert.ok(q.met && q.distance <= 500 + BASE_CELL && Math.abs(q.distance - distance(p, q)) < 1e-6);
  }
  gen.dispose();
});

test('tus marcas mandan: la que no existe no cuenta y la que corregiste cuenta donde está', async () => {
  const before = await run(request({ wishes: [village, trials], near: 250 }));
  const [type, x, z] = before.spots[0].near[0].key.split('|');
  const mark = { type, predX: Number(x), predZ: Number(z), status: 'missing', realX: null, realZ: null };
  const gone = await run(request({ wishes: [village, trials], near: 250, marks: new Map([[before.spots[0].near[0].key, mark]]) }));
  assert.ok(gone.spots.every((s) => s.near[0].key !== before.spots[0].near[0].key));

  const real = { ...mark, status: 'found', realX: Number(x) + 60, realZ: Number(z) - 40 };
  const moved = await run(request({ wishes: [village], near: 250, marks: new Map([[before.spots[0].near[0].key, real]]) }));
  const hit = moved.spots.flatMap((s) => s.near).find((q) => q.key === before.spots[0].near[0].key);
  assert.deepEqual([hit.x, hit.z], [real.realX, real.realZ]);
});

test('con una condición solo cuentan las que la cumplen, y cada cosa pedida lleva sus lugares', async () => {
  const gen = engine.world({ version: '1.21.60', seed: '4242', dim: DIM.overworld });
  const inside = (q) => gen.structureDetails(q.key.split('|')[0], [{ x: q.x, z: q.z }])[0];
  const s = await run(request({ wishes: [village, zombies, smith], near: 1000 }));
  assert.ok(s.spots.length && s.spots.every((p) => p.near.every(Boolean)));
  for (const { near: [any, zombie, forge] } of s.spots) {
    assert.ok(any.distance <= Math.min(zombie.distance, forge.distance));
    assert.equal(inside(zombie).zombie, true);
    assert.ok(inside(forge).weaponsmiths.some((h) => h.chest));
  }
  // Contra ver por dentro, una por una, todas las aldeas que se vieron.
  const keysOf = (list) => list.map((q) => q.key);
  const matching = (want) => s.points.village.filter((q) => WANTS()[want].matches(inside(q)));
  assert.deepEqual(keysOf(s.points['village|zombie']), keysOf(matching('zombie')));
  assert.deepEqual(keysOf(s.points['village|weaponsmith']), keysOf(matching('weaponsmith')));
  assert.ok(s.points['village|zombie'].length < s.points.village.length / 10, 'las de zombis son pocas');
  const igloo = await run(request({ wishes: [{ kind: 'structure', id: 'igloo', want: 'basement' }] }));
  assert.ok(igloo.spots.length);
  for (const p of igloo.spots) assert.equal(inside(p.near[0]).basement, true);
  gen.dispose();
});

test('con una condición, la que corregiste se mira donde la predijo el motor y cuenta donde está', async () => {
  const wishes = [smith];
  const keys = async (marks) => (await run(request({ wishes, near: 250, marks }))).spots.map((s) => s.near[0]);
  const [first] = await keys();
  const [type, x, z] = first.key.split('|');
  const at = (predX, predZ, extra) => ({ type, predX, predZ, status: 'found', realX: null, realZ: null, ...extra });
  const [px, pz] = [Number(x), Number(z)];
  const moved = await keys(new Map([[first.key, at(px, pz, { realX: px + 60, realZ: pz - 40 })]]));
  assert.deepEqual([moved[0].key, moved[0].x, moved[0].z], [first.key, px + 60, pz - 40]);
  assert.ok((await keys(new Map([[first.key, at(px, pz, { status: 'missing' })]]))).every((q) => q.key !== first.key));

  // Una sin herrero no pasa a tenerlo por estar corregida.
  const gen = engine.world({ version: '1.21.60', seed: '4242', dim: DIM.overworld });
  const near = gen.structures('village', { x0: -3000, z0: -3000, x1: 3000, z1: 3000 });
  const plain = near[gen.structureDetails('village', near).findIndex((d) => !WANTS().weaponsmith.matches(d))];
  gen.dispose();
  const key = `village|${plain.x}|${plain.z}`;
  assert.ok((await keys(new Map([[key, at(plain.x, plain.z, { realX: 0, realZ: 0 })]]))).every((q) => q.key !== key));
});

test('de las que no se sabe qué hay adentro se dice cuántas son, y no cuentan', async () => {
  const blind = async (op, args) => (op === 'details' ? args.positions.map(() => null) : call(op, args));
  const s = await run(request({ wishes: [zombies, smith] }), blind);
  assert.deepEqual([s.absent, s.complete], [[0, 1], false]);
  assert.ok(s.unknown > 0);
  assert.equal((await run(request({ wishes: [smith] }), blind)).unknown, s.unknown, 'cada una se cuenta una vez');
  assert.equal((await run(request({ wishes: [village] }))).unknown, 0);
});

test('una generación vieja también sirve, y lo que no hay se dice', async () => {
  const old = await run(request({ genVersion: '1.16', wishes: [village, sea] }));
  assert.ok(old.complete);
  const none = await run(request({ genVersion: '1.16', wishes: [village, { kind: 'structure', id: 'mansion' }] }));
  assert.equal(none.complete, false);
  assert.deepEqual(none.absent, [1]);
  assert.ok(none.spots[0].near[0].met);
  assert.equal(none.spots[0].near[1], null);
});

test('se puede cancelar en cualquier pedido, y la llave cambia con lo que se pide', async () => {
  const req = request({ wishes: [smith, sea] });
  for (const stopAt of ['structures', 'details', 'baseCells', 'baseSpots']) {
    assert.equal(await advanceBase(startBase(req), async (op, args) => (op === stopAt ? null : call(op, args))), null);
  }
  const keys = [req, request({ wishes: [village, sea] }), request({ wishes: [zombies, sea] }), request({ wishes: [village] }), request({ wishes: [smith, sea], near: 250 }), request({ wishes: [smith, sea], origin: { x: 1, z: 0 } })].map(baseKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(baseKey(null), null);
});
