import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANVIL_LIMIT, conflicts, mergeEnchants, searchOrders, usePenalty } from './anvil.mjs';
import { ENCHANTMENTS } from './data.mjs';

const value = (id, level = ENCHANTMENTS[id].max) => ENCHANTMENTS[id].book * level;
const leaves = (ids) => ids.map((id) => ({ value: value(id), uses: 0 }));

/** Recorre un orden uniendo de verdad y suma lo que cobra cada paso. */
function replay(tree, books, item = {}) {
  if ('item' in tree) return { enchants: item.enchants ?? {}, uses: item.uses ?? 0, total: 0, max: 0, isItem: true };
  if ('book' in tree) return { enchants: books[tree.book].enchants, uses: books[tree.book].uses ?? 0, total: 0, max: 0, isItem: false };
  const left = replay(tree.left, books, item);
  const right = replay(tree.right, books, item);
  assert.equal(right.isItem, false, 'el objeto nunca va a la derecha');
  const { cost, result } = mergeEnchants(left.enchants, right.enchants, { item: left.isItem ? item.id : null });
  const step = cost + usePenalty(left.uses) + usePenalty(right.uses);
  assert.equal(step, tree.cost);
  return { enchants: result, uses: Math.max(left.uses, right.uses) + 1, total: left.total + right.total + step, max: Math.max(left.max, right.max, step), isItem: left.isItem };
}

test('el cargo por usos previos', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(usePenalty), [0, 1, 3, 7, 15, 31]);
});

// Los cuatro ejemplos resueltos de "Anvil mechanics", con el resultado que da para Bedrock.
test('cobra solo los niveles que suben, como en los ejemplos publicados de Bedrock', () => {
  const sword = (target, sacrifice, fromBook = false) => mergeEnchants(target, sacrifice, { item: 'sword', fromBook });
  assert.deepEqual(sword({ sharpness: 3, knockback: 2, looting: 3 }, { sharpness: 3, looting: 3 }), {
    cost: 1,
    result: { sharpness: 4, knockback: 2, looting: 3 },
  });
  assert.deepEqual(sword({ sharpness: 3, knockback: 2, looting: 1 }, { sharpness: 1, looting: 3 }), {
    cost: 8,
    result: { sharpness: 3, knockback: 2, looting: 3 },
  });
  assert.deepEqual(sword({ sharpness: 2, looting: 2 }, { smite: 5, looting: 2 }), { cost: 4, result: { sharpness: 2, looting: 3 } });
  assert.deepEqual(sword({ looting: 2 }, { protection: 3, sharpness: 1, looting: 2 }, true), { cost: 3, result: { sharpness: 1, looting: 3 } });
});

test('en Bedrock, Empalamiento cuesta la mitad que en Java', () => {
  assert.equal(mergeEnchants({}, { impaling: 5 }, { item: 'trident' }).cost, 5);
  assert.equal(mergeEnchants({}, { impaling: 5 }, { item: 'trident', fromBook: false }).cost, 10);
});

test('el orden de los libros importa: Velocidad de alma III y Reparación, 2 o 12', () => {
  assert.equal(mergeEnchants({ soul_speed: 3 }, { mending: 1 }).cost, 2);
  assert.equal(mergeEnchants({ mending: 1 }, { soul_speed: 3 }).cost, 12);
});

test('los que chocan', () => {
  for (const [a, b] of [['fortune', 'silk_touch'], ['smite', 'density'], ['riptide', 'loyalty'], ['infinity', 'mending'], ['protection', 'blast_protection']]) {
    assert.ok(conflicts(a, b) && conflicts(b, a), `${a} / ${b}`);
  }
  for (const [a, b] of [['loyalty', 'channeling'], ['sharpness', 'looting'], ['mending', 'mending'], ['lunge', 'mending']]) assert.ok(!conflicts(a, b), `${a} / ${b}`);
});

// Órdenes publicados (tutorial de los mejores encantamientos y "Anvil mechanics"), con libros
// que Java y Bedrock cobran igual: [objeto, libros, total publicado]. Faltan dos del tutorial: el
// del casco con Espinas no es el más barato (50; con las mismas reglas hay uno de 45) y el del
// hacha cobra 8 en un paso donde sus propias reglas dan 9.
const PUBLISHED = [
  ['helmet', ['respiration', 'protection', 'mending', 'unbreaking', 'aqua_affinity'], 27],
  ['chestplate', ['thorns', 'unbreaking', 'mending', 'protection'], 28],
  ['chestplate', ['protection', 'unbreaking', 'mending'], 13],
  ['leggings', ['swift_sneak', 'thorns', 'mending', 'protection', 'unbreaking'], 44],
  ['leggings', ['swift_sneak', 'unbreaking', 'mending', 'protection'], 28],
  ['boots', ['soul_speed', 'thorns', 'mending', 'depth_strider', 'feather_falling', 'protection', 'unbreaking'], 66],
  ['boots', ['depth_strider', 'protection', 'unbreaking', 'feather_falling', 'mending'], 30],
  ['bow', ['power', 'infinity', 'unbreaking', 'punch', 'flame'], 29],
];

test('llega al mismo total que los órdenes publicados', () => {
  for (const [item, ids, total] of PUBLISHED) {
    const order = searchOrders(leaves(ids))();
    const books = ids.map((id) => ({ enchants: { [id]: ENCHANTMENTS[id].max } }));
    const done = replay(order.tree, books, { id: item });
    assert.equal(order.total, total, `${item}: ${ids.join(', ')}`);
    assert.equal(done.total, total);
    assert.equal(done.max, order.maxStep);
    assert.equal(done.uses, order.uses);
    assert.deepEqual(Object.keys(done.enchants).sort(), [...ids].sort());
  }
});

/** Todas las formas de unir, una por una: la que menos cuesta, con menos usos y paso más barato. */
function bruteForce(books, uses, limit) {
  let best = null;
  const better = (a, b) => a.total - b.total || a.uses - b.uses || a.max - b.max;
  const go = (item, pile, total, max) => {
    if (!pile.length) {
      const found = { total, uses: item.uses, max };
      if (!best || better(found, best) < 0) best = found;
      return;
    }
    const tryStep = (left, right, next) => {
      const step = right.value + usePenalty(left.uses) + usePenalty(right.uses);
      if (step <= limit) next({ value: left.value + right.value, uses: Math.max(left.uses, right.uses) + 1 }, total + step, Math.max(max, step));
    };
    pile.forEach((right, r) => {
      const rest = pile.filter((_, i) => i !== r);
      tryStep(item, right, (made, t, m) => go(made, rest, t, m));
      rest.forEach((left, l) => tryStep(left, right, (made, t, m) => go(item, [...rest.filter((_, i) => i !== l), made], t, m)));
    });
  };
  go({ value: 0, uses }, books, 0, 0);
  return best;
}

test('mejora el casco con Espinas publicado', () => {
  const order = searchOrders(leaves(['thorns', 'respiration', 'unbreaking', 'mending', 'aqua_affinity', 'protection']))();
  assert.equal(order.total, 45);
});

test('encuentra lo mismo que probar todos los órdenes', () => {
  // Números al azar, pero siempre los mismos.
  let seed = 20261223;
  const random = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  let impossible = 0;
  for (let round = 0; round < 160; round++) {
    const n = 1 + (round % 5);
    const books = Array.from({ length: n }, () => ({ value: 1 + random(12), uses: random(4) ? 0 : random(3) }));
    const uses = random(3) ? random(3) : random(6);
    const limit = random(4) ? ANVIL_LIMIT : 12 + random(20);
    const found = searchOrders(books, { uses, limit })();
    const best = bruteForce(books, uses, limit);
    const where = JSON.stringify({ books, uses, limit });
    if (!best) impossible++;
    assert.deepEqual(found && { total: found.total, uses: found.uses, max: found.maxStep }, best, where);
  }
  assert.ok(impossible > 0, 'también prueba casos donde no se puede');
});

test('con 9 libros responde rápido', () => {
  const ids = ['protection', 'feather_falling', 'depth_strider', 'soul_speed', 'thorns', 'unbreaking', 'mending', 'binding', 'vanishing'];
  const times = Array.from({ length: 6 }, () => {
    const start = performance.now();
    searchOrders(leaves(ids))();
    return performance.now() - start;
  });
  const best = Math.min(...times); // el mejor de varios: la máquina puede estar ocupada
  assert.ok(best < 60, `tardó ${best.toFixed(1)} ms`);
});
