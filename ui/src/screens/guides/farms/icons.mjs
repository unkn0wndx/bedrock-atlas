// Íconos de la guía de granjas. Lo que ya está dibujado para otra guía o para el mapa se usa de ahí; lo
// demás sale de las piezas de los planos (tiles.mjs).

import { MARKER_ICONS } from '../../../map/marker-icons.mjs';
import { art } from '../../../map/pixel-art.mjs';
import { DUNGEON_PIXEL_ICONS, PIXEL_ICONS } from '../../../map/pixel-icons.mjs';
import { BLOCKS } from '../blocks.mjs';
import { OBJECTS } from '../objects.mjs';
import { PICKAXES } from '../pickaxe-art.mjs';
import { ITEM_ICONS as POTION_ITEMS } from '../potions/icons.mjs';
import { ITEM_ICONS as TRADE_ITEMS } from '../villagers/icons.mjs';
import { TILES } from './tiles.mjs';

/** Un creeper: la guía, en su encabezado, en Inicio y en la Guía. */
export const GUIDE_ICON = art({ k: '#1D3D16', d: '#3C7A2C', g: '#57A53F', l: '#7CC65C', w: '#A5E085', x: '#0F140D', y: '#26301F' }, [
  '................',
  '.kkkkkkkkkkkkkk.',
  '.klglwgllgwlglk.',
  '.kgwlgdglglgdgk.',
  '.kglgglglgglwlk.',
  '.klxxxxggxxxxgk.',
  '.kgxyyxlgxyyxdk.',
  '.kdxyyxglxyyxlk.',
  '.kgxxxxxxxxxxgk.',
  '.klgdgxyyxglglk.',
  '.kglxxxyyxxxgdk.',
  '.kdgxyyyyyyxlgk.',
  '.kglxyxxxxyxgdk.',
  '.kdgxxgdgdxxdgk.',
  '.kkkkkkkkkkkkkk.',
  '................',
]);

const CANE = art({ k: '#2F5A22', v: '#7FBF5A', w: '#B4E68C', e: '#4F8A38' }, [
  '.........kk.....',
  '....kk..kwvk....',
  '...kwvk.kwvk.k..',
  '...kwvk.kwek.kk.',
  '...kwvkkkwvkkwvk',
  '.k.kekkvkwvkkwvk',
  '.kkkwvkkkwvkkwek',
  'kwvkwvk.kwvkkwvk',
  'kwvkwvk.kekkkwvk',
  'kwekwvkkkwvkkwvk',
  'kwvkwvkvkwvkkekk',
  'kwvkekkkkwvkkwvk',
  'kwvkwvk.kwvkkwvk',
  'kekkwvk.kwvkkwvk',
  'kwvkwvk.kwvkkwvk',
  '.kk..kk..kk..kk.',
]);

const BUTTON = art({ k: '#4A3320', w: '#A87C4B', v: '#8F673B', u: '#C1935C' }, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '..kuuuuuuuuuuk..',
  '..kwwwwwwwwwwk..',
  '..kwwwwwwwwwwk..',
  '..kvvvvvvvvvvk..',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

const KELP = art({ k: '#1E3A1C', v: '#4C8A3A', w: '#79B84F', e: '#35682B' }, [
  '.......kk.......',
  '......kwvk......',
  '.kk...kvvk......',
  'kwvkk.kvek......',
  'kvvvvkkvek......',
  '.kkvvevvek..kk..',
  '...kkevvekkkwvk.',
  '.....kvvevvvvvk.',
  '.kkk.kvvevvkkk..',
  'kwvvkkvvekk.....',
  '.kvvvevvek......',
  '..kkkevvek..kk..',
  '.....kvvekkkwvk.',
  '.....kvvevvvvk..',
  '.....kvvekkkk...',
  '......kkk.......',
]);

const SCAFFOLDING = art({ k: '#5A4420', w: '#D9B76A', v: '#B08E48', u: '#EBD08E' }, [
  'kkkkkkkkkkkkkkkk',
  'kuuuuuuuuuuuuuuk',
  'kwwvwwvwwvwwvwwk',
  'kkkkkkkkkkkkkkkk',
  '.kwk........kwk.',
  '.kwkk......kkwk.',
  '.kwkwk....kwkwk.',
  '.kwk.kk..kk.kwk.',
  '.kwk........kwk.',
  '.kwk........kwk.',
  '.kwk........kwk.',
  '.kwkkkkkkkkkkwk.',
  '.kwwvwwvwwvwwwk.',
  '.kwkkkkkkkkkkwk.',
  '.kwk........kwk.',
  '.kkk........kkk.',
]);

const { torch, bed, chest, sword } = Object.fromEntries(Object.entries(MARKER_ICONS()).map(([id, m]) => [id, m.art]));
const items = TRADE_ITEMS();

/** El de cada granja: lo que da, o el generador que usa. */
export const FARM_ICONS = {
  gunpowder: POTION_ITEMS.gunpowder,
  iron: OBJECTS.iron_ingot,
  slime: items.slime_ball,
  xp: DUNGEON_PIXEL_ICONS.zombie,
  drop: DUNGEON_PIXEL_ICONS.skeleton,
  spider: DUNGEON_PIXEL_ICONS.spider,
  cane: CANE,
};

/** Los materiales, por el `id` de core/guides/farms/data.mjs. */
export const MATERIAL_ICONS = {
  solid: BLOCKS.stone,
  trapdoor: TILES.trapdoor,
  button: BUTTON,
  ladder: TILES.ladder,
  hopper: TILES.hopper,
  chest,
  slab: OBJECTS.stone_slab,
  glass: TILES.glass,
  water_bucket: items.water_bucket,
  lava_bucket: OBJECTS.lava_bucket,
  torch,
  sword,
  bed,
  fletching_table: OBJECTS.fletching_table,
  villager: PIXEL_ICONS.village,
  bread: items.bread,
  sign: TILES.sign,
  pickaxe: PICKAXES.iron,
  iron_block: BLOCKS.iron_block,
  carved_pumpkin: OBJECTS.carved_pumpkin,
  fence: TILES.fence,
  fence_gate: TILES.open_gate,
  campfire: items.campfire,
  cane: CANE,
  mud: TILES.mud,
  piston: TILES.piston,
  observer: TILES.observer,
  redstone: items.redstone,
  soul_sand: OBJECTS.soul_sand,
  kelp: KELP,
  scaffolding: SCAFFOLDING,
};
