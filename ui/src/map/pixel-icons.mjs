// Íconos de estructuras en pixel art, dibujados aquí (no son texturas del juego
// ni de otros mapas). Cada ícono es una cuadrícula de 16×16: una fila de texto por
// renglón, una letra por pixel. Cada letra es un color de PALETTE y el punto (.)
// es transparente.
//
// Reglas para dibujar uno nuevo:
// - Contorno con "k" y luz desde arriba a la izquierda (lado derecho más oscuro).
// - Que se reconozca por la silueta y los colores de su material (arenisca,
//   prismarina, purpur, piedra negra con oro...), no por detalles de 1 pixel.
// - Usa solo letras de PALETTE; la prueba pixel-icons.test.mjs lo revisa.

export const ICON_GRID = 16;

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
};

/** @type {Record<string, string[]>} */
export const PIXEL_ICONS = {
  // Casa de tablones con techo de madera, ventanas y base de piedra.
  village: [
    '................',
    '.......kk.......',
    '......kobk......',
    '.....kobbbk.....',
    '....kobnbbnk....',
    '...kobbbbbbbk...',
    '..kobnbbnbbnbk..',
    '.kobbbbbbbbbbbk.',
    'knnnnnnnnnnnnnnk',
    '.knttttttttttnk.',
    '.kntiitbbtiitnk.',
    '.kntiitbbtiitnk.',
    '.knttttbbttttnk.',
    '.knttttbGttttnk.',
    '.kgsgssbbssgsgk.',
    '.kkkkkkkkkkkkkk.',
  ],
  // Pirámide escalonada de arenisca con franjas de terracota.
  desert_pyramid: [
    '................',
    '.......kk.......',
    '......kyYk......',
    '......kyYk......',
    '.....kyyYYk.....',
    '.....kOOOOk.....',
    '....kyyyYYYk....',
    '....kyyyYYYk....',
    '...kyyyyYYYYk...',
    '...kOOAOOAOOk...',
    '..kyyyyyYYYYYk..',
    '..kyyyyyYYYYYk..',
    '.kyyyyykkYYYYYk.',
    '.kyyyyykkYYYYYk.',
    'kyyyyyykkYYYYYYk',
    'kkkkkkkkkkkkkkkk',
  ],
  // Templo escalonado de piedra con musgo y enredaderas.
  jungle_pyramid: [
    '................',
    '................',
    '.....kkkkkk.....',
    '.....kVVvVk.....',
    '.....kskksk.....',
    '...kkkskkskkk...',
    '...kVvVvVVvVk...',
    '...ksgsvssgsk...',
    '.kkkssvsssgskkk.',
    '.kVvVVvVvVVvVvk.',
    '.ksgsvskksgsvsk.',
    '.ksgssskksssgsk.',
    '.kssgsskkssgssk.',
    '.kgsssskkssssgk.',
    '.ksssgskksgsssk.',
    '.kkkkkkkkkkkkkk.',
  ],
  // Cabaña oscura sobre pilotes en agua de pantano, con ventana morada.
  swamp_hut: [
    '................',
    '................',
    '...kkkkkkkkkk...',
    '..knnnnnnnnnnk..',
    '.knbnbnbnbnbnbk.',
    'kkkkkkkkkkkkkkkk',
    '.kbbbbkXXkbbbbk.',
    '.kbnbbkxxkbbnbk.',
    '.kbbbbkkkkbbbbk.',
    '.knnnnnnnnnnnnk.',
    '.kkkkkkkkkkkkkk.',
    '...kb......kb...',
    '...kb......kb...',
    'pPpkbpPppPpkbpPp',
    'ppPppvVppPppPppp',
    'pppppppppppppppp',
  ],
  // Domo de nieve con la entrada oscura.
  igloo: [
    '................',
    '................',
    '................',
    '................',
    '......kkkk......',
    '....kkwwwwkk....',
    '...kwwwwwwwik...',
    '...kiwwwiwwik...',
    '..kwwwwwwwwiik..',
    '..kwwwwwwwwwik..',
    '.kwiwwwkkwwiwik.',
    '.kwwwwkkkkwwwik.',
    '.kwwwwkkkkwwiik.',
    '.kiwwwkkkkwwwik.',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
  // Templo de prismarina con torres a los lados y faroles marinos.
  monument: [
    '..i.............',
    '.i.i............',
    '..i.............',
    '......kkkk......',
    '......kwwk......',
    'kkk.kkkPpkkk.kkk',
    'kwk.kPPPPPpk.kwk',
    'kPk.kPPPPPpk.kPk',
    'kPk.kppppppk.kPk',
    'kPkkPPPPPPppkkPk',
    'kPPPPPPPPPPPPPpk',
    'kPPPPPPppPPPPPpk',
    'kPwPPPPppPPPPwpk',
    'kpPPPPPppPPPPppk',
    'kkkkkkkkkkkkkkkk',
    '................',
  ],
  // Arco roto de ladrillos de piedra con algas, arena y burbujas.
  ocean_ruin: [
    '................',
    '...........i....',
    '..kkkk....i.i...',
    '..kslskk...i....',
    '..ksgslsk..kkk..',
    '.kslsgslskkslsk.',
    '.kggggggggggggk.',
    '.kslsk....kslsk.',
    '.ksgk......kgsk.',
    '.kslk......ksgk.',
    '.ksgk......kslk.',
    '.kslk..v...ksgk.',
    '.ksgkv.Vv..kslkv',
    'YkslkVvYVYYksgkV',
    'yYYYYYYYYYYYYYYy',
    '................',
  ],
  // Casco de madera hundido a medias, con el mástil y una vela rota.
  shipwreck: [
    '................',
    '.......k........',
    '......kbk.......',
    '......kbkk......',
    '......kbkwk.....',
    '......kbklwk....',
    '......kbkwwlk...',
    '......kbkwlwk...',
    '......kbkkwk....',
    'kk....kbk.kk....',
    'kokkkkkkkkkkkkkk',
    '.kotototototook.',
    'AAkbbbbbbbbbbkAA',
    'aAAknnnnnnnnkAAa',
    'aaAAkkkkkkkkAAaa',
    'aaaaaAAaaaaAaaaa',
  ],
  // Marco de bloques de obsidiana con la esquina rota y obsidiana llorona, sobre piedra y pasto.
  ruined_portal: [
    '..kkkkkkkk......',
    '.kQQXxQQQQk.....',
    '.kQqxqQqQqk.kk..',
    '.kQQkkkkkk.kQQk.',
    '.kQqk......kQqk.',
    '.kQQk......kQQk.',
    '.kQqk......kQqk.',
    '.kXxk......kQQk.',
    '.kxqk......kQqk.',
    '.kQQk......kXxk.',
    '.kQqkkkkkkkkxqk.',
    '.kQQQQXxQQQQQQk.',
    '.kQqQqxqQqQqQqk.',
    '.kvVvsrGGsvVvsk.',
    '.ksbsgsrssbsgsk.',
    '..kkkkkkkkkkkk..',
  ],
  // El mismo marco, pero sobre netherrack y lava.
  ruined_portal_nether: [
    '..kkkkkkkk......',
    '.kQQXxQQQQk.....',
    '.kQqxqQqQqk.kk..',
    '.kQQkkkkkk.kQQk.',
    '.kQqk......kQqk.',
    '.kQQk......kQQk.',
    '.kQqk......kQqk.',
    '.kXxk......kQQk.',
    '.kxqk......kQqk.',
    '.kQQk......kXxk.',
    '.kQqkkkkkkkkxqk.',
    '.kQQQQXxQQQQQQk.',
    '.kQqQqxqQqQqQqk.',
    '.krRrOGrRrrOrRk.',
    '.kRrRrOrRrRrRrk.',
    '..kkkkkkkkkkkk..',
  ],
  // Torre de madera oscura con techo y un estandarte blanco.
  pillager_outpost: [
    '................',
    '..kkkkkkkkkkkk..',
    '.knnnnnnnnnnnnk.',
    'kkkkkkkkkkkkkkkk',
    '.kbbbkbbbbkbbbk.',
    '.kbbbkddddkbbbk.',
    '.kbbbkbbbbkbbbk.',
    'kkkkkkkkkkkkkkkk',
    '...kbnbnbk.kwwk.',
    '...kbnbnbk.kggk.',
    '...kbnbnbk.kwwk.',
    '...kbnbnbk.kddk.',
    '...kbnbnbk.kwwk.',
    '...kbnbnbk..kk..',
    '..ksgssgssk.....',
    '..kkkkkkkkk.....',
  ],
  // Mansión ancha de madera oscura con muchas ventanas.
  mansion: [
    '................',
    '......kkkk......',
    '.....knnnnk.....',
    '..kkknnnnnnkkk..',
    '.knnnnnnnnnnnnk.',
    'kkkkkkkkkkkkkkkk',
    'kbilbilbbilbilbk',
    'kbilbilbbilbilbk',
    'kllllllllllllllk',
    'kbilbbbnnbbbilbk',
    'kbilbbbnnbbbilbk',
    'kbbbbbbnnbbbbbbk',
    'kssgssgnnsgssgsk',
    'kkkkkkkkkkkkkkkk',
    '................',
    '................',
  ],
  // Generador de desafío: bloque de toba con esquinas de cobre y el centro encendido tras las rejas.
  trial_chambers: [
    '................',
    '.kkkkkkkkkkkkkk.',
    '.ktOssssssssOOk.',
    '.kOOggggggggOPk.',
    '.ksgdgddddgdggk.',
    '.ksgdgdOOdgdggk.',
    '.ksgdgOGGOgdggk.',
    '.ksgdgGGGGgdggk.',
    '.ksgdgGGGGgdggk.',
    '.ksgdgOGGOgdggk.',
    '.ksgdgdOOdgdggk.',
    '.ksgdgddddgdggk.',
    '.kOOggggggggOOk.',
    '.kPOddddddddOPk.',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
  // Marco de pizarra profunda con cuernos y sculk que brilla en cian.
  ancient_city: [
    '................',
    'kk............kk',
    'ksk..........ksk',
    'kgsk........ksgk',
    '.kgskkkkkkkksgk.',
    '.kggsgsggsgsggk.',
    '.kgsggggggggsgk.',
    '.kgskkkkkkkkgsk.',
    '.kgsk......kgsk.',
    '.ksgk...c..ksgk.',
    '.kgsk......kgsk.',
    '.kgsk.c....kgsk.',
    'kkgskk....kkgskk',
    'kppcppppcppppcpk',
    'kpcppppcpppcpppk',
    'kkkkkkkkkkkkkkkk',
  ],
  // Vasija de terracota medio enterrada en grava.
  trail_ruins: [
    '................',
    '................',
    '.....kkkkkk.....',
    '.....kOOObk.....',
    '......kbbk......',
    '...kkkOOOOkkk...',
    '..kOOOOOOOOObk..',
    '..kOnnnnnnnnbk..',
    '..kOnttOOttnbk..',
    '..kOnOOttOOnbk..',
    '..kOnnnnnnnnbk..',
    '..kOOOOOOOOObk..',
    'sgskbOOOOObbksgs',
    'gsgskkkkkkkksgsg',
    'sgsbsgsgsbsgsgsb',
    '................',
  ],
  // Cofre con cerrojo de oro, medio enterrado en arena.
  buried_treasure: [
    '................',
    '................',
    '................',
    '.kkkkkkkkkkkkkk.',
    '.kttttttttttttk.',
    '.kooooooooooobk.',
    '.kbbbbbkkbbbbbk.',
    '.kbbbbkGGkbbbbk.',
    '.kooookGGkooobk.',
    '.kooooooooooobk.',
    '.kooooooooooobk.',
    'YYkoooooooooobkY',
    'yYYYYYYYYYYYYYYy',
    'yyYYyYYYYyYYYyYY',
    '................',
    '................',
  ],
  // Entrada de mina con vigas de madera, una vagoneta y rieles.
  mineshaft: [
    '................',
    '.kkkkkkkkkkkkkk.',
    '.ktttttttttttok.',
    '.kooooooooooobk.',
    '.kkkkkkkkkkkkkk.',
    '..kok......kok..',
    '..kokddddddkok..',
    '..kokddddddkok..',
    '..kokkkkkkkkok..',
    '..kokslllllkok..',
    '..koksssssskok..',
    '..kokgsssssgkok.',
    '..kokkkkkkkkok..',
    '..kokkddddkkok..',
    '.kbsbbsbbsbbsbk.',
    '.kkkkkkkkkkkkkk.',
  ],
  // Jaula de un generador de monstruos con una llama, sobre piedra con musgo.
  dungeon: [
    '................',
    '..kkkkkkkkkkkk..',
    '..kslsslsslslk..',
    '..ksdsdsdsdsdk..',
    '..klkkkkkkkksk..',
    '..ksdkdOGdkdsk..',
    '..ksdkOGGOkdsk..',
    '..klkkGGGGkksk..',
    '..ksdkOGGOkdsk..',
    '..ksdkdOOdkdsk..',
    '..kskkkkkkkksk..',
    '..kslsslsslslk..',
    '..kkkkkkkkkkkk..',
    '.kvsgsvgsvsgsvk.',
    '.ksgvsgsgvsgsgk.',
    '.kkkkkkkkkkkkkk.',
  ],
  // Pozo de arenisca con techo, pilares y agua.
  desert_well: [
    '................',
    '................',
    '..kkkkkkkkkkkk..',
    '..kyyyyyyyyyYk..',
    '..kYYYYYYYYYuk..',
    '..kkkkkkkkkkkk..',
    '...kyk....kYk...',
    '...kyk....kYk...',
    '...kyk....kYk...',
    '...kyk....kYk...',
    '.kkkykkkkkkYkkk.',
    '.kyyyAAAAAAAYYk.',
    '.kyyyyyyyyyYYYk.',
    '.kYYYYYYYYYYuuk.',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
  // Tienda de campaña y una fogata.
  abandoned_camp: [
    '................',
    '................',
    '.....kkk........',
    '.....ktk........',
    '....kttok.......',
    '....kttok.......',
    '...ktttook......',
    '...kttkook......',
    '..ktttkoook.....',
    '..kttkkkook...G.',
    '.ktttkkkoook.OG.',
    '.kttkkkkkook.OGO',
    'ktttkkkkkoookbnb',
    'kkkkkkkkkkkkkkkk',
    '................',
    '................',
  ],
  // Corte de una geoda: basalto, calcita, amatista y el hueco con cristales.
  amethyst_geode: [
    '................',
    '.....kkkkkk.....',
    '...kkgggggskk...',
    '..kggwwwwwwsgk..',
    '..kgwxxxxxxwgk..',
    '.kgwxxXqqXxxwgk.',
    '.kgwxXqqqqXxwgk.',
    '.kgwxqqXqqqxwgk.',
    '.kgwxqqqqXqxwgk.',
    '.kgwxXqqqqXxwgk.',
    '.kgwxxXqqXxxwgk.',
    '..kgwxxxxxxwgk..',
    '..kggwwwwwwggk..',
    '...kkggggggkk...',
    '.....kkkkkk.....',
    '................',
  ],
  // Charco de lava visto desde arriba, con borde de piedra.
  lavalake: [
    '................',
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkssggsssskk..',
    '.ksssOOOOOOsssk.',
    'ksgOOOGGGOOOOsgk',
    'ksOOGGGOOOOrOOsk',
    'ksOOOOOOrrOOGOsk',
    'ksgOOrOOOOOGGOgk',
    '.kssOOOOOOOOssk.',
    '..kksssgsssskk..',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
  ],
  // Corte del terreno: pasto, tierra y piedra con una grieta y lava al fondo.
  ravine: [
    '................',
    'kkkkkkk..kkkkkkk',
    'VVVVVVk..kVVVVVV',
    'vvvvvvk..kvvvvvv',
    'bbbbbbbk.kbbbbbb',
    'bnbbbbbk.kbbbnbb',
    'ssssssgk.kgsssss',
    'sgsssssk.ksgssss',
    'ssssgsgk.kgsssgs',
    'sgssssskkksssgss',
    'ssgssssk.ksssgss',
    'sssgssgk.kgssssg',
    'sgssssskOksgssss',
    'ssssgsskOkssgsss',
    'sgsssssskssssgss',
    'kkkkkkkkkkkkkkkk',
  ],
  // Muralla de ladrillo del Nether con almenas y un arco.
  fortress: [
    '................',
    'kkkk..kkkk..kkkk',
    'kmmk..kmmk..kmmk',
    'kRRkkkkRRkkkkRRk',
    'kmmRmmmRmmmRmmmk',
    'kRRRRRRRRRRRRRRk',
    'kmRmmmRmmmRmmmRk',
    'kRRRRkkkkkkRRRRk',
    'kmmRk......kRmmk',
    'kRRRk......kRRRk',
    'kmRmk......kmRmk',
    'kRRRk......kRRRk',
    'kmmRk......kRmmk',
    'kRRRk......kRRRk',
    'kmRmk......kmRmk',
    'kkkkk......kkkkk',
  ],
  // Bastión de piedra negra con bloques de oro.
  bastion_remnant: [
    '................',
    '.kkk..kkkk..kkk.',
    '.ksk..ksgk..ksk.',
    '.kgkkkkggkkkkgk.',
    '.ksggsggggsggsk.',
    '.kggggkkkkggggk.',
    '.kgsgkGyGGkgsgk.',
    '.kggdkGGGGkdggk.',
    '.ksggkkkkkkggsk.',
    'kgggdggGgggdgggk',
    'ksggggkkkkggggsk',
    'kggGgk....kgGggk',
    'kgdggk....kggdgk',
    'kggggk....kggggk',
    'kGggdk....kdggGk',
    'kkkkkk....kkkkkk',
  ],
  // Torre de purpur con pisos anchos sobre piedra del End.
  end_city: [
    '.......w........',
    '.......w........',
    '..kkkkkkkkkkkk..',
    '..kzzzzzzzzzZk..',
    '..kzqqzzzzqqZk..',
    '..kZZZZZZZZZZk..',
    '..kkkkzzzZkkkk..',
    '.....kzzzZk.....',
    '.kkkkkzzzZkkkkk.',
    '.kzzzzzzzzzzzZk.',
    '.kzqqzzzzzzqqZk.',
    '.kzzzzzzzzzzzZk.',
    '.kZZZZZZZZZZZZk.',
    '.kkkkkzzzZkkkkk.',
    '..kyyyyyyyyyYk..',
    '..kkkkkkkkkkkk..',
  ],
  // Bloque de roca madre con el vacío y estrellas, y su rayo.
  end_gateway: [
    '.......XX.......',
    '.......xx.......',
    '.......XX.......',
    '..kkkkkkkkkkkk..',
    '..kgsdgsdgdsgk..',
    '..ksdkkkkkkgsk..',
    '..kdgkckkkksdk..',
    '..kgskkkxkkdgk..',
    '..ksdkwkkkkgsk..',
    '..kdgkkkkcksdk..',
    '..kgskxkkkkdgk..',
    '..ksdkkkkkkgsk..',
    '..kdgsdgsdgsdk..',
    '..kgsdgsdgsdgk..',
    '..kkkkkkkkkkkk..',
    '................',
  ],
  // Ojo verde con la pupila oscura, como el que lleva a la fortaleza.
  stronghold: [
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkvVVVvvkk...',
    '..kvVVwVvvvvek..',
    '..kvVwVvvvvvek..',
    '.kvVVvvppvvvvek.',
    '.kvVvvpkkpvvvek.',
    '.kvvvvpkkpvvvek.',
    '.kvvvvvppvvvvek.',
    '..kvvvvvvvvvek..',
    '..kevvvvvvveek..',
    '...kkeeeeeekk...',
    '.....kkkkkk.....',
    '................',
    '................',
  ],
};

/** Íconos de capas que no son estructuras (filtros del mapa), con las mismas reglas. */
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

/** Para un tipo nuevo del motor que todavía no tiene dibujo: bloque de piedra con "?". */
export const GENERIC_PIXEL_ICON = [
  '................',
  '.kkkkkkkkkkkkkk.',
  '.klllllllllllsk.',
  '.klsssskksssssgk',
  '.klsskkllkksssgk',
  '.klssklsssklssgk',
  '.klsssssskksssgk',
  '.klssssskksssgk.',
  '.klsssskksssssgk',
  '.klsssskssssssgk',
  '.klssssssssssgk.',
  '.klsssskksssssgk',
  '.klsssskksssssgk',
  '.ksggggggggggggk',
  '.kkkkkkkkkkkkkk.',
  '................',
];

/** Filas del ícono de un tipo; uno sin dibujo usa el genérico. */
export function pixelIconFor(type) {
  return PIXEL_ICONS[type] ?? GENERIC_PIXEL_ICON;
}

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

/**
 * Un trazo SVG por color (así cada pin tiene pocos nodos en el DOM).
 * @param {string} type
 * @returns {{ key: string, color: string, d: string }[]}
 */
export function iconLayers(type) {
  return rowLayers(pixelIconFor(type));
}

/**
 * Lo mismo para un dibujo cualquiera (por ejemplo, de LAYER_PIXEL_ICONS o de marker-icons.mjs).
 * @param {string[]} rows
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
