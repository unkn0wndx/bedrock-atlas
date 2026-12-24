// Íconos de estructuras en pixel art, dibujados aquí (no son texturas del juego
// ni de otros mapas). Cada estructura es una sola figura grande sobre una placa de su
// color: de lejos se reconoce por el color y de cerca por la silueta.
//
// Cada dibujo es una fila de texto por renglón, una letra por pixel. Cada letra es un
// color de PALETTE y el punto (.) es transparente.
//
// Reglas para dibujar una estructura nueva (FIGURES):
// - 14×14, sin contorno: se agrega solo y queda un ícono de 16×16.
// - Un solo objeto que llene el cuadro, con luz desde arriba a la izquierda. Nada de
//   escenas ni de detalles de 1 pixel: en el mapa mide 28 px.
// - La placa no repite el color de otra estructura y contrasta con la figura.
// - Usa solo letras de PALETTE; la prueba pixel-icons.test.mjs lo revisa.

export const ICON_GRID = 16;
/** Lado del dibujo de una estructura, sin su contorno. */
export const FIGURE_GRID = 14;

/** Paleta común de todos los íconos. Se lee bien sobre el mapa oscuro y dentro de los pines. */
export const PALETTE = {
  k: '#15131A', // contorno
  d: '#34343C', // gris muy oscuro: piedra negra, rejas
  g: '#5C5C66', // gris oscuro
  s: '#8E8E98', // piedra
  l: '#C4C4CC', // gris claro
  w: '#F2F5F7', // blanco: nieve, calcita
  n: '#4A2E1A', // madera oscura
  b: '#7A5230', // madera
  o: '#B0824A', // madera clara
  t: '#D9B277', // tablones claros
  u: '#B39650', // arenisca en sombra
  Y: '#DCC47C', // arenisca
  y: '#F3E5AC', // arenisca clara, piedra del End
  O: '#E57F2C', // naranja: terracota, cobre, lava
  r: '#C8392F', // rojo
  R: '#6A1D24', // rojo oscuro: ladrillo del Nether
  m: '#96323A', // ladrillo del Nether claro
  G: '#FFD23A', // oro, fuego
  e: '#2E5A25', // verde oscuro
  v: '#4E8C35', // verde: musgo, pasto
  V: '#8CC84C', // verde claro
  p: '#24675F', // prismarina oscura
  P: '#4FAE9C', // prismarina
  c: '#52E3DC', // cian brillante: sculk, faroles marinos
  a: '#2448A0', // agua profunda
  A: '#4384E6', // agua
  i: '#A9D0F2', // hielo, vidrio, burbujas
  q: '#2B1D47', // obsidiana
  Q: '#4D357A', // obsidiana con luz
  x: '#9C5CF2', // morado: obsidiana llorona, amatista
  X: '#D6ADFF', // morado claro
  z: '#B88CD4', // purpur
  Z: '#7F5B9C', // purpur en sombra
  f: '#F0A894', // piel de piglin
  F: '#C6705F', // piel de piglin en sombra
};

/**
 * La figura de cada tipo y el color de su placa.
 * @type {Record<string, { plate: string, rows: string[] }>}
 */
export const FIGURES = {
  // Casa de paredes claras con techo de madera, ventana y puerta.
  village: {
    plate: '#4F8A3C',
    rows: [
      '......oo......',
      '.....obbn.....',
      '....obbbbn....',
      '...obbbbbbn...',
      '..obbbbbbbbn..',
      '.obbbbbbbbbbn.',
      'obbbbbbbbbbbbn',
      'nnyyyyyyyyyynn',
      '..yyyyyyyyyY..',
      '..yAAyyynnnY..',
      '..yAAyyynbnY..',
      '..yyyyyynbnY..',
      '..yyyyyynbnY..',
      '..YYYYYYnbnY..',
    ],
  },
  // Pirámide de arenisca: un lado al sol y otro en sombra.
  desert_pyramid: {
    plate: '#A8521F',
    rows: [
      '......yu......',
      '......yu......',
      '.....yyuu.....',
      '.....yyuu.....',
      '....yyyuuu....',
      '....yyyuuu....',
      '...yyyyuuuu...',
      '...yyyyuuuu...',
      '..yyyyyuuuuu..',
      '..yyyyyuuuuu..',
      '.yyyykkkkuuuu.',
      '.yyyykkkkuuuu.',
      'yyyyykkkkuuuuu',
      'yyyyykkkkuuuuu',
    ],
  },
  // Templo escalonado de piedra con musgo en cada piso.
  jungle_pyramid: {
    plate: '#1F4A20',
    rows: [
      '.....VVVV.....',
      '.....slsg.....',
      '.....skkg.....',
      '...VVVkkVVV...',
      '...slskkslg...',
      '...lsslsssg...',
      '.VVVVVVVVVVVV.',
      '.slsslsvslssg.',
      '.sslsvvsslssg.',
      '.lssskkkksslg.',
      'VVVVVkkkkVVVVV',
      'slssskkkkslssg',
      'sslsskkkksslsg',
      'gsssgkkkkgsssg',
    ],
  },
  // Sombrero de bruja con hebilla de oro.
  swamp_hut: {
    plate: '#7C8F3A',
    rows: [
      '........xx....',
      '.......xQQQ...',
      '......xQQq....',
      '.....xQQQq....',
      '.....xQQQQq...',
      '....xQQQQQq...',
      '....xQQQQQq...',
      '...xQQQQQQQq..',
      '...eeGGGeeee..',
      '...eeGeGeeee..',
      '...eeGGGeeee..',
      '.xQQQQQQQQQQq.',
      'xQQQQQQQQQQQQq',
      '.qqqqqqqqqqqq.',
    ],
  },
  // Domo de bloques de nieve con la entrada oscura.
  igloo: {
    plate: '#3A7CC6',
    rows: [
      '..............',
      '....wwwwww....',
      '..wwwwwwwwwi..',
      '.wwwwiwwwwiwi.',
      '.wwwwiwwwwiwi.',
      'wiiiiiiiiiiiii',
      'wwwiwwwwwiwwwi',
      'wwwiwwwwwiwwwi',
      'iiiiikkkkiiiii',
      'wwwwkkkkkkwwwi',
      'wwwwkkkkkkwwwi',
      'iiiikkkkkkiiii',
      'wwwwkkkkkkwwwi',
      'wwwwkkkkkkwwwi',
    ],
  },
  // Un ojo rojo con espinas naranjas, sobre prismarina.
  monument: {
    plate: '#123E54',
    rows: [
      'O.....OO.....O',
      '.O....OO....O.',
      '..PPPPPPPPPP..',
      '..PPPPPPPPPp..',
      '..PPwwwwwwPp..',
      '..PwwwrrwwwP..',
      'OOPwwrkkrwwpOO',
      'OOPwwrkkrwwpOO',
      '..PwwwrrwwwP..',
      '..PPwwwwwwPp..',
      '..PPPPPPPPpp..',
      '..Pppppppppp..',
      '.O....OO....O.',
      'O.....OO.....O',
    ],
  },
  // Dos columnas de piedra, una rota, sobre arena.
  ocean_ruin: {
    plate: '#17868A',
    rows: [
      '.wwwwl........',
      '.wllls........',
      '..wls.........',
      '..wls.........',
      '..wls.........',
      '..wls.........',
      '..wls....w....',
      '..wls....w.s..',
      '..wls....wls..',
      '..wls....wls..',
      '..wls....wls..',
      '.wwwwl..wwwwl.',
      '.wllls..wllls.',
      'YYyyYYYYyyYYYY',
    ],
  },
  // Ancla.
  shipwreck: {
    plate: '#2A5FB4',
    rows: [
      '.....wwww.....',
      '.....w..l.....',
      '.....wlll.....',
      '......wl......',
      '..wwwwwlllll..',
      '..llllwlssss..',
      '......wl......',
      '......wl......',
      'w.....wl.....l',
      'ww....wl....ll',
      'wwl...wl...lll',
      '.wwll.wl.llls.',
      '..wwwwwlllss..',
      '....wwllss....',
    ],
  },
  // Marco de obsidiana con la esquina rota y el portal encendido.
  ruined_portal: {
    plate: '#2B1D47',
    rows: [
      'QQQQQQQQQQ....',
      'QqqXqqqqqQ.QQ.',
      'QqqqqqqqqQ.QqQ',
      'QqqxxXXxxx..qQ',
      'QqqxXXxxxXxqqQ',
      'QqXxXxxXxxxqqQ',
      'QqqxxxXXxxxqXQ',
      'QqqXxxXxxXxqqQ',
      'QqqxXxxxXXxqqQ',
      'QXqxxXXXXxxqqQ',
      'QqqxxxxxxxxqqQ',
      'QqqqqqqqqqqqqQ',
      'QqqXqqqqqXqqqQ',
      'QQQQQQQQQQQQQQ',
    ],
  },
  // El mismo portal, sobre lava.
  ruined_portal_nether: {
    plate: '#6A1D24',
    rows: [
      'QQQQQQQQQQ....',
      'QqqXqqqqqQ.QQ.',
      'QqqqqqqqqQ.QqQ',
      'QqqxxXXxxx..qQ',
      'QqqxXXxxxXxqqQ',
      'QqXxXxxXxxxqqQ',
      'QqqxxxXXxxxqXQ',
      'QqqXxxXxxXxqqQ',
      'QqqxXxxxXXxqqQ',
      'QXqxxXXXXxxqqQ',
      'QqqxxxxxxxxqqQ',
      'QqqqqqqqqqqqqQ',
      'rOrrOGOrrOrrOr',
      'OGOOGGOOGOOGOO',
    ],
  },
  // Cara gris de ceño fruncido.
  pillager_outpost: {
    plate: '#B23A30',
    rows: [
      '..ssssssssss..',
      '..ssssssssss..',
      '..ssssssssss..',
      '..kkksssskkk..',
      '..sskkkkkkss..',
      '..swesllsews..',
      '..swesllsews..',
      '..sssllllsss..',
      '..sssllllsss..',
      '..sssllllssg..',
      '..gsslllgssg..',
      '..skkkkkkksg..',
      '..sssssssssg..',
      '..gggggggggg..',
    ],
  },
  // Casa grande de madera oscura con las ventanas encendidas.
  mansion: {
    plate: '#9A7B52',
    rows: [
      '....nnnnnn....',
      '...nnnnnnnn...',
      '.nnnnnnnnnnnn.',
      'nnnnnnnnnnnnnn',
      'dddddddddddddd',
      '.bbbbbbbbbbbb.',
      '.bGGbbGGbbGGb.',
      '.bGGbbGGbbGGb.',
      '.bbbbbbbbbbbb.',
      '.llllllllllll.',
      '.bGGbbnnbbGGb.',
      '.bGGbnnnnbGGb.',
      '.bbbbnnnnbbbb.',
      '.ssssnnnnssss.',
    ],
  },
  // Generador de desafío: esquinas de cobre y una llama al centro.
  trial_chambers: {
    plate: '#23262E',
    rows: [
      'OOOggggggggOOO',
      'OtOddddddddOtO',
      'OOOddddddddOOO',
      'gddddddGdddddg',
      'gdddddGGdddddg',
      'gddddOGGOddddg',
      'gdddOGGGGOdddg',
      'gdddOGyyGOdddg',
      'gdddOGyyGOdddg',
      'gddddOGGOddddg',
      'gddddddddddddg',
      'OOOddddddddOOO',
      'OtOddddddddOtO',
      'OOOggggggggOOO',
    ],
  },
  // Farol de almas, con su luz cian.
  ancient_city: {
    plate: '#0A2730',
    rows: [
      '.....ssss.....',
      '.....s..s.....',
      '.....ssss.....',
      '...ssssssss...',
      '..ssssssssss..',
      '..gccccccccg..',
      '..gcwwccccPg..',
      '..gcwcccccPg..',
      '..gccccccccg..',
      '..gcccccccPg..',
      '..gcccccPPPg..',
      '..ssssssssss..',
      '...gggggggg...',
      '..............',
    ],
  },
  // Vasija de terracota con una franja pintada.
  trail_ruins: {
    plate: '#5B6069',
    rows: [
      '....OOOOOO....',
      '....ObbbbO....',
      '.....OOOb.....',
      '....OOOOOb....',
      '..OOOOOOOOOb..',
      '.OOOOOOOOOOOb.',
      '.yOOyyOOyyOOb.',
      '.OyyOOyyOOyyb.',
      '.OOOOOOOOOOOb.',
      '.OOOOOOOOOOOb.',
      '..OOOOOOOOOb..',
      '...OOOOOOOb...',
      '....OOOOOb....',
      '....bbbbbb....',
    ],
  },
  // Cofre con cerrojo de oro.
  buried_treasure: {
    plate: '#EBD07A',
    rows: [
      '..............',
      '..............',
      '..tttttttttt..',
      '.toooooooooob.',
      '.toooooooooob.',
      '.tooookkoooob.',
      '.nnnnkGGknnnn.',
      '.tooookGoooob.',
      '.toooooooooob.',
      '.toooooooooob.',
      '.toooooooooob.',
      '.nnnnnnnnnnnn.',
      '..............',
      '..............',
    ],
  },
  // Rieles con sus durmientes.
  mineshaft: {
    plate: '#3A302A',
    rows: [
      '...wl....wl...',
      'tttwlttttwlttt',
      'bbblsbbbblsbbb',
      '...wl....wl...',
      'tttwlttttwlttt',
      'bbblsbbbblsbbb',
      '...wl....wl...',
      '...wl....wl...',
      'tttwlttttwlttt',
      'bbblsbbbblsbbb',
      '...wl....wl...',
      'tttwlttttwlttt',
      'bbblsbbbblsbbb',
      '...wl....wl...',
    ],
  },
  // Jaula de un generador de monstruos con una llama, sobre piedra con musgo.
  dungeon: {
    plate: '#3F5A36',
    rows: [
      'gggggggggggggg',
      'gkkgkkggkkgkkg',
      'gkkgkkggkkgkkg',
      'gggggggggggggg',
      'gkkgkkOOkkgkkg',
      'gkkgkOGGOkgkkg',
      'ggggkOGGOkgggg',
      'gkkgkOGGOkgkkg',
      'gkkgkkOOkkgkkg',
      'gggggggggggggg',
      'gkkgkkggkkgkkg',
      'gkkgkkggkkgkkg',
      'gggggggggggggg',
      'vsvvsvssvvsvsv',
    ],
  },
  // Pozo de arenisca con techo y agua.
  desert_well: {
    plate: '#7A4A2C',
    rows: [
      'yyyyyyyyyyyyyy',
      'yYYYYYYYYYYYYu',
      'uuuuuuuuuuuuuu',
      '..yY......Yu..',
      '..yY......Yu..',
      '..yY......Yu..',
      '..yY......Yu..',
      'yyyyyyyyyyyyyy',
      'yYYAiAAAAAAYYu',
      'yYYAAAAAAAAYYu',
      'yYYaaaaaaaaYYu',
      'yYYYYYYYYYYYYu',
      'yYYYYYYYYYYYYu',
      'uuuuuuuuuuuuuu',
    ],
  },
  // Tienda de campaña con una fogata.
  abandoned_camp: {
    plate: '#2F6A4A',
    rows: [
      '......nn......',
      '.....OOOO.....',
      '.....OOOO.....',
      '....OOOOOO....',
      '....OOkkOO....',
      '...OOOkkOOO...',
      '...OOOkkOOO...',
      '..OOOkkkkOOO..',
      '..OOOkkkkOOO..',
      '.OOOkkkkkkOOO.',
      '.OOOkkkkkkOOO.',
      'OOOkkkGGkkkOOO',
      'OOOkkOGGOkkOOO',
      'bbbbbbbbbbbbbb',
    ],
  },
  // Cristales de amatista sobre calcita.
  amethyst_geode: {
    plate: '#2A2036',
    rows: [
      '......XX......',
      '.....XXxx.....',
      '.....XXxx...X.',
      '..X..XXxx..XXx',
      '.XXx.XXxx..XXx',
      '.XXx.XXxx.XXxx',
      '.XXxxXXxx.XXx.',
      '..XXxXXxxXXxx.',
      'X.XXxXXxxXXx.X',
      'XXXXxXXxxXXxXx',
      '.XXxxXXxxXxXxx',
      '..xxxxxxxxxxx.',
      'wwwwwwwwwwwwww',
      'ggggggggggggss',
    ],
  },
  // Charco de lava visto desde arriba, con borde de piedra.
  lavalake: {
    plate: '#3A3A42',
    rows: [
      '...ssssssss...',
      '.ssOOOOOOOOss.',
      '.sOOOGGGOOOOs.',
      'sOOGGGyGGOOOOs',
      'sOOOGGGOOOOOOs',
      'sOOOOOOOOrrOOs',
      'sOrrOOOOOOrrOs',
      'sOOrrrOOOOOOOs',
      'sOOOOOOOGGGOOs',
      'sOOOOOOGGyGGOs',
      'sOOGOOOOGGGOOs',
      '.sOGGOOOOOOOs.',
      '.ssOOOOOOOOss.',
      '...ssssssss...',
    ],
  },
  // Corte del terreno: pasto, tierra y piedra con una grieta y lava al fondo.
  ravine: {
    plate: '#5C5C66',
    rows: [
      'VVVVVkkkkVVVVV',
      'vvvvvkkkkvvvvv',
      'bbbbbkkkkbbbbb',
      'bbbbbbkkkkbbbb',
      'sssssskkkkssss',
      'ssssssskkkssss',
      'sssssskkksssss',
      'ssssskkkssssss',
      'ssssskkkssssss',
      'sssssskkksssss',
      'gssssskkkssssg',
      'gggggggOOggggg',
      'ggggggOGOggggg',
      'ggggggOOOggggg',
    ],
  },
  // Muralla de ladrillo del Nether con almenas y fuego en el arco.
  fortress: {
    plate: '#E5832F',
    rows: [
      'mmm..mmmm..mmm',
      'mmm..mmmm..mmm',
      'mmmmmmmmmmmmmm',
      'RRRRRRRRRRRRRR',
      'mmRmmmmRmmmmRm',
      'RRRRRRRRRRRRRR',
      'mmmmRkkkkRmmmm',
      'RRRRkkkkkkRRRR',
      'mmRmkkkkkkmRmm',
      'RRRRkkkkkkRRRR',
      'mmmmkkOOkkmmmm',
      'RRRRkOGGOkRRRR',
      'mmRmkOGGOkmRmm',
      'RRRROOGGOORRRR',
    ],
  },
  // Cara de piglin con casco de oro.
  bastion_remnant: {
    plate: '#2F2A38',
    rows: [
      '..............',
      '..GGGGGGGGGu..',
      '..GGGGGGGGGu..',
      'ffffffffffffff',
      'fFfffffffffFFf',
      'FFfwkffffkwfFF',
      'FFfwkffffkwfFF',
      'FFfffFFFFfffFF',
      'F.ffFnFFnFff.F',
      '..fwFFFFFFwf..',
      '..fwffffffwf..',
      '..ffnnnnnnff..',
      '..FFFFFFFFFF..',
      '..............',
    ],
  },
  // Torre de purpur sobre piedra del End.
  end_city: {
    plate: '#1E1530',
    rows: [
      '.......w......',
      'zzzzzzzzzzzzzz',
      'zXzzXXzzXXzzXZ',
      'zqqzzqqqqzzqqZ',
      'ZZZZZZZZZZZZZZ',
      '...zzzzzzzZ...',
      '...zzzqqzzZ...',
      '...zzzzzzzZ...',
      '.zzzzzzzzzzzZ.',
      '.zqqzzqqzzqqZ.',
      '.ZZZZZZZZZZZZ.',
      '...zzzzzzzZ...',
      '...zzzqqzzZ...',
      'yyyyyyyyyyyyyy',
    ],
  },
  // Bloque de roca madre con el vacío y estrellas.
  end_gateway: {
    plate: '#3A2A5C',
    rows: [
      'gdggdgdggdggdg',
      'dggdggdgdggdgd',
      'gdkkkkkkkkkkgd',
      'dgkckkkkkkxkdg',
      'ggkkkkwkkkkkgd',
      'dgkkxkkkkkckdg',
      'gdkkkkkcckkkgd',
      'dgkckkkcckkkdg',
      'ggkkkkkkkkwkgd',
      'gdkkkxkkkkkkdg',
      'dgkwkkkkxkkkgd',
      'gdkkkkkkkkkkdg',
      'dggdggdgdggdgd',
      'gdggdgdggdggdg',
    ],
  },
  // Ojo de ender.
  stronghold: {
    plate: '#3B2A66',
    rows: [
      '....eevvvv....',
      '..evVVVVVvve..',
      '.evVVVVVVVvve.',
      '.vVVwVVVVVVvv.',
      'evVVVVkkVVVVve',
      'vVVVVkppkVVVVv',
      'vVVVVkcpkVVVvv',
      'vVVVVkcpkVVVvv',
      'vVVVVkppkVVVve',
      'evVVVVkkVVVvve',
      '.vvVVVVVVVvve.',
      '.evvVVVVVvvve.',
      '..evvvvvvvee..',
      '....eeeeee....',
    ],
  },
};

/** Para un tipo nuevo del motor que todavía no tiene dibujo: un "?" sobre gris. */
export const GENERIC_FIGURE = {
  plate: '#565C61',
  rows: [
    '..............',
    '....wwwwww....',
    '...wwwwwwww...',
    '...www..www...',
    '...www..www...',
    '........www...',
    '.......www....',
    '......www.....',
    '.....www......',
    '.....www......',
    '..............',
    '.....www......',
    '.....www......',
    '..............',
  ],
};

/** Figura y placa de un tipo; uno sin dibujo usa la genérica. */
export function figureFor(type) {
  return FIGURES[type] ?? GENERIC_FIGURE;
}

/** ¿La figura pinta este pixel? Fuera del dibujo, no. */
const inked = (rows, x, y) => (rows[y]?.[x] ?? '.') !== '.';

/** Los pixeles vacíos que tocan la figura por un lado, en la cuadrícula de 16×16. */
function outlineRows(rows) {
  return Array.from({ length: ICON_GRID }, (_, j) =>
    Array.from({ length: ICON_GRID }, (_, i) => {
      const x = i - 1;
      const y = j - 1;
      if (inked(rows, x, y)) return '.';
      return inked(rows, x - 1, y) || inked(rows, x + 1, y) || inked(rows, x, y - 1) || inked(rows, x, y + 1) ? 'k' : '.';
    }).join(''),
  );
}

/** La figura centrada en la cuadrícula de 16×16. */
const centered = (rows) => ['.'.repeat(ICON_GRID), ...rows.map((r) => `.${r}.`), '.'.repeat(ICON_GRID)];

/** La figura con su contorno, sin placa. */
function outlined(rows) {
  const line = outlineRows(rows);
  return centered(rows).map((r, y) => [...r].map((ch, x) => (ch === '.' ? line[y][x] : ch)).join(''));
}

/**
 * Íconos sueltos de 16×16, sin placa: los usan las guías, que tienen su propio cuadro.
 * @type {Record<string, string[]>}
 */
export const PIXEL_ICONS = Object.fromEntries(Object.entries(FIGURES).map(([type, f]) => [type, outlined(f.rows)]));
export const GENERIC_PIXEL_ICON = outlined(GENERIC_FIGURE.rows);

/** Íconos de capas que no son estructuras (filtros del mapa): 16×16 y con su contorno en "k", sin placa. */
export const LAYER_PIXEL_ICONS = {
  // Relieve: montaña nevada con una ladera al sol, otra en sombra y agua al pie.
  terrain: [
    '................',
    '................',
    '.......kk.......',
    '......kwwk......',
    '.....kwwlk......',
    '.....kwllgk.....',
    '....klssggk.kk..',
    '...klsssggkkvvk.',
    '...kssssgggvvek.',
    '..kvsssgggveeeek',
    '.kvvvssggveeeeek',
    '.kVvvvvveeeeeeek',
    'kAAAAAAAAaaaaaak',
    'kAAAAAaaaaaaaaak',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
  // Slime: cubo verde con brillo arriba a la izquierda, ojos y boca.
  slime_chunks: [
    '................',
    '................',
    '..kkkkkkkkkkkk..',
    '.kVVVVVVVVVVVVk.',
    '.kVwVVVVVVVVVvk.',
    '.kVVVVVVVVVVVvk.',
    '.kVVkkVVVVkkVvk.',
    '.kVVkkVVVVkkVvk.',
    '.kVVVVVVVVVVVvk.',
    '.kVVVVVkkkVVVvk.',
    '.kVVVVVVVVVVVvk.',
    '.kvvvvvvvvvvvvk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................',
  ],
};

/**
 * Corridas horizontales de pixeles del mismo color.
 * @param {string[]} rows
 * @returns {{ x: number, y: number, w: number, key: string }[]}
 */
export function iconRuns(rows) {
  const runs = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === key) w++;
      if (key !== '.') runs.push({ x, y, w, key });
      x += w;
    }
  });
  return runs;
}

const layerCache = new Map();
const plateCache = new Map();

/** Qué tanto se nota el contorno sobre la placa. */
export const SHADE_OPACITY = 0.55;

/**
 * El ícono de una estructura con su placa: el color del fondo, el contorno (translúcido, para
 * que se tiña de la placa) y la figura, los dos en filas de 16×16. Lo usan el mapa, las listas y
 * el lienzo, así que en todos lados se ve igual.
 * @param {string} type
 * @returns {{ plate: string, shade: string[], figure: string[] }}
 */
export function plateIcon(type) {
  const figure = figureFor(type);
  let icon = plateCache.get(figure);
  if (!icon) {
    icon = { plate: figure.plate, shade: outlineRows(figure.rows), figure: centered(figure.rows) };
    plateCache.set(figure, icon);
  }
  return icon;
}

/**
 * Un trazo SVG por color (así cada ícono tiene pocos nodos en el DOM).
 * @param {string[]} rows
 * @returns {{ key: string, color: string, d: string }[]}
 */
export function rowLayers(rows) {
  let layers = layerCache.get(rows);
  if (!layers) {
    const byKey = new Map();
    for (const r of iconRuns(rows)) {
      byKey.set(r.key, `${byKey.get(r.key) ?? ''}M${r.x} ${r.y}h${r.w}v1h-${r.w}z`);
    }
    layers = [...byKey].map(([key, d]) => ({ key, color: PALETTE[key], d }));
    layerCache.set(rows, layers);
  }
  return layers;
}
