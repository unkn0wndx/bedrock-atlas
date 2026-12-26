// "Buscar una semilla": qué se puede pedir cerca del spawn, cómo se reparten las semillas entre los
// workers y los textos. Lo que se revisa en cada una está en seed-scan.mjs; quién lo usa,
// screens/seeds/SeedFinder.jsx. Funciones puras (seed-search.test.mjs).

import { planTravel } from '../../../core/tools/index.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';
import { SEA, TERRAIN_TYPES, baseIdeas, baseOptions, baseRequest, seasOf } from './base-tool.mjs';
import { sameTarget, withWish } from './map-tools.mjs';
import { targetLabel, travelText } from './nearest-tool.mjs';
import { groupOf } from './structure-types.mjs';

/**
 * @typedef {import('./map-tools.mjs').NearestTarget} NearestTarget
 * @typedef {import('./seed-scan.mjs').FoundSeed} FoundSeed
 * @typedef {'any'|'small'|'medium'|'large'} IslandSize
 * @typedef {{ genVersion: string, near: number, wishes: NearestTarget[], island?: IslandSize|null }} SeedQuery
 *   island: empezar en una isla de ese tamaño; null, donde sea. Con isla se puede buscar sin pedir nada más
 * @typedef {{ id: string, label: string, wishes: NearestTarget[], island?: IslandSize }} SeedIdea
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

export const sameWish = sameTarget;

/** Lo que se puede pedir: lo de "Dónde hacer mi base", menos los tipos poco confiables. */
export const seedOptions = ({ genVersion, types }) => baseOptions({ dim: 'overworld', genVersion, types, enabled: new Set() });

/** El largo de cada isla, en bloques: más de `min`, hasta `max`. Hay más o menos las mismas de cada una. */
const SMALL = 512;
const MEDIUM = 1024;
const ISLANDS = Object.freeze({
  any: { min: 0, max: Infinity },
  small: { min: 0, max: SMALL },
  medium: { min: SMALL, max: MEDIUM },
  large: { min: MEDIUM, max: Infinity },
});
/** @type {IslandSize[]} */
export const ISLAND_SIZES = /** @type {any} */ (Object.keys(ISLANDS));

/** De qué tamaño es una isla encontrada. */
export const islandSize = ({ length }) => (length <= SMALL ? 'small' : length <= MEDIUM ? 'medium' : 'large');

const structure = (id) => ({ kind: /** @type {const} */ ('structure'), id });

/** Combinaciones para empezar en una isla. @type {() => SeedIdea[]} */
const ISLAND_IDEAS = perLanguage(() => [
  { id: 'island-village', label: t('Isla con aldea'), wishes: [structure('village')] },
  { id: 'island-trials', label: t('Isla con aldea y cámaras de desafío'), wishes: [structure('village'), structure('trial_chambers')] },
  { id: 'island-shipwreck', label: t('Isla con aldea y naufragio cerca'), wishes: [structure('village'), structure('shipwreck')] },
  { id: 'island-outpost', label: t('Isla con puesto de saqueadores'), wishes: [structure('pillager_outpost')] },
  { id: 'island-city', label: t('Isla con ciudad antigua'), wishes: [structure('ancient_city')] },
  { id: 'island-monument', label: t('Isla con monumento oceánico cerca'), wishes: [structure('monument')] },
].map((idea) => ({ ...idea, island: /** @type {const} */ ('any') })));

/**
 * Las combinaciones que se pueden buscar: las de islas si se quiere empezar en una; si no, la primera de esas y las de siempre.
 * @param {ReturnType<typeof seedOptions>} options
 * @param {IslandSize|null} [island]
 * @returns {SeedIdea[]}
 */
export function seedIdeas(options, island = null) {
  const islands = ISLAND_IDEAS().filter((idea) => idea.wishes.every((w) => options.some((o) => sameWish(o, w))));
  return island ? islands : [...islands.slice(0, 1), ...baseIdeas(options)];
}

/** Lo del mar no puede estar en la isla: se busca alrededor. */
export const inSea = (wish) => (wish.kind === 'biome' ? wish.id.endsWith('ocean') : groupOf(wish.id).id === 'ocean');

/** Agrega algo, si cabe y no estaba. */
export const addSeedWish = withWish;

/** Nombre de algo que se pide. */
export const seedWishLabel = (wish) => (wish.kind === 'biome' && wish.id === SEA ? t('Mar') : targetLabel(wish));

/** "A 320 bloques hacia el norte", desde el spawn. */
export const seedHitText = (spawn, hit) => travelText(planTravel(spawn, hit));

/** El motor solo aproxima el terreno: puede que en el juego no esté. */
export const mayNotExist = (wish) => wish.kind === 'structure' && TERRAIN_TYPES.includes(wish.id);

/** Primero las que tienen todo más cerca del spawn. Si no se pidió nada, como fueron saliendo. */
export function closestFirst(found) {
  const total = (f) => f.near.reduce((sum, hit) => sum + hit.distance, 0);
  return [...found].sort((a, b) => total(a) - total(b));
}

/** @param {() => number} random  de 0 a 1, como Math.random */
export const randomSeeds = (count, random = Math.random) => Array.from({ length: count }, () => String(1 + Math.floor(random() * LARGEST)));

/** Qué pedazo de mapa se enseña de una semilla: todo lo que se pidió alrededor del spawn o, si se empieza en una isla, la isla entera. */
export function previewView({ spawn, near, island }, query, { width, height }) {
  if (!island) return { dim: 'overworld', cx: spawn.x + 0.5, cz: spawn.z + 0.5, bpp: (2.2 * query.near) / height };
  const { x0, z0, x1, z1 } = island.rect;
  const xs = [x0, x1, spawn.x, ...near.map((p) => p.x)];
  const zs = [z0, z1, spawn.z, ...near.map((p) => p.z)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { dim: 'overworld', cx: (left + right) / 2, cz: (top + bottom) / 2, bpp: 1.25 * Math.max((right - left) / width, (bottom - top) / height) };
}

/** Lo que se le pide al worker, menos las semillas. */
export function seedRequest({ genVersion, near, wishes, island = null }) {
  // Los biomas se leen a la misma altura y con las mismas reglas que en "Dónde hacer mi base".
  const read = baseRequest({ wishes, origin: { x: 0, z: 0 }, near }, { world: { seed: '0', genVersion }, dim: 'overworld', marks: new Map(), orphanKeys: new Set() })?.wishes ?? [];
  if (!island) return { genVersion, near, wishes: read };
  return { genVersion, near, wishes: read.map((w) => ({ ...w, onIsland: !inSea(w) })), island: { ...ISLANDS[island], seas: seasOf(genVersion) } };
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
