// i18n: archivo sin textos
// "Buscar una semilla", lo que corre en el worker (tiles.mjs, 'seedScan'): prueba semillas, una por una,
// y da las que tienen todo lo pedido cerca del spawn. Quién reparte las semillas es seed-search.mjs.
// Corre igual en Node (seed-search.test.mjs).
//
// Primero lo que descarta más rápido: las estructuras salen de unas cuentas, el spawn tarda diez veces
// más y los biomas, otro tanto. Si se pide una isla (island-scan.mjs), va apenas se sabe el spawn, y lo que
// está en el mar, que es lo más lento de todo, después: casi ninguna semilla llega ahí.

import { keepWide } from '../../../core/tools/index.mjs';
import { biomeSpot } from './biome-scan.mjs';
import { WANTS } from './inside.mjs';
import { islandAt, mayStartOnIsland } from './island-scan.mjs';

/** El juego casi nunca pone el spawn más lejos que esto del origen. */
const SPAWN_REACH = 1000;
/** Bloques por lado de cada cuadro de biomas. Una mancha más chica se puede pasar: hay más semillas. */
const CELL = 64;
/** De cuántos cuadros de ancho es un mar (`wide`): 192 bloques. Con menos es una laguna. */
const WIDE = 3;
/** Lo que se mira de más, para saber si el mar de la orilla es ancho. */
const EDGE = WIDE - 1;
/** Las semillas que se prueban antes de volver a ver la hora. */
const PER_CHECK = 8;

const around = ({ x, z }, r) => ({ x0: x - r, z0: z - r, x1: x + r, z1: z + r });
const nearestOf = (points, from) =>
  points.reduce((best, p) => {
    const distance = Math.hypot(p.x - from.x, p.z - from.z);
    return best && best.distance <= distance ? best : { x: p.x, z: p.z, distance };
  }, null);

/** La estructura más cercana que cumple, o null. */
function bestStructure(gen, wish, close, spawn) {
  if (!wish.want || !close.length) return nearestOf(close, spawn);
  const { matches } = WANTS()[wish.want];
  const inside = gen.structureDetails(wish.id, close);
  return nearestOf(close.filter((_, i) => inside[i] && matches(inside[i])), spawn);
}

/** Lee los biomas alrededor del spawn, una vez por altura aunque se pidan varios. `fits`: qué puntos le sirven a cada uno. */
function biomeReader(gen, spawn, near, fits) {
  const cell = (v) => Math.floor(v / CELL);
  const [cx0, cz0] = [cell(spawn.x - near) - EDGE, cell(spawn.z - near) - EDGE];
  const w = cell(spawn.x + near) + EDGE - cx0 + 1;
  const h = cell(spawn.z + near) + EDGE - cz0 + 1;
  const read = new Map();
  /** El centro del cuadro más cercano de un bioma, o null. */
  return (wish) => {
    if (!read.has(wish.y)) read.set(wish.y, gen.biomes({ scale: CELL, x: cx0, z: cz0, w, h, y: wish.y }));
    const all = { cx0, cz0, w, h, mask: Uint8Array.from(read.get(wish.y), (id) => (wish.ids.has(id) ? 1 : 0)) };
    const { mask } = wish.wide ? keepWide(all, 1, WIDE) : all;
    let best = null;
    for (let k = 0; k < mask.length; k++) {
      if (!mask[k]) continue;
      const x = (cx0 + (k % w)) * CELL + CELL / 2;
      const z = (cz0 + Math.floor(k / w)) * CELL + CELL / 2;
      const distance = Math.hypot(x - spawn.x, z - spawn.z);
      if (distance <= near && !(best && best.distance <= distance) && fits(wish, { x, z })) best = { x, z, distance };
    }
    return best;
  };
}

/**
 * @typedef {{ x: number, z: number, distance: number }} SeedHit
 * @typedef {{ seed: string, spawn: { x: number, z: number }, near: SeedHit[], island: Pick<import('./island-scan.mjs').Island, 'length'|'rect'>|null }} FoundSeed
 *   near: lo más cercano al spawn de cada cosa, en el orden pedido. island: donde se empieza, si se pidió
 *
 * @param {(seed: string) => any} world  crea el generador de esa semilla en el Overworld (engine.world)
 * @param {{ seeds: string[], near: number, wishes: object[], island?: Parameters<typeof islandAt>[2]|null, budget?: number, now?: () => number }} args
 *   wishes: los de seed-search.mjs; los biomas, además, con sus ids. island: empezar en una isla así; lo que
 *   lleva `onIsland` tiene que estar en ella. budget: milisegundos; al pasarse, las semillas que falten se
 *   quedan sin probar
 * @returns {{ checked: number, found: FoundSeed[] }}
 */
export function scanSeeds(world, { seeds, near, wishes, island: size = null, budget = Infinity, now = () => performance.now() }) {
  const found = [];
  const until = now() + budget;
  const structures = wishes.filter((w) => w.kind === 'structure');
  const biomes = wishes.filter((w) => w.kind === 'biome');
  let checked = 0;

  function tryOne(gen, seed) {
    if (size && !mayStartOnIsland(gen, size)) return;
    const points = new Map();
    for (const wish of structures) {
      if (points.has(wish.id) || (size && !wish.onIsland)) continue;
      const list = gen.structures(wish.id, around({ x: 0, z: 0 }, SPAWN_REACH + near));
      if (!list.length) {
        // Lo que más descarta va primero en las que siguen.
        structures.splice(structures.indexOf(wish), 1);
        structures.unshift(wish);
        return;
      }
      points.set(wish.id, list);
    }
    const spawn = gen.estimateSpawn();
    const far = Math.max(Math.abs(spawn.x), Math.abs(spawn.z)) > SPAWN_REACH;
    const island = size && islandAt(gen, spawn, size);
    if (size && !island) return;
    const fits = (wish, p) => !wish.onIsland || island.has(p);
    const hits = new Map();
    for (const wish of structures) {
      const list = far || !points.has(wish.id) ? gen.structures(wish.id, around(spawn, near)) : points.get(wish.id);
      const hit = bestStructure(gen, wish, list.filter((p) => Math.hypot(p.x - spawn.x, p.z - spawn.z) <= near && fits(wish, p)), spawn);
      if (!hit) return;
      hits.set(wish, hit);
    }
    const biomeNear = biomeReader(gen, spawn, near, fits);
    for (const wish of biomes) {
      const hit = biomeNear(wish);
      if (!hit) return;
      hits.set(wish, hit);
    }
    // Cumple: de cada bioma, el bloque más cercano y no el centro de su cuadro.
    for (const wish of biomes) {
      const at = biomeSpot(gen, { id: wish.ids, y: wish.y, near: hits.get(wish), origin: spawn });
      if (fits(wish, at)) hits.set(wish, { x: at.x, z: at.z, distance: Math.hypot(at.x - spawn.x, at.z - spawn.z) });
    }
    found.push({ seed, spawn, near: wishes.map((w) => hits.get(w)), island: island && { length: island.length, rect: island.rect } });
  }

  for (const seed of seeds) {
    if (checked % PER_CHECK === 0 && checked && now() >= until) break;
    const gen = world(seed);
    try {
      tryOne(gen, seed);
    } finally {
      gen.dispose();
    }
    checked++;
  }
  return { checked, found };
}
