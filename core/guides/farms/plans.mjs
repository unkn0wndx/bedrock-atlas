// Los planos de cada granja: capas y cortes en letras, una por bloque. La pantalla los dibuja
// (ui/src/screens/guides/farms/) y las pruebas revisan que cuadren con los materiales y con las reglas
// del juego. Fuentes y lo que falta confirmar: docs/guides/farms.md.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * Letra → pieza. `loose`: en la leyenda va sin cantidad (piso, aire, pared). Sin `label` no sale en ella:
 * es la otra mitad de algo que ya está, o lo que queda afuera.
 * @type {() => Record<string, { id: string, label: string, loose?: boolean }>}
 */
export const PIECES = perLanguage(() => Object.freeze({
  '#': { id: 'solid', label: t('Bloque sólido'), loose: true },
  _: { id: 'floor', label: t('Piso'), loose: true },
  '.': { id: 'air', label: t('Aire'), loose: true },
  O: { id: 'hole', label: t('Hoyo'), loose: true },
  '~': { id: 'more', label: t('Sigue igual'), loose: true },
  ' ': { id: 'outside', label: '', loose: true },
  P: { id: 'pillow', label: t('Cama, la almohada') },
  f: { id: 'foot', label: t('Cama, los pies') },
  q: { id: 'pillow_down', label: t('Cama, la almohada') },
  g: { id: 'foot_down', label: t('Cama, los pies') },
  M: { id: 'fletching_table', label: t('Mesa de arquería') },
  T: { id: 'hopper', label: t('Tolva') },
  C: { id: 'chest', label: t('Cofre') },
  V: { id: 'glass', label: t('Cristal') },
  W: { id: 'water', label: t('Agua: pon una cubeta') },
  w: { id: 'flow', label: t('Agua que corre sola'), loose: true },
  L: { id: 'lava', label: t('Lava') },
  S: { id: 'sign', label: t('Letrero') },
  i: { id: 'torch', label: t('Antorcha') },
  v: { id: 'villager', label: t('Aldeano') },
  G: { id: 'golem', label: t('Gólem de hierro') },
  h: { id: 'golem_body', label: '', loose: true },
  y: { id: 'golem_legs', label: '', loose: true },
  B: { id: 'fence', label: t('Valla') },
  F: { id: 'campfire', label: t('Fogata') },
  X: { id: 'spawner', label: t('Generador de monstruos') },
  D: { id: 'trapdoor', label: t('Trampilla') },
  H: { id: 'open_trapdoor', label: t('Trampilla abierta') },
  b: { id: 'button', label: t('Botón, pegado al techo') },
  l: { id: 'slab', label: t('Losa, pegada abajo') },
  E: { id: 'ladder', label: t('Escalera de mano') },
  J: { id: 'player', label: t('Tú') },
  j: { id: 'player_body', label: '', loose: true },
  Y: { id: 'mud', label: t('Lodo') },
  K: { id: 'cane', label: t('Caña de azúcar') },
  k: { id: 'cane_grows', label: t('Aquí crece la caña'), loose: true },
  I: { id: 'piston', label: t('Pistón') },
  N: { id: 'observer', label: t('Observador') },
  R: { id: 'redstone', label: t('Polvo de redstone') },
  c: { id: 'open_gate', label: t('Puerta de valla, abierta') },
  u: { id: 'top_slab', label: t('Losa, pegada arriba') },
  d: { id: 'dig', label: t('Baja 1 bloque') },
  s: { id: 'soul_sand', label: t('Arena de almas') },
  e: { id: 'bubbles', label: t('Columna de burbujas'), loose: true },
  r: { id: 'remove', label: t('Quita el de abajo, al final') },
}));

/**
 * @typedef {object} Plan
 * @property {string} id
 * @property {string} title
 * @property {string} where   desde dónde se ve o a qué altura va
 * @property {string[]} rows  una letra de PIECES por bloque; todas del mismo largo
 * @property {boolean} [up]   los renglones se cuentan desde abajo (rulerOf)
 * @property {number} [more]  cuántos bloques de alto valen los renglones con `~`
 * @property {string} [note]
 */

const BEDS = Object.freeze([
  '###########',
  '###########',
  '###########',
  '###PPPPP###',
  '###fffff###',
  '###########',
  '###ggggg###',
  '###qqqqq###',
  '###########',
  '###########',
  '###########',
]);

/** @type {() => Record<string, readonly Plan[]>} */
export const PLANS = perLanguage(() => Object.freeze({
  // Cada piso mide 18×18 por dentro. La cruz del centro es de trampillas abiertas sobre los canales.
  gunpowder: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Un corte por el canal, con 2 pisos'),
      up: true,
      more: 16,
      rows: [
        '####################',
        '#..................#',
        '#..................#',
        '#HHHHHHHH..HHHHHHHH#',
        '#..................#',
        '#..................#',
        '#HHHHHHHH..HHHHHHHH#',
        '#Wwwwwwww..wwwwwwwW#',
        '#########..#########',
        '        #..#        ',
        '        #~~#        ',
        '        #..#        ',
        '        V..#        ',
        '        V..#        ',
        '       J.ll#        ',
        '       jCTT#        ',
        '      ######        ',
      ],
      note: t('Los creepers caminan a las trampillas abiertas, caen al canal y el agua los lleva al hoyo. El tubo mide 23 bloques de alto: llegan casi sin vida.'),
    },
    {
      id: 'chest',
      title: t('Donde los rematas'),
      where: t('Abajo del tubo, de lado'),
      up: true,
      rows: ['..V..#', '..V..#', '.J.ll#', '.jCTT#', '######'],
      note: t('Encima del cofre queda un hueco de 1 bloque: por ahí les pegas. Los cristales son para ver cuántos hay.'),
    },
    {
      id: 'hoppers',
      title: t('Tolvas y cofre'),
      where: t('Abajo del tubo, desde arriba'),
      rows: ['####', '#TT#', '#TT#', '#CC#', '_J__'],
      note: t('Las 2 tolvas de atrás apuntan a las de adelante, y esas, al cofre doble. Encima de las 4 van losas de abajo.'),
    },
    {
      id: 'canals',
      title: t('Canales'),
      where: t('Desde arriba, debajo del primer piso'),
      rows: [
        '        ####        ',
        '        #WW#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '#########ww#########',
        '#WwwwwwwwOOwwwwwwwW#',
        '#WwwwwwwwOOwwwwwwwW#',
        '#########ww#########',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #ww#        ',
        '        #WW#        ',
        '        ####        ',
      ],
      note: t('4 canales de 2 de ancho y 8 de largo, con una cubeta en cada bloque de la punta. El agua se detiene justo en el hoyo.'),
    },
    {
      id: 'floor',
      title: t('Un piso'),
      where: t('Desde arriba; todos son iguales'),
      rows: [
        '####################',
        '#D__D__D_HH_D__D__D#',
        '#________HH________#',
        '#________HH________#',
        '#D__D__D_HH_D__D__D#',
        '#________HH________#',
        '#________HH________#',
        '#D__D__D_HH_D__D__D#',
        '#________HH________#',
        '#HHHHHHHHOOHHHHHHHH#',
        '#HHHHHHHHOOHHHHHHHH#',
        '#________HH________#',
        '#D__D__D_HH_D__D__D#',
        '#________HH________#',
        '#________HH________#',
        '#D__D__D_HH_D__D__D#',
        '#________HH________#',
        '#________HH________#',
        '#D__D__D_HH_D__D__D#',
        '####################',
      ],
      note: t('18 × 18 por dentro y 2 de alto. Las 64 trampillas de la cruz van abiertas. Las otras 36, cerradas y a 3 bloques una de otra: ahí no caben las arañas.'),
    },
    {
      id: 'ceiling',
      title: t('Techo'),
      where: t('Desde abajo, en cada piso'),
      rows: [
        '####################',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '####################',
        '####################',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '#bbbbbbbb##bbbbbbbb#',
        '####################',
      ],
      note: t('Un botón debajo de cada bloque, menos en la cruz. Queda un hueco donde cabe el creeper, que mide 1.8, y no caben el zombi, el esqueleto ni la bruja, que miden 1.9.'),
    },
  ],

  // Pozo de 9×9 y 9 de hondo. El dibujo lleva una orilla de 1 bloque alrededor.
  iron: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Para ver qué va encima de qué'),
      rows: [
        '#LS.......#',
        '#S........#',
        '#.wwwwwwwW#',
        'CT#########',
        'M.........M',
        '#..v.v.v..#',
        '###########',
        '###fffff###',
        '###fffff###',
        '###########',
      ],
      note: t('La primera fila va al ras del pasto. El gólem mide casi 3 bloques: parado junto a la tolva, la cabeza le queda en la lava.'),
    },
    { id: 'beds-low', title: t('Camas de abajo'), where: t('A 9 bloques de fondo'), rows: BEDS, note: t('10 camas en dos filas, con los pies hacia el centro. La fila de en medio va rellena.') },
    { id: 'beds-high', title: t('Camas de arriba'), where: t('A 8 bloques de fondo'), rows: BEDS, note: t('Otras 10, iguales, justo encima. Con estas son 20.') },
    {
      id: 'room-floor',
      title: t('Piso del cuarto'),
      where: t('A 7 bloques de fondo'),
      rows: [
        '###########',
        '#_________#',
        '#_________#',
        '#__M___M__#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#__M___M__#',
        '#_________#',
        '#_________#',
        '###########',
      ],
      note: t('Tapa las camas por completo. Las 4 mesas van metidas en el piso, para poder caminar encima.'),
    },
    {
      id: 'room',
      title: t('Cuarto de los aldeanos'),
      where: t('A 5 y 6 bloques de fondo'),
      rows: [
        '##M#M#M#M##',
        '#_________#',
        'M_i__v__i_M',
        '#____v____#',
        'M_________M',
        '#_v_v_v_v_#',
        'M_________M',
        '#____v____#',
        'M_i__v__i_M',
        '#_________#',
        '##M#M#M#M##',
      ],
      note: t('Mide 2 de alto. Las 16 mesas van dentro de la pared, a la altura de la cabeza, 4 por lado.'),
    },
    {
      id: 'platform',
      title: t('Plataforma'),
      where: t('A 4 bloques de fondo'),
      rows: [
        '#CC########',
        '#T________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '#_________#',
        '###########',
      ],
      note: t('Aquí aparecen los gólems. La tolva va en la esquina y apunta al cofre doble, que queda dentro de la pared.'),
    },
    {
      id: 'water',
      title: t('Agua'),
      where: t('A 3 bloques de fondo'),
      rows: [
        '#VV########',
        '#_wwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#wwwwwwwwW#',
        '#WWWWWWWWW#',
        '###########',
      ],
      note: t('Pon agua en las dos orillas que se juntan en la esquina contraria. Corre hacia la tolva y se detiene justo antes. Los cristales van encima del cofre, para que abra.'),
    },
    {
      id: 'sign',
      title: t('Letrero de abajo'),
      where: t('A 2 bloques de fondo'),
      rows: [
        '###########',
        '#S........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '###########',
      ],
      note: t('Un letrero pegado a la pared, arriba de la tolva: detiene la lava.'),
    },
    {
      id: 'lava',
      title: t('Lava'),
      where: t('Al ras del pasto'),
      rows: [
        '###########',
        '#LS.......#',
        '#S........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '#.........#',
        '###########',
      ],
      note: t('Primero los 2 letreros de los lados y al final la lava, en la esquina.'),
    },
  ],

  // Un chunk de slimes completo: 16×16 y 3 de alto, con los pies en Y 37. A la izquierda queda afuera
  // del chunk: el gólem arriba y el cofre abajo.
  slime: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Un corte a la mitad del cuarto'),
      rows: [
        '#####################',
        '#G..................#',
        '#h.B................#',
        '#y.B................#',
        '####....#############',
        '####....#############',
        '#.JVFFFF#############',
        '#.jCTTTT#############',
        '#####################',
      ],
      note: t('El cuarto va de Y 37 a Y 39. El foso baja 4 bloques: las tolvas quedan en Y 33 y las fogatas, encima.'),
    },
    {
      id: 'room',
      title: t('Cuarto'),
      where: t('Desde arriba, en Y 37'),
      rows: [
        '#####################',
        '####________________#',
        '####________________#',
        '####________________#',
        '####___i_______i____#',
        '####________________#',
        '####________________#',
        '#__BOOOO____________#',
        '#_GBOOOO____________#',
        '#__BOOOO____________#',
        '####________________#',
        'E__V________________#',
        '####________________#',
        '####___i_______i____#',
        '####________________#',
        '####________________#',
        '####________________#',
        '#####################',
      ],
      note: t('Los 16 × 16 completos del chunk, con 3 de alto. El cuartito del gólem queda afuera, detrás de una valla de 2 de alto. La entrada se cierra con cristal.'),
    },
    {
      id: 'campfires',
      title: t('Fogatas'),
      where: t('El fondo del foso, en Y 34'),
      rows: ['########', '#__VFFFF', '#_JVFFFF', '#__#FFFF', '#__#####', 'E__#####', '########'],
      note: t('Una fogata encima de cada tolva. Los 2 cristales tapan el hueco del cofre: así abre y no se salen los slimes chicos.'),
    },
    {
      id: 'hoppers',
      title: t('Tolvas y cofre'),
      where: t('Debajo de las fogatas, en Y 33'),
      rows: ['########', '#__CTTTT', '#_JCTTTT', '#__#TTTT', '#__#####', 'E__#####', '########'],
      note: t('12 tolvas en cadena hacia el cofre doble. Agáchate al ponerlas para que se conecten. A la izquierda, el pasillo para recoger.'),
    },
  ],

  // El generador, al centro de un cuarto de 9×9. S es su altura.
  xp: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Un corte a la mitad, por el canal'),
      rows: [
        '###############',
        '#....#....#####',
        '#....#....#####',
        '#....#....#####',
        '#....X....#####',
        '#.........#####',
        '#.........#####',
        '#Wwwwwwww.#####',
        '#########.....#',
        '#########wwww.#',
        '#############.#',
        '#############.#',
        '#############.#',
        '#############.#',
        '##########..DS#',
        '##########.J.T#',
        '##########.j.C#',
        '###############',
      ],
      note: t('El agua empuja a los monstruos a la zanja, y la zanja al pozo. Caen 7 bloques y se quedan parados sobre la tolva.'),
    },
    {
      id: 'room',
      title: t('Cuarto'),
      where: t('Desde arriba'),
      rows: [
        '###############',
        '#WwwwwwwwW#####',
        '#Wwwwwwwww#####',
        '#Wwwwwwwww#####',
        '#Wwwwwwwww#####',
        '#WwwwXwwwwwwwO#',
        '#Wwwwwwwww#####',
        '#Wwwwwwwww#####',
        '#Wwwwwwwww#####',
        '#WwwwwwwwW#####',
        '###############',
      ],
      note: t('9 cubetas de agua en la fila del fondo. La fila de enfrente es la zanja: va 2 bloques más abajo, con una cubeta en cada punta. De su centro sale el canal, de 3 bloques, hasta el pozo.'),
    },
    {
      id: 'kill',
      title: t('Donde los matas'),
      where: t('El cuarto de abajo, de lado'),
      rows: ['#####.#', '##..DS#', '##.J.T#', '##.j.C#', '#######'],
      note: t('Un cuarto de 3 × 3 × 3 hacia el lado del generador. Abre la trampilla y pégales por el hueco.'),
    },
  ],

  // El corte va por la zanja, 4 bloques delante del generador. De la columna y del pozo se saltan 13 bloques.
  drop: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Un corte por la zanja'),
      up: true,
      more: 13,
      rows: [
        '####################',
        '#############...####',
        '#############ewS####',
        '#############e#.####',
        '#############~#~####',
        '#############e#.####',
        '#.........###e#.####',
        '#.........###e#.####',
        '#.........###e#.####',
        '#.........###e#.####',
        '#.........###e#.####',
        '#...........Se#.#..#',
        '#Wwwwwwww...Se#l...#',
        '#########Wwwws#TCC.#',
        '############B#######',
        '####################',
      ],
      note: t('Las burbujas los suben 23 bloques, el agua de arriba los empuja y caen 21 y medio: del piso del pasillo, en el 26 de la regla, a la losa, en el 4. El generador no se ve porque queda 4 bloques atrás.'),
    },
    {
      id: 'room',
      title: t('Cuarto y zanja'),
      where: t('Desde arriba, con todo a la vista'),
      rows: [
        '###############',
        '#WWWWWWWWW#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#wwwwwwwww#####',
        '#WwwwwwwwWwwSs#',
        '###############',
      ],
      note: t('El generador va en el centro del cuarto, a media altura; aquí no se dibuja. La última fila es la zanja, 2 más honda que el piso. Del último bloque de la zanja al elevador, 1 más honda.'),
    },
    {
      id: 'kill',
      title: t('Donde los rematas'),
      where: t('Abajo del pozo, de lado'),
      rows: ['#.#####', '#.#...#', '#lJ...#', '#Tj...#', '#######'],
      note: t('Entre la losa y el bloque de arriba queda medio bloque: por ahí les pegas. Un bebé zombi no cabe.'),
    },
    {
      id: 'hoppers',
      title: t('Cuarto de abajo'),
      where: t('Desde arriba, donde te paras'),
      rows: ['#######', 's#TCC_#', '#_J___#', '#_____#', '#_____#', '#_____#', '#######'],
      note: t('Pégate a la tolva. En la esquina más lejana ya estás a más de 16 bloques y el generador se apaga.'),
    },
  ],
  // El generador está al centro de un cuarto de 9×9: 4 libres arriba y 2 abajo. El túnel sale de una pared.
  spider: [
    {
      id: 'side',
      title: t('De lado'),
      where: t('Un corte a la mitad, por el túnel'),
      rows: [
        '#####################',
        '#.........###########',
        '#.........###########',
        '#.........###########',
        '#....l....###########',
        '#....X....###########',
        '#.........###########',
        '#wwww.....uuuuuuu#..#',
        '####wwwwwwcwwwwwwDJ.#',
        '################TCj.#',
        '#####################',
      ],
      note: t('El agua las lleva al túnel. Al final queda un hueco por donde pasa tu espada, pero ellas no: miden casi un bloque de alto.'),
    },
    {
      id: 'room',
      title: t('Piso del cuarto'),
      where: t('Desde arriba, 2 bloques debajo del generador'),
      rows: [
        '############',
        '#Wwwwwwwrd##',
        '#wwwwwwrdd##',
        '#wwwwwrddd##',
        '#wwwwrdddd..',
        '#wwwrddddd..',
        '#wwwwrdddd..',
        '#wwwwwrddd##',
        '#wwwwwwrdd##',
        '#Wwwwwwwrd##',
        '############',
      ],
      note: t('El agua corre 7 bloques y deja 25 secos: esos se bajan 1. Los 9 del borde se quitan casi al final, para que el agua baje y llegue al túnel.'),
    },
    {
      id: 'tunnel',
      title: t('Túnel'),
      where: t('Desde arriba, 3 bloques debajo del generador'),
      rows: ['###########', 'cWwwwwwD..#', 'cwwwwwwDJ.#', 'cWwwwwwD..#', '###########'],
      note: t('Mide 3 de ancho, 2 de alto y 10 de largo. Las trampillas van pegadas debajo de los 3 bloques del techo, y de paso detienen el agua.'),
    },
    {
      id: 'hoppers',
      title: t('Cofre y tolvas'),
      where: t('Desde arriba, 4 bloques debajo del generador'),
      rows: ['######', '#TT..#', '#TCJ.#', '#TC..#', '######'],
      note: t('Los últimos 4 bloques del túnel van 1 más abajo. Pon las tolvas agachado. Las dos de la primera fila del dibujo van una tras otra hasta el cofre; las demás, directo a él.'),
    },
    {
      id: 'roof',
      title: t('Techo del túnel'),
      where: t('Desde arriba, justo encima del agua'),
      rows: ['###########', 'uuuuuuu#..#', 'uuuuuuu#..#', 'uuuuuuu#..#', '###########'],
      note: t('21 losas pegadas a la mitad de arriba, para que no trepen. Los 3 bloques van sobre el cofre y la tolva de junto.'),
    },
  ],
  cane: [
    {
      id: 'side',
      title: t('Una columna, de lado'),
      where: t('Repítela las veces que quieras'),
      up: true,
      rows: ['VkNR', 'VkI#', 'VK##', '#YW#', '#T##'],
      note: t('Cuando la caña llega a 3 bloques, el observador la ve y el pistón corta lo de arriba. La de abajo se queda y vuelve a crecer.'),
    },
    {
      id: 'ground',
      title: t('Al ras del suelo'),
      where: t('Desde arriba, con 8 columnas'),
      rows: ['############', '#..YYYYYYYY#', '###WWWWWWWW#', '############'],
      note: t('Una fila de lodo y, pegada, una de agua. Encima del cofre no pongas nada, para que abra.'),
    },
    {
      id: 'hoppers',
      title: t('Tolvas'),
      where: t('Debajo del lodo'),
      rows: ['############', '#CCTTTTTTTT#', '############'],
      note: t('En fila, cada una apuntando a la siguiente, hasta el cofre doble.'),
    },
  ],
}));

/**
 * Los números de la regla: uno por columna y uno por renglón. Los renglones se cuentan desde arriba, que en
 * un corte es lo hondo; con `up`, desde abajo. El renglón con `~` vale por varios (`more`) y va sin número.
 * @returns {{ cols: number[], rows: (number|null)[], width: number, height: number }}
 */
export function rulerOf(plan) {
  const { rows, up = false, more = 1 } = plan;
  let height = 0;
  const count = (row) => {
    const skips = row.includes('~');
    height += skips ? more : 1;
    return skips ? null : height;
  };
  const labels = up ? [...rows].reverse().map(count).reverse() : rows.map(count);
  return { cols: [...rows[0]].map((_, i) => i + 1), rows: labels, width: rows[0].length, height };
}

/** Cuántas piezas de cada una lleva un plano, en el orden en que salen. Sin las sueltas. */
export function pieceCounts(plan) {
  const counts = new Map();
  for (const c of plan.rows.join('')) if (!PIECES()[c].loose) counts.set(c, (counts.get(c) ?? 0) + 1);
  return counts;
}

/** Las letras que salen en un plano, para su leyenda: primero lo que se pone y al final lo suelto. */
export function legendOf(plan) {
  const letters = [...new Set(plan.rows.join(''))].filter((c) => PIECES()[c].label);
  return [...letters.filter((c) => !PIECES()[c].loose), ...letters.filter((c) => PIECES()[c].loose)];
}
