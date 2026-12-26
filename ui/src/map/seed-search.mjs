// "Buscar una semilla": qué se puede pedir cerca del spawn, cómo se reparten las semillas entre los
// workers y los textos. Lo que se revisa en cada una está en seed-scan.mjs; quién lo usa,
// screens/seeds/SeedFinder.jsx. Funciones puras (seed-search.test.mjs).

import { planTravel } from '../../../core/tools/index.mjs';
import { t } from '../../../core/i18n/index.mjs';
import { SEA, TERRAIN_TYPES, baseIdeas, baseOptions, baseRequest } from './base-tool.mjs';
import { MAX_WISHES } from './map-tools.mjs';
import { targetLabel, travelText } from './nearest-tool.mjs';

/**
 * @typedef {import('./map-tools.mjs').NearestTarget} NearestTarget
 * @typedef {import('./seed-scan.mjs').FoundSeed} FoundSeed
 * @typedef {{ genVersion: string, near: number, wishes: NearestTarget[] }} SeedQuery
 */

/** Cuántas se juntan antes de parar. */
export const SEEDS_PER_ROUND = 12;
/** Tiempo sin juntarlas con el que se para: si nadie está viendo, que no gaste batería. */
export const ROUND_MS = 3 * 60_000;
/** Las semillas que se mandan en cada pedido y el tiempo que puede tardar. */
const BATCH = 1500;
const BUDGET_MS = 200;
/** De 1 a 2,147,483,647: son cortas, para escribirlas con el control, y sirven en cualquier versión. */
const LARGEST = 2 ** 31 - 1;

/** El mismo tipo de cosa, con la misma condición. */
export const sameWish = (a, b) => a.kind === b.kind && a.id === b.id && (a.want ?? null) === (b.want ?? null);

/** Lo que se puede pedir: lo de "Dónde hacer mi base", menos los tipos poco confiables. */
export const seedOptions = ({ genVersion, types }) => baseOptions({ dim: 'overworld', genVersion, types, enabled: new Set() });

export const seedIdeas = baseIdeas;

/** Agrega algo, si cabe y no estaba. */
export function addSeedWish(wishes, { kind, id, want }) {
  const wish = { kind, id, ...(want ? { want } : {}) };
  return wishes.length >= MAX_WISHES || wishes.some((w) => sameWish(w, wish)) ? wishes : [...wishes, wish];
}

/** Nombre de algo que se pide. */
export const seedWishLabel = (wish) => (wish.kind === 'biome' && wish.id === SEA ? t('Mar') : targetLabel(wish));

/** "A 320 bloques hacia el norte", desde el spawn. */
export const seedHitText = (spawn, hit) => travelText(planTravel(spawn, hit));

/** El motor solo aproxima el terreno: puede que en el juego no esté. */
export const mayNotExist = (wish) => wish.kind === 'structure' && TERRAIN_TYPES.includes(wish.id);

/** Primero las que tienen todo más cerca del spawn. */
export function closestFirst(found) {
  const total = (f) => f.near.reduce((sum, hit) => sum + hit.distance, 0);
  return [...found].sort((a, b) => total(a) - total(b));
}

/** @param {() => number} random  de 0 a 1, como Math.random */
export const randomSeeds = (count, random = Math.random) => Array.from({ length: count }, () => String(1 + Math.floor(random() * LARGEST)));

/** Lo que se le pide al worker, menos las semillas. */
export function seedRequest({ genVersion, near, wishes }) {
  // Los biomas se leen a la misma altura y con las mismas reglas que en "Dónde hacer mi base".
  const read = baseRequest({ wishes, origin: { x: 0, z: 0 }, near }, { world: { seed: '0', genVersion }, dim: 'overworld', marks: new Map(), orphanKeys: new Set() });
  return { genVersion, near, wishes: read.wishes };
}

/**
 * Prueba semillas al azar hasta juntar `want`, hasta que se acaba el tiempo o hasta que `live` dice que no.
 * @param {SeedQuery} query
 * @param {{
 *   call: (op: string, args: object) => Promise<{ checked: number, found: FoundSeed[] }|null>,
 *   lanes: number,                         cuántos pedidos a la vez: uno por worker
 *   want?: number,
 *   live: () => boolean,
 *   onProgress: (step: { checked: number, found: FoundSeed[] }) => void,
 *   random?: () => number,
 *   now?: () => number,
 * }} options
 * @returns {Promise<'found'|'time'|'stopped'>}
 */
export async function searchSeeds(query, { call, lanes, want = SEEDS_PER_ROUND, live, onProgress, random, now = Date.now }) {
  const request = seedRequest(query);
  const until = now() + ROUND_MS;
  let left = want;
  let end = null;
  async function lane() {
    while (!end) {
      const step = await call('seedScan', { ...request, seeds: randomSeeds(BATCH, random), budget: BUDGET_MS });
      if (!step || !live()) end = 'stopped';
      if (end) return;
      const found = step.found.slice(0, left);
      left -= found.length;
      onProgress({ checked: step.checked, found });
      if (left <= 0) end = 'found';
      else if (now() >= until) end = 'time';
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, lane));
  return end;
}
