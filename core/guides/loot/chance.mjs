// La cuenta de una tabla de botín de Bedrock: la probabilidad de que salga al menos uno.
//
// Una tabla tiene varios grupos (`pools`). Cada grupo se tira de `min` a `max` veces, todas las
// cantidades igual de probables, y en cada tirada sale una sola de sus entradas, según su peso.
// Algunos grupos primero se sortean enteros (`gate`: el 25 % de las bóvedas abre el suyo).

/**
 * Un grupo donde sale el objeto: [mínimo de tiradas, máximo, peso del objeto, peso de todo, gate].
 * @typedef {[number, number, number, number, number?]} Draw
 */

/** Que no salga en ninguna de las tiradas de un grupo. */
export function missChance([min, max, weight, total, gate = 1]) {
  const miss = 1 - weight / total;
  let sum = 0;
  for (let rolls = min; rolls <= max; rolls += 1) sum += miss ** rolls;
  return 1 - gate + (gate * sum) / (max - min + 1);
}

/** @param {Draw[]} draws  los grupos de una tabla; se sortean por separado */
export function lootChance(draws) {
  return 1 - draws.reduce((miss, d) => miss * missChance(d), 1);
}
