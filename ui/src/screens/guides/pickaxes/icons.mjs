// i18n: archivo sin textos
// Los dibujos de esta guía. Los picos (../pickaxe-art.mjs) y los bloques (../blocks.mjs) son los que
// comparte con "A qué altura minar".

import { ITEM_ICONS } from '../adventure/icons.mjs';
import { BLOCKS } from '../blocks.mjs';
import { PICKAXES } from '../pickaxe-art.mjs';

/** El ícono de la guía: en su encabezado, en Inicio y en la Guía. */
export const GUIDE_ICON = PICKAXES.diamond;

export const PICK_ICONS = PICKAXES;

/** El de cada bloque de core/guides/pickaxes/data.mjs, por su id. */
export const BLOCK_ICONS = BLOCKS;

export const ENDER_CHEST_ICON = ITEM_ICONS.ender_chest;
