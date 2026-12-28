// i18n: archivo sin textos
// Cómo se ve lo de "Marcar varias" (pick-tool.mjs): la casilla de un pin elegido y los íconos de la
// herramienta. Solo pixeles, sin DOM (pick-mark.test.mjs).
//
// Un pin elegido queda dentro de una casilla, como lo que tienes en la mano en el juego. Es cuadrada
// para que no se confunda con el contorno blanco del pin seleccionado ni con el filo de su estado,
// que siguen la forma del dibujo; y su palomita va arriba a la izquierda, porque a la derecha va la
// insignia del estado. De un ícono con número del que solo elegiste algunas, la orilla va a rayas
// y en lugar de palomita lleva una raya.

import { art } from './pixel-art.mjs';

const EDGE = '#0B0F0D';
/** El color del diamante: no lo usa ningún estado, marcador ni herramienta. Es --pick en pick.css; una prueba lo revisa. */
export const PICK_COLOR = '#4FF3E4';
const LIGHT = '#C9FFF8';
const SHADE = '#17988F';
const INK = '#04211F';
/** El fondo de la casilla: con él, el pin se despega de cualquier bioma. */
const SLOT = '#123F3C';

const SIGNS = {
  all: ['.......##', '......###', '##...###.', '###.###..', '.#####...', '..###....', '...#.....'],
  some: ['.........', '.........', '.#######.', '.#######.', '.#######.', '.........', '.........'],
};
const SIGNS_FAR = {
  all: ['....#', '...##', '#.##.', '###..', '.#...'],
  some: ['.....', '.....', '#####', '.....', '.....'],
};

/**
 * @typedef {'all'|'some'} PickPart  elegida, o solo algunas de las que hay en ese punto
 */

/**
 * La casilla, en la cuadrícula de un pin (pinGrid en pin-sprites.mjs): va después del dibujo y de su
 * filo, y antes de las insignias. Lo que ya está pintado adentro se queda.
 * @param {import('./pixel-art.mjs').Grid} out
 * @param {PickPart} part
 * @param {boolean} far
 */
export function paintPickSlot(out, part, far) {
  const from = far ? 4 : 3;
  const to = out.length - 1 - from;
  const wide = far ? 1 : 2;
  const dash = far ? 3 : 4;
  for (let y = from; y <= to; y++) {
    for (let x = from; x <= to; x++) {
      const depth = Math.min(x - from, y - from, to - x, to - y);
      const corner = Math.min(x - from, to - x) + Math.min(y - from, to - y);
      if (corner < wide) continue; // esquinas recortadas, como las insignias
      if (depth > wide) out[y][x] ??= SLOT;
      else if (depth === 0 || corner === wide || (part === 'some' && Math.floor((x + y) / dash) % 2)) out[y][x] = EDGE;
      else if (far || depth === 2) out[y][x] = PICK_COLOR;
      else out[y][x] = x + y < out.length ? LIGHT : SHADE; // la luz viene de arriba a la izquierda
    }
  }
}

/** La palomita (o la raya), arriba a la izquierda. Va al final, encima de todo. */
export function paintPickTick(out, part, far) {
  const rows = (far ? SIGNS_FAR : SIGNS)[part];
  const w = rows[0].length + 4;
  const h = rows.length + 4;
  const at = far ? 1 : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edgeX = x === 0 || x === w - 1;
      const edgeY = y === 0 || y === h - 1;
      if (edgeX && edgeY) continue;
      out[at + y][at + x] = edgeX || edgeY ? EDGE : rows[y - 2]?.[x - 2] === '#' ? INK : PICK_COLOR;
    }
  }
}

/** El ícono de la herramienta: dos casillas, la de enfrente con palomita. */
export const PICK_ICON = art({ k: EDGE, l: LIGHT, c: PICK_COLOR, s: SHADE, g: SLOT, t: '#7CF0AE', d: '#2F9E62' }, [
  '.....kkkkkkkkkk.',
  '....klllllllllck',
  '....klgggggggcsk',
  '....klgggggggcsk',
  '.kkkkkkkkkkggcsk',
  'klllllllllckgcsk',
  'klgggggggcskgcsk',
  'klggggggtcskgcsk',
  'klgggggttcskgcsk',
  'kltgggttdcskcssk',
  'klttgttdgcskkkk.',
  'kldtttdggcsk....',
  'klgdtdgggcsk....',
  'klggdggggcsk....',
  'kcccccccccsk....',
  '.kkkkkkkkkk.....',
]);

/** Los de sus botones, de un solo color (GLYPHS en ui-icons.mjs, de 11×11): mover el mapa y encerrar estructuras. */
export const PICK_GLYPHS = Object.freeze({
  drag_move: [
    '.....#.....',
    '....###....',
    '.....#.....',
    '.#...#...#.',
    '##...#...##',
    '###########',
    '##...#...##',
    '.#...#...#.',
    '.....#.....',
    '....###....',
    '.....#.....',
  ],
  drag_box: [
    '###.###.###',
    '#.........#',
    '#.......#.#',
    '.......##..',
    '#.#...##..#',
    '#.##.##...#',
    '#..###....#',
    '....#......',
    '#.........#',
    '#.........#',
    '###.###.###',
  ],
});
