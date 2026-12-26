// En qué orden visitar varios lugares para caminar menos. Con pocos se prueban todos los órdenes; con
// más, se arma uno bueno y se mejora hasta que ningún cambio chico lo acorta (docs/tools.md). En línea
// recta: no sabe de montañas ni de mar.

import { assertPoint, distance } from './coords.mjs';

/** Más lugares ya no caben en una salida, y ordenarlos tardaría. */
export const MAX_ROUTE_STOPS = 40;
/** Hasta cuántos se prueban todos los órdenes. */
const EXACT_UP_TO = 9;
/** Con cuántos primeros lugares distintos se intenta. */
const STARTS = 5;

/**
 * @typedef {import('./coords.mjs').Point} Point
 * @typedef {{ order: number[], legs: number[], distance: number }} Route
 *   order: el lugar que va en cada paso, como posición en `stops`. legs: cuánto se camina para llegar a
 *   cada uno (0 al primero, si no se sabe de dónde se sale) y, si se regresa, al final el regreso.
 */

/** Todos los órdenes, guardando lo mejor para cada grupo de lugares ya visitados (Held-Karp). */
function bestOrder(n, d, start, end) {
  const full = 1 << n;
  const cost = new Float64Array(full * n).fill(Infinity);
  const before = new Int8Array(full * n).fill(-1);
  for (let i = 0; i < n; i++) cost[(1 << i) * n + i] = d[start][i];
  for (let seen = 1; seen < full; seen++) {
    for (let last = 0; last < n; last++) {
      const c = cost[seen * n + last];
      if (c === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (seen & (1 << next)) continue;
        const at = (seen | (1 << next)) * n + next;
        if (c + d[last][next] < cost[at]) {
          cost[at] = c + d[last][next];
          before[at] = last;
        }
      }
    }
  }
  let last = 0;
  for (let i = 1; i < n; i++) if (cost[(full - 1) * n + i] + d[i][end] < cost[(full - 1) * n + last] + d[last][end]) last = i;
  const order = [];
  for (let seen = full - 1; last >= 0; ) {
    order.push(last);
    const previous = before[seen * n + last];
    seen &= ~(1 << last);
    last = previous;
  }
  return order.reverse();
}

/** Siempre al más cercano de los que faltan, empezando por el `skip`-ésimo. */
function greedyOrder(n, d, start, skip) {
  const left = Array.from({ length: n }, (_, i) => i);
  const order = [];
  for (let at = start; left.length; at = order[order.length - 1]) {
    left.sort((a, b) => d[at][a] - d[at][b] || a - b);
    order.push(...left.splice(order.length ? 0 : skip, 1));
  }
  return order;
}

/** Voltea o cambia de lugar tramos del camino mientras eso lo acorte. `path` lleva la salida y el final. */
function improve(path, d) {
  const last = path.length - 1;
  for (let better = true; better; ) {
    better = false;
    // Voltear un tramo quita los cruces.
    for (let i = 1; i < last; i++) {
      for (let j = i + 1; j < last; j++) {
        const gain = d[path[i - 1]][path[i]] + d[path[j]][path[j + 1]] - d[path[i - 1]][path[j]] - d[path[i]][path[j + 1]];
        if (gain < 1e-6) continue;
        for (let a = i, b = j; a < b; a++, b--) [path[a], path[b]] = [path[b], path[a]];
        better = true;
      }
    }
    // Pasar hasta tres lugares seguidos a otra parte del camino.
    for (let size = 1; size <= 3; size++) {
      for (let i = 1; i + size <= last; i++) {
        const [a, b] = [path[i], path[i + size - 1]];
        const without = d[path[i - 1]][a] + d[b][path[i + size]] - d[path[i - 1]][path[i + size]];
        let best = null;
        for (let k = 0; k < last; k++) {
          if (k >= i - 1 && k < i + size) continue;
          const joined = d[path[k]][path[k + 1]];
          for (const flip of [false, true]) {
            const gain = without - (d[path[k]][flip ? b : a] + d[flip ? a : b][path[k + 1]] - joined);
            if (gain > 1e-6 && gain > (best?.gain ?? 0)) best = { gain, k, flip };
          }
        }
        if (!best) continue;
        const moved = path.splice(i, size);
        if (best.flip) moved.reverse();
        path.splice(best.k < i ? best.k + 1 : best.k + 1 - size, 0, ...moved);
        better = true;
      }
    }
  }
  return path;
}

/**
 * @param {Point[]} stops  hasta MAX_ROUTE_STOPS, todos en la misma dimensión
 * @param {{ from?: Point|null, back?: boolean, exactUpTo?: number }} [options]
 *   from: de dónde se sale; sin él, se empieza por el lugar que convenga. back: terminar donde se empezó
 *   (solo con `from`). exactUpTo: para las pruebas.
 * @returns {Route}
 */
export function planRoute(stops, { from = null, back = false, exactUpTo = EXACT_UP_TO } = {}) {
  stops.forEach(assertPoint);
  if (from) assertPoint(from);
  if (stops.length > MAX_ROUTE_STOPS) throw new Error(`Son demasiados lugares para una ruta: ${stops.length}`); // i18n: no se ve
  const n = stops.length;
  if (!n) return { order: [], legs: [], distance: 0 };
  // La salida y el final van como dos lugares más; el que no se pide queda a 0 de todos.
  const start = n;
  const end = n + 1;
  const returns = Boolean(from && back);
  const at = (i) => (i < n ? stops[i] : i === start ? from : returns ? from : null);
  const d = Array.from({ length: n + 2 }, (_, a) => Array.from({ length: n + 2 }, (_, b) => (at(a) && at(b) ? distance(at(a), at(b)) : 0)));
  const total = (order) => order.reduce((sum, stop, i) => sum + d[i ? order[i - 1] : start][stop], 0) + d[order[n - 1]][end];

  let order;
  if (n <= exactUpTo) order = bestOrder(n, d, start, end);
  else {
    for (let skip = 0; skip < Math.min(STARTS, n); skip++) {
      const tried = improve([start, ...greedyOrder(n, d, start, skip), end], d).slice(1, -1);
      if (!order || total(tried) < total(order)) order = tried;
    }
  }
  const legs = order.map((stop, i) => d[i ? order[i - 1] : start][stop]);
  if (returns) legs.push(d[order[n - 1]][end]);
  return { order, legs, distance: total(order) };
}
