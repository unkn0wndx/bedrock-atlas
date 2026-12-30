// i18n: archivo sin textos
// Los picos de las guías del juego. Todos tienen la misma forma (dos puntas afiladas y un mango que
// atraviesa la cabeza) y cada material, sus colores y sus detalles. Dibujados aquí: no son las
// texturas del juego. Mismo formato que objects.mjs.

import { art, over } from '../../map/pixel-art.mjs';

/** De la cabeza: k contorno, d sombra, m, l, h luz y w brillo. Del mango: t orilla, s, r y q. */
const SHAPE = [
  '..............tt',
  '....kkkkkkkk.tqt',
  '.kkkhhwwhhhhkrt.',
  'khlllllllhhwhkt.',
  '.kkkkkkkddmlhhk.',
  '.......kddmllhk.',
  '........tqddmlk.',
  '.......trskdmlk.',
  '......tqst.kmlk.',
  '.....trst..kmlk.',
  '....tqst...kmlk.',
  '...trst....kmlk.',
  '..tqst.....kmk..',
  '.trst......klk..',
  'tqst.......kmk..',
  'ttt.........k...',
];

const HANDLE = { q: '#CFA268', r: '#A97B43', s: '#7C562B', t: '#3D2713' };

/**
 * @param {string} colors  los de la cabeza, del contorno al brillo
 * @param {string[]} [details]  filas que cambian, por su número; el punto deja lo de abajo
 */
function pickaxe(colors, details = {}) {
  const [k, d, m, l, h, w] = colors.split(' ').map((c) => `#${c}`);
  const base = art({ k, d, m, l, h, w, ...HANDLE }, SHAPE);
  return over(base, {}, SHAPE.map((_, y) => details[y] ?? '................'));
}

/** De qué está hecho cada pico (los de core/guides/pickaxes/data.mjs) → su dibujo. */
export const PICKAXES = {
  // La veta de la madera, sin brillo.
  wood: pickaxe('3D2713 6E4A24 8E6636 AC7F49 C99C61 D9B07A', {
    2: '.....hhlhh......',
    3: '..lmllmlll.l....',
    8: '............ml..',
    9: '............lm..',
    11: '............lm..',
  }),
  // Picada, con pedacitos más claros y más oscuros.
  stone: pickaxe('2C2C2F 5B5B5F 7A7A7E 98989C B8B8BC D4D4D7', {
    2: '....h.hlhl......',
    3: '..ldllhmlhl.....',
    5: '...........dl...',
    7: '............hm..',
    9: '............dl..',
    10: '............lm..',
  }),
  copper: pickaxe('54220F 9C4627 C8663E E6875B FBAC85 FFE0CD', {
    3: '......mm........',
    8: '.............h..',
    9: '.............h..',
  }),
  // El que más brilla.
  gold: pickaxe('643E08 BC7814 E5A620 FDD03A FFEC78 FFFFE0', {
    2: '....hwwwhh......',
    3: '..h.............',
    7: '.............w..',
    8: '.............h..',
    9: '.............h..',
  }),
  iron: pickaxe('38383E 80808A A8A8B1 D0D0D7 F0F0F3 FFFFFF', {
    3: '......mm........',
    8: '.............h..',
    9: '.............h..',
  }),
  // Facetas: la luz cambia de golpe entre un pedazo y otro.
  diamond: pickaxe('0B4A47 178E86 26B9AE 4BE3D6 9CF7ED F0FFFD', {
    2: '....lhwwlhhh....',
    3: '..hlmmhhll......',
    6: '.............h..',
    7: '.............h..',
    8: '.............w..',
    10: '............lh..',
  }),
  // Oscura, con la orilla clara para que se distinga sobre la tarjeta.
  netherite: pickaxe('241C20 3F3439 584A51 75666E A5949D DCCDD5', {
    3: '..mlmmllm.......',
    8: '............dl..',
    9: '............ml..',
    10: '............dl..',
  }),
};
