// i18n: archivo sin textos
// Los caballos, de lado: siete colores por cinco manchas. Dibujados aquí, con los colores del juego
// pero sin usar sus texturas. Mismo formato que ../objects.mjs.

import { art, over } from '../../../map/pixel-art.mjs';
import { LOOT_ICONS } from '../loot/icons.mjs';
import { ITEM_ICONS as POTION_ICONS } from '../potions/icons.mjs';
import { ITEM_ICONS } from '../villagers/icons.mjs';
import { OBJECTS } from '../objects.mjs';

/** k contorno, d sombra, b cuerpo, l luz, m crin y cola, n hocico, h casco, e ojo. */
const HORSE = [
  '.........kmk....',
  '.........mlbkk..',
  '........mmlbbbk.',
  '........mlbebbbk',
  '.......mmlbbbbnk',
  '.......mmlbkknnk',
  '.kkkkkkmmlbk.kk.',
  'kmllllllllbbk...',
  'mmlbbbbbbbbbk...',
  'mmbbbbbbbbbdk...',
  'mkbbbbbbbbbdk...',
  'mkbbddddddbdk...',
  '.kbdkkkkkkbdk...',
  '.kbdk....kbdk...',
  '.kbdk....kbdk...',
  '.khhk....khhk...',
];

/** Los colores, del contorno a la luz, y luego la crin y el hocico. */
const COLORS = {
  white: '4A4A4C B9B9BB DEDEDF F6F6F6 C9C9CB 98928F',
  creamy: '33200B 6E4817 976A36 BC8D4F 211009 3A1E10',
  chestnut: '371107 6B2A12 96441B C06929 E3BE8A 4A1B0E',
  brown: '1E0C04 431D09 63300F 82431F 1F0D07 260F07',
  black: '08080A 1C1E25 32353F 4C5160 17181E 101115',
  gray: '1F1F20 444445 646466 868688 4B4B4D 38383A',
  dark_brown: '0F0603 26140A 40251A 5A3728 170B06 1A0D07',
};

/** Las manchas encima del color. W blanco, w su sombra, O negro. */
const MARKS = {
  none: null,
  // Patas blancas y una raya en la cara.
  white: [
    '................',
    '................',
    '............W...',
    '.............W..',
    '.............W..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '..Ww......Ww....',
    '..Ww......Ww....',
    '................',
  ],
  // Manchas grandes en todo el cuerpo.
  white_field: [
    '................',
    '................',
    '............W...',
    '............WW..',
    '.............W..',
    '.........W......',
    '.........WW.....',
    '..WWW...WWW.....',
    '..WWWW..WWW.....',
    '...WWW...WW.....',
    '....WW..........',
    '......ww........',
    '..W.......W.....',
    '..Ww......Ww....',
    '..Ww......Ww....',
    '................',
  ],
  // Puntos blancos, sobre todo atrás.
  white_dots: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...W..W.........',
    '..W..W..W.......',
    '....W......W....',
    '..W...W..W......',
    '....W...........',
    '................',
    '................',
    '................',
    '................',
  ],
  // Puntos y patas oscuras.
  black_dots: [
    '................',
    '................',
    '................',
    '................',
    '..............O.',
    '.............OO.',
    '................',
    '...O...O........',
    '..O..O....O.....',
    '...O....O.......',
    '.....O.....O....',
    '...O....O.......',
    '..O.......O.....',
    '..OO......OO....',
    '..OO......OO....',
    '................',
  ],
};

function horse(color, mark) {
  const [k, d, b, l, m, n] = COLORS[color].split(' ').map((c) => `#${c}`);
  const base = art({ k, d, b, l, m, n, h: '#2A2422', e: '#0A0A0A' }, HORSE);
  // El blanco sobre blanco no se vería: lleva una sombra apenas más oscura.
  return MARKS[mark] ? over(base, { W: color === 'white' ? '#FFFFFF' : '#F4F2EE', w: '#CFCBC4', O: '#121214' }, MARKS[mark]) : base;
}

/** Color → mancha → su dibujo. */
export const HORSES = Object.fromEntries(Object.keys(COLORS).map((c) => [c, Object.fromEntries(Object.keys(MARKS).map((m) => [m, horse(c, m)]))]));

/** Un burro o una mula: orejas largas y patas más cortas. */
const LONG_EARS = [
  '.........kkk....',
  '.........mkmk...',
  '........kmlbkk..',
  '........mmlbbbk.',
  '........mlbebbbk',
  '.......mmlbbnnnk',
  '.......mmlbkknnk',
  '.kkkkkkmmlbk.kk.',
  'kmllllllllbbk...',
  'mmlbbbbbbbbbk...',
  'mkbbbbbbbbbdk...',
  'mkbbbbbbbbbdk...',
  '.kbbddddddbdk...',
  '.kbdkkkkkkbdk...',
  '.kbdk....kbdk...',
  '.khhk....khhk...',
];

const kin = (shape, colors, more = {}) => {
  const [k, d, b, l, m, n] = colors.split(' ').map((c) => `#${c}`);
  return art({ k, d, b, l, m, n, h: '#2A2422', e: '#0A0A0A', ...more }, shape);
};

const BONES = over(kin(HORSE, '2A2A28 8E8E86 C6C6BC E8E8DE A9A99F D8D8CC', { h: '#6A6A62' }), { K: '#3C3C38' }, [
  '................',
  '................',
  '................',
  '...........K....',
  '................',
  '................',
  '................',
  '................',
  '...K.K.K.K......',
  '...K.K.K.K......',
  '...K.K.K.K......',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

/** Los parientes (KIN de core/guides/horses/data.mjs). */
export const KIN_ICONS = {
  donkey: kin(LONG_EARS, '211A16 4F443C 75675B 95867A 3A302A D8CFC4'),
  mule: kin(LONG_EARS, '1A0F08 3A2214 5C3A24 7C5236 22140C B79C80'),
  skeleton: BONES,
  zombie: over(kin(HORSE, '14210F 2F4A26 4C7440 6C9A5A 23361C 3A5A30', { e: '#A01818' }), { R: '#7A2E2A' }, [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...RR...........',
    '....R...........',
    '........R.......',
    '................',
    '..........R.....',
    '................',
    '................',
    '................',
  ]),
};

/** La misma armadura con los colores de cada material: c lo claro, w brillo, C y P sombras. */
const armor = (colors) => {
  const [k, w, c, C, P] = colors.split(' ').map((x) => `#${x}`);
  return art({ k, w, c, C, P }, LOOT_ICONS.diamond_horse_armor);
};

export const ARMOR_ICONS = {
  leather: armor('2E170A D08A56 A8623A 844A2A 63361E'),
  copper: armor('54220F FFC4A6 E6875B C8663E 9C4627'),
  iron: armor('38383E FFFFFF D0D0D7 A8A8B1 80808A'),
  gold: armor('643E08 FFFBC0 FDD03A E5A620 BC7814'),
  diamond: armor('0B4A47 F0FFFD 4BE3D6 26B9AE 178E86'),
  netherite: armor('241C20 A5949D 75666E 584A51 3F3439'),
};

/** Lo que come (FOODS), y la silla. */
export const FOOD_ICONS = {
  golden_carrot: ITEM_ICONS().golden_carrot,
  golden_apple: OBJECTS.golden_apple,
  enchanted_golden_apple: OBJECTS.enchanted_golden_apple,
  hay: OBJECTS.hay,
  apple: OBJECTS.apple,
  carrot: ITEM_ICONS().carrot,
  wheat: ITEM_ICONS().wheat,
  sugar: POTION_ICONS.sugar,
};
export const SADDLE_ICON = LOOT_ICONS.saddle;

/** El ícono de la guía: en su encabezado, en Inicio y en la Guía. */
export const GUIDE_ICON = HORSES.chestnut.white;
