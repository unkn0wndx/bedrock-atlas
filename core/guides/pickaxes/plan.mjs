// Qué saca cada pico, en cuánto tiempo y cuál hace falta para cada bloque, a partir de data.mjs.
// Lógica pura.

import { availability, inVersion } from '../version.mjs';
import { BLOCKS, NO_PICK, PICKS, TIERS, blockById, pickById } from './data.mjs';

/** @typedef {import('./data.mjs').Pick} Pick  @typedef {import('./data.mjs').Block} Block  @typedef {import('./data.mjs').Tier} Tier */

const level = ({ tier }) => TIERS.indexOf(tier);

/** ¿Suelta algo el bloque con ese pico? @param {Pick} pick @param {Block} block */
export const canMine = (pick, block) => level(pick) >= level(block);

/**
 * Segundos que tarda en romperse con un pico que sí lo saca, sin encantamientos: su dureza × 1.5
 * entre la velocidad, y de ahí al siguiente tic (hay 20 por segundo).
 */
export const secondsToMine = (pick, block) => Math.ceil((block.hardness * 1.5 * 20) / pick.speed - 1e-9) / 20;

/** Los picos que se pueden tener en esa versión, también con un experimento. @returns {Pick[]} */
export const picksIn = (version) => PICKS().filter((p) => availability(p, version) !== 'no');
/** @returns {Block[]} */
export const blocksIn = (version) => BLOCKS().filter((b) => inVersion(b, version));
export const noPickIn = (version) => NO_PICK().filter((b) => inVersion(b, version));

/** Los bloques de esa versión por el pico que piden, del más sencillo al más alto. @returns {{ tier: Tier, blocks: Block[] }[]} */
export const blocksByTier = (version) => TIERS.map((tier) => ({ tier, blocks: blocksIn(version).filter((b) => b.tier === tier) }));

/**
 * Lo que saca un pico y lo que no.
 * @param {Pick} pick
 * @returns {{ own: Block[], easier: Block[], missing: { tier: Tier, blocks: Block[] }[] }}
 *   own: lo que un pico de un nivel más bajo no saca; easier: lo que sí; missing: lo que rompe sin
 *   que suelte nada, por el pico que pide
 */
export function whatItMines(pick, version) {
  const groups = blocksByTier(version);
  const mine = level(pick);
  return {
    own: groups[mine].blocks,
    easier: groups.slice(0, mine).flatMap((g) => g.blocks),
    missing: groups.slice(mine + 1),
  };
}

/** Los picos de esa versión con los que un bloque suelta algo, del que menos pide al mejor. */
export const picksFor = (block, version) => picksIn(version).filter((p) => canMine(p, block));

/**
 * Lo guardado de esta guía: el último pico que se vio.
 * @param {unknown} saved
 * @returns {{ pick: import('./data.mjs').PickId }}
 */
export const cleanPickaxes = (saved) => ({ pick: pickById(saved?.pick)?.id ?? 'iron' });

/** Con lo que se abre: `{ pick }`, o `{ block }`, que elige el pico más sencillo que lo saca. */
export function openPickaxes(state, params) {
  if (pickById(params?.pick)) return { ...state, pick: params.pick };
  const block = blockById(params?.block);
  return block ? { ...state, pick: block.tier } : state;
}
