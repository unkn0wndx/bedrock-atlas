// El yunque de Bedrock: cuánto cobra por unir dos cosas y en qué orden conviene unirlas.
// Funciones puras. Las reglas y sus fuentes están en docs/guides/enchanting.md.
//
// Unir dos cosas cuesta, en niveles:
//   lo que ganan los encantamientos de la izquierda (niveles que suben × multiplicador)
//   + el cargo por usos de la izquierda + el cargo por usos de la derecha.
// En Java se cobra el nivel final completo y 1 por cada encantamiento que choca; en Bedrock,
// solo los niveles que de verdad suben y nada por los que chocan.

import { ENCHANTMENTS, EXCLUSIVE, ITEMS } from './data.mjs';

/** En supervivencia, una unión que pase de esto dice "¡Demasiado caro!". */
export const ANVIL_LIMIT = 39;

/** Lo que se le suma a algo que ya pasó `uses` veces por el yunque: 0, 1, 3, 7, 15, 31… */
export function usePenalty(uses) {
  return 2 ** uses - 1;
}

/** true si los dos no caben en el mismo objeto. */
export function conflicts(a, b) {
  return a !== b && EXCLUSIVE.some((group) => group.includes(a) && group.includes(b));
}

/**
 * @typedef {Record<string, number>} Enchants  encantamiento → nivel
 */

/**
 * Lo que cobra Bedrock por los encantamientos al unir dos cosas, sin contar los usos previos, y
 * cómo queda la de la izquierda.
 * @param {Enchants} target     lo de la izquierda, que es lo que se queda
 * @param {Enchants} sacrifice  lo de la derecha, que se gasta
 * @param {{ item?: import('./data.mjs').ItemId|null, fromBook?: boolean }} [how]
 *   item: qué es lo de la izquierda (null: un libro); fromBook: si lo de la derecha es un libro
 * @returns {{ cost: number, result: Enchants }}
 */
export function mergeEnchants(target, sacrifice, { item = null, fromBook = true } = {}) {
  const result = { ...target };
  let cost = 0;
  for (const [id, level] of Object.entries(sacrifice)) {
    if (item && !ITEMS[item].accepts.includes(id)) continue;
    if (Object.keys(target).some((other) => conflicts(id, other))) continue;
    const before = target[id] ?? 0;
    const { max, book, item: fromItem } = ENCHANTMENTS[id];
    const after = Math.max(before, before === level ? Math.min(max, level + 1) : level);
    cost += (after - before) * (fromBook ? book : fromItem);
    result[id] = after;
  }
  return { cost, result };
}

/**
 * Un libro (o varios ya unidos) listo para el plan.
 * @typedef {object} Leaf
 * @property {number} value  niveles que cobra el yunque por ponerlo
 * @property {number} uses   veces que ya pasó por el yunque
 */

/**
 * Cómo se une todo. `book` es el índice de un libro; `item`, el objeto como está al empezar.
 * @typedef {{ item: true } | { book: number } | { left: Tree, right: Tree, cost: number }} Tree
 */

/**
 * @typedef {object} Order
 * @property {number} total     niveles en total
 * @property {number} maxStep   la unión más cara
 * @property {number} uses      veces que el objeto habrá pasado por el yunque
 * @property {Tree} tree
 */

// Más usos que esto no se guardan: con 10, el puro cargo ya son 1023 niveles.
const MAX_USES = 16;

/** Una tabla: lo más barato para cada (conjunto de libros, usos que lleva). */
function table(size) {
  const cells = size * MAX_USES;
  return {
    total: new Float64Array(cells).fill(Infinity),
    max: new Float64Array(cells),
    // Cómo se llegó: los libros de la derecha y los usos de cada lado.
    right: new Int32Array(cells),
    leftUses: new Int8Array(cells),
    rightUses: new Int8Array(cells),
  };
}

function offer(t, cell, total, max, right, leftUses, rightUses) {
  if (total > t.total[cell] || (total === t.total[cell] && max >= t.max[cell])) return;
  t.total[cell] = total;
  t.max[cell] = max;
  t.right[cell] = right;
  t.leftUses[cell] = leftUses;
  t.rightUses[cell] = rightUses;
}

/**
 * El orden más barato para poner todos los libros en el objeto, revisando todos los posibles
 * (programación dinámica sobre conjuntos de libros). Entre dos que cuestan lo mismo gana el que
 * deja el objeto con menos usos (repararlo después sale más barato) y, si siguen iguales, el que
 * tiene la unión más cara más chica.
 * Con 9 libros revisa unas 20 mil particiones: unos milisegundos.
 *
 * El objeto siempre va a la izquierda. Entre libros, a la derecha va el que cuesta menos poner.
 *
 * @param {Leaf[]} books
 * @param {{ uses?: number, limit?: number }} [options]  uses: veces que el objeto ya pasó por el
 *   yunque; limit: lo más que puede costar una unión
 * @returns {(want?: number) => Order|null}  want: conjunto de libros (bits); sin decir, todos.
 *   null si no hay forma sin pasar del límite
 */
export function searchOrders(books, { uses = 0, limit = ANVIL_LIMIT } = {}) {
  const size = 1 << books.length;
  const value = new Float64Array(size);
  for (let s = 1; s < size; s++) {
    const low = 31 - Math.clz32(s & -s);
    value[s] = value[s & (s - 1)] + books[low].value;
  }
  const libs = table(size); // solo libros
  const item = table(size); // el objeto con esos libros puestos
  books.forEach((b, i) => offer(libs, (1 << i) * MAX_USES + b.uses, 0, 0, 0, 0, 0));
  offer(item, uses, 0, 0, 0, 0, 0);

  // Une lo de `left` (libros, o el objeto con ellos) con el libro `right`, con todos los usos posibles.
  const join = (t, s, left, right) => {
    for (let lu = 0; lu < MAX_USES - 1; lu++) {
      const l = left * MAX_USES + lu;
      if (t.total[l] === Infinity) continue;
      for (let ru = 0; ru < MAX_USES - 1; ru++) {
        const r = right * MAX_USES + ru;
        if (libs.total[r] === Infinity) continue;
        const step = value[right] + usePenalty(lu) + usePenalty(ru);
        if (step > limit) break; // con más usos a la derecha solo sube
        const cell = s * MAX_USES + Math.max(lu, ru) + 1;
        offer(t, cell, t.total[l] + libs.total[r] + step, Math.max(t.max[l], libs.max[r], step), right, lu, ru);
      }
    }
  };

  for (let s = 1; s < size; s++) {
    // Primero los libros entre sí: al objeto se le puede poner de una vez el libro con todos.
    for (let right = (s - 1) & s; right; right = (right - 1) & s) {
      const left = s ^ right;
      if (value[right] < value[left] || (value[right] === value[left] && right > left)) join(libs, s, left, right);
    }
    for (let right = s; right; right = (right - 1) & s) join(item, s, s ^ right, right);
  }

  const bookTree = (s, u) => {
    const cell = s * MAX_USES + u;
    if (!libs.right[cell]) return { book: 31 - Math.clz32(s) };
    return branch(libs, s, cell, bookTree);
  };
  const itemTree = (s, u) => (s ? branch(item, s, s * MAX_USES + u, itemTree) : { item: true });
  const branch = (t, s, cell, leftTree) => {
    const right = t.right[cell];
    const [lu, ru] = [t.leftUses[cell], t.rightUses[cell]];
    return { left: leftTree(s ^ right, lu), right: bookTree(right, ru), cost: value[right] + usePenalty(lu) + usePenalty(ru) };
  };

  return (want = size - 1) => {
    let used = -1;
    for (let u = 0; u < MAX_USES; u++) {
      const total = item.total[want * MAX_USES + u];
      if (total < (used < 0 ? Infinity : item.total[want * MAX_USES + used])) used = u;
    }
    if (used < 0) return null;
    const best = want * MAX_USES + used;
    return { total: item.total[best], maxStep: item.max[best], uses: used, tree: itemTree(want, used) };
  };
}
