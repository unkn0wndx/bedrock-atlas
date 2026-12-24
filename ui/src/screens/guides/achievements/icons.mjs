// El ícono de esta guía, en el formato de ui/src/map/pixel-icons.mjs (16×16, letras de PALETTE).
// Los de cada logro son los de su estructura, o una bandera si es un bioma.

import { MARKER_ICONS } from '../../../map/marker-icons.mjs';

/** El ícono de la guía: en su encabezado, en Inicio y en la Guía. Un trofeo. */
export const GUIDE_ICON = [
  '................',
  '...kkkkkkkkkk...',
  '.kkkGyGGGGOkkkk.',
  '.kGkGyGGGGOkGOk.',
  '.kGkGyGGGGOkGOk.',
  '.kGkGyGGGGOkGOk.',
  '.kGGkGGGGOkGOk..',
  '..kkkGGGGOkkk...',
  '....kkGGOkk.....',
  '......kGOk......',
  '......kGOk......',
  '.....kGGGOk.....',
  '....kkkkkkkk....',
  '...kbooooobnk...',
  '...knnnnnnnnk...',
  '...kkkkkkkkkk...',
];

/** Un bioma por visitar. */
export const BIOME_ICON = MARKER_ICONS().flag.rows;
