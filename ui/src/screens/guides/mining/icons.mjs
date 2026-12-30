// Íconos propios de esta guía, en el formato de ui/src/map/pixel-icons.mjs (16×16, letras de
// PALETTE). Dibujados aquí: no son texturas del juego.

import { artOf, gridOf } from '../../../map/pixel-art.mjs';
import { BLOCKS } from '../blocks.mjs';
import { PICKAXES } from '../pickaxe-art.mjs';

/** El ícono de la guía: en su encabezado, en Inicio y en la Guía. Un pico sobre un diamante. */
export const GUIDE_ICON = [
  '................',
  '....kkkkkk......',
  '...kllllssk.....',
  '....kkkkslsk....',
  '.......kbsskk...',
  '......kbkkslk...',
  '.....kbk..ksk...',
  '....kbk...kslk..',
  '...kbk.....ksk..',
  '..kbk.kkkkkksk..',
  '.kbk.kiwccPkk...',
  '.kk.kiwcccPPk...',
  '....kccccPPpk...',
  '.....kccPPpk....',
  '......kcPpk.....',
  '.......kkk......',
];

const { coal_ore, copper_ore, iron_ore, gold_ore, redstone_ore, lapis_ore, diamond_ore, emerald_ore, quartz_ore, ancient_debris, nether_gold_ore } = BLOCKS;

/** El bloque de cada mineral, como se ve al minar. @type {Record<string, import('../../../map/pixel-art.mjs').Art>} */
export const ORE_ICONS = {
  coal: coal_ore,
  copper: copper_ore,
  iron: iron_ore,
  gold: gold_ore,
  redstone: redstone_ore,
  lapis: lapis_ore,
  diamond: diamond_ore,
  emerald: emerald_ore,
  quartz: quartz_ore,
  ancient_debris,
  nether_gold: nether_gold_ore,
};

/** Un pedazo de 8×8 de un bloque. */
const piece = (block, x, y) => gridOf(block).slice(y, y + 8).map((row) => row.slice(x, x + 8));
const beside = (a, b) => a.map((row, i) => [...row, ...b[i]]);

/** "Todos": un pedazo de cuatro minerales. */
export const ALL_ICON = artOf([...beside(piece(diamond_ore, 5, 4), piece(gold_ore, 6, 6)), ...beside(piece(redstone_ore, 5, 6), piece(emerald_ore, 0, 1))], 2);

/** Cada pico (core/guides/pickaxes/data.mjs). */
export const PICKAXE_ICONS = PICKAXES;
