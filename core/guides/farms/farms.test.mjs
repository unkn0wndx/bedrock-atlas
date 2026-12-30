import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEWEST_GUIDE_VERSION } from '../version.mjs';
import { STEPS, TROUBLES, versionWarnings } from './advice.mjs';
import { DROP_BLOCKS, FARMS, FARM_MILESTONES, GOLEM_RULES, LEFT_OUT, SLIME_TOP_Y, SPAWNER_RANGE, SPAWN_RANGE, farmById } from './data.mjs';
import { cleanFarms, haveKey, nextPlan, openFarms, pickFarm } from './plan.mjs';
import { PIECES, PLANS, legendOf, pieceCounts, rulerOf } from './plans.mjs';

const planOf = (farm, id) => PLANS()[farm].find((p) => p.id === id);
const count = (farm, id, letter) => pieceCounts(planOf(farm, id)).get(letter) ?? 0;
const need = (farm, material) => farmById(farm).materials.find((m) => m.id === material).amount;
/** Dónde está cada letra: [columna, renglón]. */
const find = (rows, letter) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === letter ? [[x, y]] : [])));

test('cada granja tiene planos, pasos y qué revisar; los pasos señalan planos que existen', () => {
  for (const f of FARMS()) {
    assert.ok(PLANS()[f.id].length >= 3 && STEPS()[f.id].length >= 5 && TROUBLES()[f.id].length >= 4, f.id);
    for (const s of STEPS()[f.id]) if (s.plan) assert.ok(planOf(f.id, s.plan), `${f.id}: ${s.plan}`);
    assert.equal(new Set(f.materials.map((m) => m.id)).size, f.materials.length, f.id);
  }
  assert.ok(LEFT_OUT().every((x) => x.label && x.why));
});

test('los planos son rectangulares y solo usan piezas conocidas', () => {
  for (const [farm, plans] of Object.entries(PLANS())) {
    assert.equal(new Set(plans.map((p) => p.id)).size, plans.length, farm);
    for (const p of plans) {
      for (const row of p.rows) assert.equal(row.length, p.rows[0].length, `${farm} ${p.id}: "${row}"`);
      for (const c of p.rows.join('')) assert.ok(PIECES()[c], `${farm} ${p.id}: "${c}"`);
      assert.ok(legendOf(p).length > 1, `${farm} ${p.id}`);
    }
  }
});

test('lo que dibujan los planos es lo que pide la lista de materiales', () => {
  assert.equal(count('gunpowder', 'floor', 'H') + count('gunpowder', 'floor', 'D'), 100);
  assert.equal(need('gunpowder', 'trapdoor'), 2 * 100);
  assert.equal(need('gunpowder', 'button'), 2 * count('gunpowder', 'ceiling', 'b'));
  assert.equal(need('gunpowder', 'hopper'), count('gunpowder', 'hoppers', 'T'));
  assert.equal(need('iron', 'bed'), count('iron', 'beds-low', 'P') + count('iron', 'beds-low', 'q') + count('iron', 'beds-high', 'P') + count('iron', 'beds-high', 'q'));
  assert.equal(need('iron', 'fletching_table'), count('iron', 'room', 'M') + count('iron', 'room-floor', 'M'));
  assert.equal(need('iron', 'sign'), count('iron', 'sign', 'S') + count('iron', 'lava', 'S'));
  assert.equal(need('iron', 'torch'), count('iron', 'room', 'i'));
  assert.equal(need('slime', 'hopper'), count('slime', 'hoppers', 'T'));
  assert.equal(need('slime', 'campfire'), count('slime', 'campfires', 'F'));
  assert.equal(need('slime', 'fence'), 2 * count('slime', 'room', 'B'));
  assert.equal(need('cane', 'mud'), count('cane', 'ground', 'Y'));
  assert.equal(need('cane', 'hopper'), count('cane', 'hoppers', 'T'));
  assert.equal(need('cane', 'glass'), need('cane', 'cane') * count('cane', 'side', 'V'));
  assert.equal(need('spider', 'slab'), count('spider', 'roof', 'u') + count('spider', 'side', 'l'));
  assert.equal(need('spider', 'fence_gate'), count('spider', 'tunnel', 'c'));
  assert.equal(need('spider', 'trapdoor'), count('spider', 'tunnel', 'D'));
  assert.equal(need('spider', 'hopper'), count('spider', 'hoppers', 'T'));
  assert.equal(need('drop', 'sign'), count('drop', 'side', 'S'));
  assert.equal(need('drop', 'fence'), count('drop', 'side', 'B'));
  assert.equal(need('drop', 'soul_sand'), count('drop', 'side', 's'));
  assert.equal(need('drop', 'hopper'), count('drop', 'hoppers', 'T'));
  // Una sobre el generador, que queda fuera del corte.
  assert.equal(need('drop', 'slab'), count('drop', 'side', 'l') + 1);
  for (const [farm, id] of [['drop', 'hoppers'], ['spider', 'hoppers'], ['gunpowder', 'hoppers'], ['iron', 'platform'], ['slime', 'hoppers'], ['cane', 'hoppers']]) assert.equal(need(farm, 'chest'), count(farm, id, 'C'), farm);
});

test('las cubetas de agua que se anuncian son las que se dibujan', () => {
  // En la de caída va una más, en lo alto de la columna; en la de arañas, 2 en el cuarto y 2 en el túnel.
  const drawn = { drop: () => count('drop', 'room', 'W') + 1, spider: () => count('spider', 'room', 'W') + count('spider', 'tunnel', 'W') };
  for (const [farm, id, buckets] of [['gunpowder', 'canals', 8], ['iron', 'water', 17], ['xp', 'room', 11], ['cane', 'ground', 8], ['drop', 'room', 12], ['spider', 'room', 4]]) {
    assert.equal(drawn[farm]?.() ?? count(farm, id, 'W'), buckets, farm);
    assert.match(farmById(farm).materials.find((m) => m.id === 'water_bucket').note, new RegExp(`\\b${buckets}\\b`), farm);
  }
});

test('el agua corre 7 bloques: llega a donde se dibuja y se detiene antes de la tolva o del pozo', () => {
  for (const [farm, id] of [['gunpowder', 'canals'], ['iron', 'water'], ['xp', 'room'], ['drop', 'room'], ['spider', 'room'], ['spider', 'tunnel']]) {
    const { rows } = planOf(farm, id);
    const far = new Map(find(rows, 'W').map(([x, y]) => [`${x},${y}`, 0]));
    const queue = [...far.keys()];
    while (queue.length) {
      const here = queue.shift();
      const [x, y] = here.split(',').map(Number);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${x + i},${y + j}`;
        if (far.has(key) || !'w_rd'.includes(rows[y + j]?.[x + i] ?? '#')) continue;
        far.set(key, far.get(here) + 1);
        queue.push(key);
      }
    }
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      const steps = far.get(`${x},${y}`) ?? Infinity;
      if (c === 'w') assert.ok(steps <= 7, `${farm}: no llega a ${x},${y}`);
      if (c === 'r') assert.equal(steps, 7, `${farm}: ${x},${y} no es el borde del agua`);
      if ('_d'.includes(c)) assert.ok(steps > 7, `${farm}: moja ${x},${y}`);
    }));
  }
});

test('pólvora: las trampillas van a 3 bloques y ningún bloque libre queda lejos de una', () => {
  const { rows } = planOf('gunpowder', 'floor');
  for (const [x, y] of find(rows, '_')) {
    const near = [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => 'DH#'.includes(rows[y + j][x + i])));
    assert.ok(near, `${x},${y}`);
  }
  // Desde el cofre, el primer piso queda a 25 bloques de alto y el segundo a 28.
  const [cx, cz] = [10, 7];
  for (const up of [25, 28]) {
    for (const [x, z] of find(rows, '_')) {
      const distance = Math.hypot(x + 0.5 - cx, up, z + 0.5 - cz);
      assert.ok(distance >= SPAWN_RANGE.min && distance <= SPAWN_RANGE.max, `${distance}`);
    }
  }
});

test('la regla cuenta los bloques: desde arriba en lo que se cava y desde abajo en lo que sube', () => {
  const tower = planOf('gunpowder', 'side');
  const levels = rulerOf(tower);
  const level = (letter) => levels.rows[tower.rows.findIndex((row) => row.includes(letter))];
  const canalFloor = levels.rows[tower.rows.findIndex((row) => row.includes('W')) + 1];
  assert.equal(levels.rows.at(-1), 1);
  assert.equal(canalFloor - level('T') + 1, 23, 'el tubo, desde las tolvas');
  assert.equal(levels.rows.filter((n) => n === null).length, 1);
  // En el pozo, el número es lo hondo que dice cada plano.
  const well = planOf('iron', 'side');
  const deep = (letter) => rulerOf(well).rows[well.rows.findIndex((row) => row.includes(letter))];
  assert.deepEqual([deep('L'), deep('W'), deep('T'), deep('f')], [1, 3, 4, 8]);
  for (const plan of Object.values(PLANS()).flat()) {
    const { cols, rows, width, height } = rulerOf(plan);
    assert.deepEqual([cols.length, rows.length], [plan.rows[0].length, plan.rows.length], plan.id);
    assert.equal(width, cols.length);
    assert.ok(height >= rows.length);
  }
});

test('hierro: cumple lo que pide un gólem', () => {
  assert.equal(need('iron', 'bed'), GOLEM_RULES.beds);
  assert.ok(20 >= GOLEM_RULES.villagers);
});

test('slimes: el cuarto es un chunk completo, a la altura y a la distancia que piden', () => {
  const { rows } = planOf('slime', 'room');
  const inside = rows.slice(1, -1).map((row) => row.slice(4, -1));
  assert.equal(inside.length, 16);
  assert.ok(inside.every((row) => row.length === 16 && !row.includes('#')));
  const feet = 37;
  assert.ok(feet <= SLIME_TOP_Y);
  for (const y of [61, 79]) {
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        const distance = Math.hypot(x + 0.5 - 8, y - feet, z + 0.5 - 8);
        assert.ok(distance >= SPAWN_RANGE.min && distance <= SPAWN_RANGE.max, `Y ${y}: ${distance}`);
      }
    }
  }
  // Cada antorcha alumbra 14 pasos: con cuatro no queda ningún rincón a oscuras.
  const torches = find(rows, 'i');
  for (const [x, y] of find(rows, '_').filter(([col]) => col > 3)) assert.ok(torches.some(([i, j]) => Math.abs(i - x) + Math.abs(j - y) < 14), `${x},${y}`);
});

test('experiencia: el generador queda prendido desde abajo, y los que caen ya no cuentan para él', () => {
  const { rows } = planOf('xp', 'side');
  const [[sx, sy]] = find(rows, 'X');
  const [[jx, jy]] = find(rows, 'j');
  assert.ok(Math.hypot(jx - sx, jy - sy + 0.5) < SPAWNER_RANGE - 0.5);
  const [[, landing]] = find(rows, 'S');
  assert.ok(landing - sy > 5, 'a más de 5 bloques en vertical');
  // 3 libres arriba y 3 abajo, y 4 a cada lado.
  assert.deepEqual([1, 2, 3].map((i) => rows[sy + i][sx - 1]), ['.', '.', 'w']);
  assert.equal(rows[sy].slice(1, 10).length, 9);
  assert.equal(sx, 5);
  // Del agua del canal al cofre hay 7 bloques.
  const [[, chest]] = find(rows, 'C');
  assert.equal(chest - rows.findIndex((r) => r.includes('#wwww.')), 7);
});

test('con caída: caen lo justo para quedar con un corazón, y quien pega no apaga el generador', () => {
  const plan = planOf('drop', 'side');
  const ruler = rulerOf(plan).rows;
  const row = (test) => ruler[plan.rows.findIndex(test)];
  const corridor = row((r) => r.includes('ewS'));
  const slab = row((r) => r.includes('l'));
  // La losa ocupa la mitad de abajo de su bloque: queda medio más de caída.
  assert.equal(corridor - slab - 1 + 0.5, DROP_BLOCKS.best);
  assert.ok(DROP_BLOCKS.best < DROP_BLOCKS.deadly);
  assert.equal(corridor - row((r) => r.includes('s')), 23, 'la columna');
  // El corte va 4 bloques delante del generador, que está en la columna 6; la tolva, en la 16. Quien pega,
  // un bloque más adelante, con los pies 5 más abajo.
  const hopper = plan.rows.find((r) => r.includes('T')).indexOf('T');
  assert.equal(hopper, 15);
  assert.ok(Math.hypot(hopper - 5, 5, 5) < SPAWNER_RANGE - 0.5);
  // La esquina de la que avisa el plano sí queda fuera.
  assert.ok(Math.hypot(hopper + 3 - 5, 5, 8) > SPAWNER_RANGE);
});

test('arañas: cuarto, túnel y distancia', () => {
  assert.equal(count('spider', 'room', 'd'), 25);
  assert.equal(count('spider', 'room', 'r'), 9);
  const { rows } = planOf('spider', 'side');
  const [[sx, sy]] = find(rows, 'X');
  const [[jx, jy]] = find(rows, 'j');
  assert.ok(Math.hypot(jx - sx, jy - sy) < SPAWNER_RANGE - 0.5);
  // El hueco, entre la trampilla y el cofre, queda a la altura de quien pega.
  assert.equal(find(rows, 'D')[0][1], find(rows, 'J')[0][1]);
  assert.equal(find(rows, 'C')[0][1], jy);
});

test('los avisos salen solo en las versiones que tocan', () => {
  for (const f of FARMS()) assert.deepEqual(versionWarnings(f.id, NEWEST_GUIDE_VERSION), [], f.id);
  assert.match(versionWarnings('gunpowder', '1.20.80')[0], /1\.21 o más nueva/);
  assert.match(versionWarnings('gunpowder', '1.21.50')[0], /manglares/);
  assert.match(versionWarnings('iron', '26.40')[0], /borde de un chunk/);
  assert.match(versionWarnings('xp', '1.18')[0], /sal del mundo/);
  assert.deepEqual(versionWarnings('xp', '1.18.10'), []);
  assert.deepEqual(versionWarnings('xp', '1.17.10'), []);
  assert.match(versionWarnings('cane', '1.19.40')[0], /vagoneta/);
  assert.ok(FARM_MILESTONES.every((v) => v !== NEWEST_GUIDE_VERSION));
});

test('lo guardado se limpia y los planos se recorren en orden', () => {
  assert.deepEqual(cleanFarms(null), { farm: 'gunpowder', plan: 'side', have: [] });
  const saved = cleanFarms({ farm: 'iron', plan: 'water', have: [haveKey('iron', 'bed'), haveKey('iron', 'bed'), 'iron:nada', 4] });
  assert.deepEqual(saved, { farm: 'iron', plan: 'water', have: ['iron:bed'] });
  assert.deepEqual(pickFarm(saved, 'slime'), { farm: 'slime', plan: 'side', have: ['iron:bed'] });
  assert.equal(cleanFarms({ farm: 'cane', plan: 'water' }).plan, 'side');
  assert.equal(openFarms(saved, { farm: 'xp' }).farm, 'xp');
  assert.equal(openFarms(saved, { farm: 'nada' }), saved);
  assert.equal(nextPlan('xp', 'side', 1), 'room');
  assert.equal(nextPlan('xp', 'side', -1), null);
  assert.equal(nextPlan('xp', 'kill', 1), null);
});
