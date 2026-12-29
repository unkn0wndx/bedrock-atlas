// i18n: archivo sin textos
// Los dibujos de las estructuras y la paleta común de los de las guías. Hechos aquí, con las formas y
// los colores del juego; no son sus texturas ni las de otros mapas.
//
// Cada tipo es una pieza que ya conoces del juego, vista de frente: la cara de quien vive ahí, un
// bloque o un objeto. Va suelta, sin placa: en el mapa la rodea un filo claro o del color de su
// estado (pin-sprites.mjs).
//
// Para dibujar una estructura nueva, agrega sus filas aquí con el nombre del motor como llave:
// - 16×16 (cada cuadrito mide 2 px en el mapa), o una cara de 8 de ancho con cuadritos de 3 px.
// - Los colores van en orden: el primero es la "a", el segundo la "b"… El punto es transparente.
// - Texturas con varios tonos cercanos, no colores planos, y la luz desde arriba.
// - La prueba pixel-icons.test.mjs revisa el tamaño, los colores y que no falte ningún tipo.

import { art } from './pixel-art.mjs';

/** Lado de un dibujo normal. */
export const ICON_GRID = 16;

/**
 * Los colores de los dibujos que solo traen sus filas (la mayoría de los objetos de las guías).
 * Se leen bien sobre fondo oscuro y claro.
 */
export const PALETTE = {
  k: '#15131A', // contorno
  d: '#34343C', // gris muy oscuro: piedra negra, rejas
  g: '#5C5C66', // gris oscuro
  s: '#8C8C95', // piedra
  l: '#C3C3CB', // gris claro
  w: '#F2F5F7', // blanco: nieve, calcita
  n: '#45291A', // madera oscura
  b: '#835A35', // madera
  o: '#B98F56', // madera clara
  t: '#DBBD86', // tablones claros
  u: '#B39650', // arenisca en sombra
  Y: '#DCC47C', // arenisca
  y: '#F6EABB', // arenisca clara, piedra del End
  O: '#E9862F', // naranja: terracota, cobre, lava
  r: '#D2403A', // rojo
  R: '#6A1D24', // rojo oscuro: ladrillo del Nether
  m: '#96323A', // ladrillo del Nether claro
  G: '#FDCB34', // oro, fuego
  e: '#2E5A25', // verde oscuro
  v: '#4C8A30', // verde: musgo, pasto
  V: '#8ECB50', // verde claro
  p: '#24675F', // prismarina oscura
  P: '#4FAE9C', // prismarina
  c: '#3FD9DC', // cian brillante: sculk, faroles marinos
  a: '#2448A0', // agua profunda
  A: '#4D88EE', // agua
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
 * El dibujo de cada tipo de estructura.
 * @type {Record<string, import('./pixel-art.mjs').Art>}
 */
export const PIXEL_ICONS = {
  // La cara de un aldeano: la nariz asoma por abajo.
  village: art('FFFFFF C28E73 BF8B72 BD8A70 B78369 B48167 B17F66 B27C61 A4694C 9C6A53 A1674A 996852 159B2A 885038 7F4337 35261A', [
    'bdfdbcfd',
    'cfcdbcbe',
    'cbcbfbcd',
    'ecbbcbgc',
    'bdgcbbbe',
    'fppppppf',
    'camhhmab',
    'jbbiibbl',
    'ljekngjj',
    'jooknooj',
    '...kn...',
  ], 3),
  // El dibujo de terracota del piso, con su centro azul.
  desert_pyramid: art('F7EDC0 F5EBBF F4EABD F1E7BB EEE4B9 E4D7A3 E3D6A2 E1D4A1 DFD29F DDD19E DCCF9D DBCE9C D5C48B D2C289 CEBE87 CCBC85 BDA360 BBA15F B89F5E B69D5C A5823D A3813C A07E3B', [
    'ddeddabddbedcdea',
    'ehfphjhhkngfghko',
    'djhiifngjffgnkhp',
    'trsrttrqttttrrtq',
    'efuwwlkgfgiwwvgo',
    'dkvwwhfiigjwvuhm',
    'dlvwvlggjhfwvvhn',
    'algighuvvuhfiljo',
    'clgiuwvvwwvwilkm',
    'ahfivwwwwvvvlfgo',
    'bhggwwhgfjvvggjn',
    'becfcbdahebbeaen',
    'rqrrtqssqrrssrts',
    'bggnhkhkiioghhjp',
    'ahhfhiokfhhklolp',
    'stsssttttqsrsrrs',
  ]),
  // Adoquín con musgo.
  jungle_pyramid: art('C9C9C9 C4C4C4 B6B6B6 B0B0B0 A8A8A8 A3A3A3 9F9F9F 97AC52 999999 93A850 959595 8C8C8C 868686 809541 7F9145 7C913F 818181 7B8C43 757575 6C8138 717171 6B7C36 6B6B6B 686868 5A6E2F 5C5C5C 57642F 595959 54602E 535353 4D5927 505050 4A5626 3F4C21', [
    'jAGGGbeeuslDmpnF',
    'hrjAGfesllsFlsuG',
    'hrAhAEslusHHnvvE',
    'AAjoAjsDDDtHEvtG',
    'tHArAbesltyyHGGd',
    'iywAsussFFHHGpGx',
    'wikwgjhAdcxpEnqz',
    'zxxwACACHkwbEgmm',
    'zgiCAAEGExufuBqm',
    'BgqmACAHHHBueuzz',
    'xzmmrApEGGgzsjjd',
    'bsBBrAEttimzjooA',
    'nvuGzzzzzBzdorrA',
    'ptGnnuggiizwrroA',
    'vGpvtEBBqmqHjrAn',
    'ssvvtGauBBBzACCG',
  ]),
  // La cara de la bruja, con su sombrero y la nariz colgando. Ya viene en pixeles de pantalla.
  swamp_hut: art('FDFDFD F9F9F9 7CFF9C B7A995 B4A693 B2A491 AFA18F AA9C8A A89A88 A59786 B37B59 8D7C6A 867C6E 897967 83796B 22A745 7B7063 9A6446 855A7D 82577A 7F4D34 514F4C 4F4D4A 6E422C 4B4A48 17692E 474542 5E3623 332D1D 2C2B2A 2B2A29 262524 1F1E1D 141313', [
    '..................yyyyy.............',
    '..................EEEDD.............',
    '..................EEEDD.............',
    '.............yyyyyyyyyy.............',
    '.............EEEEEEEEGG.............',
    '.............EEEEEEEEGG.............',
    '.............DDDEEEDDGG.............',
    '.............DDDEEEDDGG.............',
    '........yyyyyyyyyyyyyyyyyyyy........',
    '........DDDEEEEEEEEEDDDEEEGG........',
    '........DDDEEEEzppppzDDEEEGG........',
    '........AAAAAAAzpccpzAAAAAAA........',
    '........AAAAAAAzpccpzAAAAAAA........',
    '........EEEEEEDzppppzEEDDDGG........',
    '........EEEDDDEEEEEEEEEDDDGG........',
    'wwwwwwvvvvvvwwwwwwwwwvvvwwwvvvvvvwww',
    'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
    'HHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHH',
    '......mmmqqqooommmoooqqqqqqooo......',
    '......mmmqqqooommmoooqqqqqqooo......',
    '......iiiCCCCCCCCCCCCCCCCCCiii......',
    '......iiiCCCCCCCCCCCCCCCCCCiii......',
    '......iiiCCCCCCCCCCCCCCCCCCiii......',
    '......eeebbbssseeegggtttaaafff......',
    '......eeebbbssseeegggtttaaafff......',
    '......eeebbbssseeegggtttaaafff......',
    '......llldddiiikrrruujjjgggnnn......',
    '......llldddiiikrrruujjjgggnnn......',
    '......llldddiiikrrruujjjgggnnn......',
    '......nnnfffhhhkBBruuhhheeennn......',
    '......nnnfffhhhkBBruuhhheeennn......',
    '......nnnfffhhhkrrruuhhheeennn......',
    '......llllllhhhkrrruuhhhnnnnnn......',
    '...............krrruu...............',
    '...............xxxxxx...............',
  ], 1),
  // Una bola de nieve.
  igloo: art('FFFFFF EAF7F8 CFE6E9 B4D3D8 A9CDD1 7FA9AF', [
    '................',
    '.....eeeeee.....',
    '...eeaaaaaaee...',
    '..eeaaaaababee..',
    '..eaaaaabbbbbf..',
    '.eaaaaaabbcbcbf.',
    '.eaaaabbbbccccf.',
    '.eaaaabbbcccccf.',
    '.eaaaabbbbcccdf.',
    '.ebaabbbccccddf.',
    '.eaabbbcccccddf.',
    '..ebbbbcbcdddf..',
    '..eebccccdddff..',
    '...efccccddff...',
    '.....ffffff.....',
    '................',
  ]),
  // La cara de un guardián, con su ojo y sus púas.
  monument: art('FBEEE8 F7EAE4 F4E7E1 F1E4DE EFE2DC ECDFDA FC8E3C F98D3B F68B3A F18739 75A593 73A190 709E8D DC5755 CE5D1D CC5B1C C95A1C 558172 C4581B 547F70 537D6E 527B6D 446C5C 426859 416657 C8252F 304E44 2E4B41 490A10', [
    'si.....jh.....iq',
    'hjq....si....sij',
    '.sgp...BB...siq.',
    '..pkmtltltmrlp..',
    '...rkrrrluvuw...',
    '...kuBBAABAvk...',
    '...tBdffabeBw...',
    'ihqtfdeznbdewohi',
    'hoBvcdezCcebxBpi',
    '...rAdeaffbBw...',
    '...mrBABBBAry...',
    '...tlrultuvxy...',
    '..qyvkvxrkxxys..',
    '.pio...BB...ogq.',
    'hjs....pi....ojj',
    'oj.....gj.....js',
  ]),
  // La cara de un ahogado, de 8×8.
  ocean_ruin: art('A3F8E9 A0F3E5 5FD4D0 6BAEA3 66A79D 4DA926 519288 4AA525 4E8E85 407971 3E756D 35801F 347C1E', [
    'fmfmfhmf',
    'lhglhilg',
    'liieggkl',
    'gdgggjii',
    'kbbgiaaj',
    'ijgccgji',
    'iiabbbii',
    'kikikgik',
  ], 4),
  // Un barco de vela.
  shipwreck: art('F5F2E4 F3F0E2 F0EDDF EDEADC D1CCB8 CDC8B4 CAC5B1 BB8E55 B88B53 B58952 977240 936F3F 916E3E 6F5131 6D4F2F 604425 5D4324 4C361D 2A1B0E', [
    '.......nr.......',
    '.......nrcde....',
    '..fdacdorbacf...',
    '..adbcbnrcaadg..',
    '..adaf.nrbbbce..',
    '..abf..oraa.dg..',
    '..gcbdborccbe...',
    '...gdcdnrce.....',
    '.......nr.......',
    'ih.....or....hil',
    'ihik...nr..iihhk',
    '.jhhijjhjihijhm.',
    '.kjishhshhshimq.',
    '..mlmlllkkmlmq..',
    '...plllmkkkkp...',
    '....pqppqqpq....',
  ]),
  // El remolino morado del portal, al que le falta una esquina.
  ruined_portal: art('B07BF7 8C4AEC 7B3FE0 7430DC 5C1DC4 4B14A8 33245A 251940 1B1130 120B1E 0D0817', [
    'kjhjkhhjih......',
    'ikikhghjgig.....',
    'kjecbbdbddefe...',
    'hhbbaaaabddefe..',
    'jhbadddbabdefek.',
    'jhbeeefedbbdfekg',
    'chbeffeefdadefji',
    'gheeedbdebbefekh',
    'kiefedbedaeefeki',
    'hieeebbeeeffecjj',
    'hiefedbdeefdebjj',
    'igcfebbbddebdbgh',
    'hgdffebabbbbbbkg',
    'jgdefeebdbbddeik',
    'ikhkgggiicikkgik',
    'igihkgkjgiggkkhj',
  ]),
  // El mismo portal, sobre bloques del Nether.
  ruined_portal_nether: art('FFF0A0 F6CF45 FBC04A F58A1F B07BF7 8C4AEC 7B3FE0 7430DC 8C3F3C 7F3433 5C1DC4 6E2B2B 4B14A8 5A2020 33245A 251940 1B1130 120B1E 0D0817', [
    'srprspprqp......',
    'qsqspoproqo.....',
    'srkgffhfhhkmk...',
    'ppffeeeefhhkmk..',
    'rpfehhhfefhkmks.',
    'rpfkkkmkhffhmkso',
    'gpfkmmkkmhehkmrq',
    'opkkkhfhkffkmksp',
    'sqkmkhfkhekkmksq',
    'pqkkkffkkkmmkgrr',
    'pqkmkhfhkkmhkfrr',
    'qogmkfffhhkfhfop',
    'loniminejnbbabil',
    'iljcninnlnbabbjn',
    'ilddddljjnabbajl',
    'injllnlnilniniin',
  ]),
  // La cara de un saqueador, gris y con el ceño fruncido.
  pillager_outpost: art('FFFFFF 9CA3A2 9BA2A1 9AA09F 989E9D 909796 8E9594 8C9392 868D8C 838A89 7A8180 6A7171 51585B 306A41 404042 2A2A2C', [
    'cegebdge',
    'egeecgbb',
    'dcdcgbde',
    'fdbbdceh',
    'ooegfcoo',
    'pooddoop',
    'danhhnac',
    'kbbiibbk',
    'kkfjlhkk',
    'kmmjlmmk',
    '...jl...',
  ], 3),
  // Un tótem de la inmortalidad.
  mansion: art('FFF8BF FFF6BE FBF2BB F9DB7E F7D97C F4D77B F2D47A 8AECA5 DFAC45 DDA944 D9A643 CC9035 C88E34 1FB053 1EAB51 AA611E A8601E A65F1E', [
    '....prqrrprq....',
    '....raabccep....',
    '....rbaabeeq....',
    '....ronffnnr....',
    '....rnhdfhnr....',
    '....qdglmddr....',
    '.rrpqjgmleirppr.',
    'racfpjjppijrebbr',
    'pgekfbbgeacdifdr',
    '.rqrrjdbbejrpqp.',
    '....qejfdjfq....',
    '....rkfjkjgr....',
    '.....rejdkr.....',
    '.....pigijp.....',
    '.....rikjjq.....',
    '......qrpp......',
  ]),
  // El generador de desafíos, con su fuego anaranjado.
  trial_chambers: art('FFECB2 FED8AE FE8E2E FB8C2D D05F18 5C819C 5B7F9A CB5D18 5A7E98 597C97 42637B 42627A 416179 406078 405F76 355069 2B4358 2A4256 294155 0C131C', [
    'bcgnimfokfnjfodb',
    'ceolslnqrknsolhd',
    'fnsqrqqqsrrsrqli',
    'mstttrjttiqtttrm',
    'fstptqgttgrtptqg',
    'mqtttqfttgqtttso',
    'irqqsolklnkrrqsi',
    'kgffodeffedmggjk',
    'mlkkshcaachqllon',
    'fsrqqlmmlolrqqrg',
    'lqtttqfttgqtttso',
    'istptsgttjstptqj',
    'lqtttsjttfrtttql',
    'jmrqsrrqsssssrkf',
    'nmnsmorrmnrnklkm',
    'qkgmnikmfnkiojmr',
  ]),
  // Una linterna de almas.
  ancient_city: art('FFFFFF FBFBFB 92F5F7 90F1F3 8EEEF0 2CC9DC 2BC7D9 2BC5D7 2AC3D4 68718E 67708C 656E8A 1A8DA8 434A60 42495F 2B3140', [
    '.......ol.......',
    '......j..n......',
    '.......nk.......',
    '.......ko.......',
    '......nklo......',
    '.....knonok.....',
    '...pjljllllkp...',
    '...omgggfgfmo...',
    '...ohdeecddgn...',
    '...ngdabbadin...',
    '...nicaaaacin...',
    '...nfcaaaadfo...',
    '...nhcdccdchn...',
    '...nmhhiiffmo...',
    '...pnkjljkknp...',
    '................',
  ]),
  // Una brocha de arqueología.
  trail_ruins: art('F8C2AA F4BFA7 F1BDA5 E3A289 DF9F87 F17E53 ED7B52 BA7B67 B67864 A67C42 B04A2E 7A5828 4A3416', [
    '..........hbci..',
    '.........iccbbh.',
    '........habebbeh',
    '.......iabaecaei',
    '.......icebaeai.',
    '......ibacecbei.',
    '......ibdccdci..',
    '......iaadcei...',
    '......fkechh....',
    '.....fggkh......',
    '....jlffk.......',
    '...jlmgk........',
    '..jlm...........',
    '.jlm............',
    'jlm.............',
    'lm..............',
  ]),
  // Un cofre.
  buried_treasure: art('F4F4F4 A0A0A2 CB9035 C68D34 C38B33 BB812B B87F2A B47D29 A97120 A7701F A46E1F A36D1E 885716 845416 342A20 33291F 32281E 1C1611', [
    '................',
    '.qpppqpopqpppqp.',
    '.qdhccfdedegdjq.',
    '.pdjjlfjlhlijnp.',
    '.ohihljjkijgkno.',
    '.plijlkmijkjkmo.',
    '.pppoppabpoopqp.',
    '.qrrrrrabrrrrrp.',
    '.odgecqabqdgckp.',
    '.pckjiioqjjglnq.',
    '.pgkkfiiiljkinq.',
    '.peilkkjhjjfknp.',
    '.olhiinjkjkjimp.',
    '.qimmnnmlmnnnkq.',
    '.ppopppooqqopop.',
    '................',
  ]),
  // Rieles.
  mineshaft: art('C9C9CC B58A50 8E8E92 A67C46 977040 7C5930 6B4C28 333335 2A2A2C 242426', [
    'jjacihjhjijjachi',
    'jeacdebbddbdacbi',
    'hgacgfggggfgacgj',
    'hiachjiijijiacih',
    'iiacijijjihjacjj',
    'hbacbeddbebeacbj',
    'ifacgfffggggacgi',
    'jiacihihhijiachh',
    'jiaciihhhjhjacii',
    'ibaceeeeddbeacdi',
    'jfacfgfggggfacgh',
    'hiachhhhihhhacji',
    'hjacjihhiijhacjj',
    'heaceebeeedbacbi',
    'jfacfgfgffgfacfj',
    'ihacjhjjhhiiachh',
  ]),
  // La jaula de un generador de monstruos.
  dungeon: art('FFD45E FF9A2A 5C819C E0561A 4A6E86 C8401A 4B6A80 416279 3D5A6E 355063 314E60 294254 28404F 223645 080D12', [
    'lnnlnnlnnlnnlnnl',
    'noogooioogooioon',
    'noomoomoojooioon',
    'lgmkmjejmkjmeijl',
    'nooioogoomoojoon',
    'noogooifogoomoon',
    'ljgemgcjjkjmemgl',
    'noomoojbdmboioon',
    'noomodmabmoomoon',
    'ljgemmkmiegmcmml',
    'nooioomodiooioon',
    'noogoomooioogoon',
    'limejihmicmmhmjl',
    'noojoogooioomoon',
    'noomooiooioogoon',
    'lnnlnnlnnlnnlnnl',
  ]),
  // Una cubeta de agua.
  desert_well: art('F5F5F5 F2F2F2 EFEFEF C5C5C7 C3C3C5 C2C2C4 C0C0C2 7098FB 939397 929296 909094 6E6E71 3D65E1 3C64DE 3B63DC 2C4CBF 38383B 37373A', [
    '................',
    '....rrqrqqqq....',
    '..qqpmhoophnrq..',
    '.qapohnnhoopmkq.',
    '.qbaonhponhmjjq.',
    '.ribacagdeedljq.',
    '.qbkkikkkllllkq.',
    '..rcgffefdfdir..',
    '..qabgfdegfgjq..',
    '..qbcefeegfdjq..',
    '..qbfgdfddgijq..',
    '...rbcfegfjiq...',
    '...qaffffeiiq...',
    '...qcageekkir...',
    '....rqrrqqqq....',
    '................',
  ]),
  // Una fogata prendida.
  abandoned_camp: art('FFFCCE FFF9CC FAF4C8 FFD03D FFCD3D FCC83B F69021 F18E20 EE8C20 B3874A E6731C AE8348 D24F12 CF4E12 8D6635 CC4D12 8A6434 65461F 62441F 39260F 38250F', [
    '.......n........',
    '.......nn.......',
    '......pgn.......',
    '......miin......',
    '.....nhihn......',
    '.....pgedhp.....',
    '....migfeiim....',
    '....phfdfegn....',
    '...mhgecbehhp...',
    '...mgfdabffim...',
    '..upgfcacadgnt..',
    '.toojdfcceejoou.',
    '.tlqqskdfkrqojt.',
    'uoqlqqskkrooloqu',
    'urroorrtusrqqsru',
    'uuutuutuuuuuuutt',
  ]),
  // Cristales de amatista.
  amethyst_geode: art('FFF4FE FDEEF8 FBEDF6 ECC9FF EAC8FF E8C6FF E6C5FD E4C3FB BA8EEF B88CEC B58BE9 B48AE7 825ABC 8059BA 7F58B8 583B92 573A90 56398E', [
    '.......jk.......',
    '......jbgl......',
    '......eagi......',
    '.....kcbflo.....',
    '.....dbhglo.....',
    '.....gadiio.....',
    '.l...gcgjlo...h.',
    'ibe..edfjio..hbj',
    'jgcf.geiijn.dbel',
    '.leejfdjjmmiecj.',
    '.okggdiikomhdlo.',
    '..nigdjllmnfkm..',
    '..omlfkjomojoo..',
    '...qmlilknoqr...',
    '...ppokonrrp....',
    '....qrrqqpqp....',
  ]),
  // Lava.
  lavalake: art('FFD45E F9A233 EA6E1A D9530F C2410C', [
    'abaabdddddbaaaab',
    'aaaaabcdedbaaaaa',
    'aaaaacdedcbbaaaa',
    'aaaabddddcbbbaaa',
    'aabbdddcbaaabbba',
    'abaccddcaaaabcbb',
    'bbbccccbaaaabccc',
    'cdccddcbaaaabccd',
    'ddeddddbbaaaabcc',
    'edeeeddcbaaabcdd',
    'eeeeedecdbccbcde',
    'ddeeeeeecccccddd',
    'deeeeeeedccbbcde',
    'eddeeeddccbabbcd',
    'deedededdcbaaacd',
    'ccccdedeccaaaaac',
  ]),
  // Una grieta en la piedra.
  ravine: art('FBC04A F58A1F 6FAF3F 888888 7F7F7F 5E9A34 D9601A 767676 94694A 6E6E6E 4F862B 866043 79553A 6B4A31 2B2523 14100F', [
    'kfcff......fffck',
    'fckkc......fcccf',
    'fnfknfoppppkfmkc',
    'mlllnmoppppnimml',
    'mnllinopppnimlln',
    'linillopppnilmmi',
    'ehihhemoppphdjnd',
    'hjhdjjjopppehehh',
    'ehdjjjoppppeheje',
    'hededdopppjeejjh',
    'dhdhdjopppjjhhje',
    'jhhehehoppddjjee',
    'jdjdhhopppeeehhd',
    'djeheeoppppeddeh',
    'ejhhhagbagbedjed',
    'dhdjegbagbagdhdd',
  ]),
  // La cara de un blaze, entre dos de sus varas.
  fortress: art('FFFFFF FFF696 FFF394 FCEF92 FFE65D FCE15B FAC034 F6BD33 F2BA32 F4AD25 DD8B1B DA8A1B BD6712 914812 8E4612 1E0E05', [
    '..cfcdeccd..',
    'f.cdfccebd.e',
    'f.ehbedgfb.e',
    'j.gfhgiieg.j',
    'j.gapihpah.j',
    'j.lkgklggl.j',
    'm.nknnooln.m',
    'm.oolookon.m',
    '..knlooknk..',
  ], 3),
  // La cara de un piglin, con sus orejas, su hocico y su arete.
  bastion_remnant: art('FFFFFF FAFAFA FFF8CE FBF2C8 FFD23E FAC09E FBC28D F7BE9C F9C08C F6BD8A F2AB7E EFA97C EBA67A E09C7A D8906A D68864 D28562 D08461 B0603F AC5A3D A7573B 6E2E1C 2A1510', [
    '.gjljgiljjl.',
    '.jmgigkjglg.',
    'okljklkkikmo',
    'ombwkkkkwamo',
    'okqqhhffqrko',
    'sppcvffvdqps',
    'erqchhfhcqqs',
    '.rqunfhntpq.',
  ], 3),
  // Un shulker asomado.
  end_city: art('FFFFFF F1EEB0 EDEAAE E9E7AB E6E3A8 D2CF8C CDCA89 CFA3CE CCA1CB BB8CBA B98AB8 B889B7 B688B5 A576A5 A173A1 966796 946694 936593 926492 906390 704871 6E476F 6D466E 543454 1A1421 1B0F1E', [
    'kikkhkmkikkhljiw',
    'mssoqtqqspnqsqsw',
    'jpotqsoqptpqottu',
    'krsrntqtrqnsrstu',
    'lqsrspstqqtssppx',
    'lpqrwvwuwwwtqrvx',
    'kqpuzzzzzzzzuttx',
    'uwuzccedcdcdzwwx',
    'zzzzcedccccezzzz',
    'zzzzaybbeeyazzzz',
    'kmlzggfgfgggzmku',
    'mtsjzfgffffzmqsw',
    'ltpqjkjjljmmtqtv',
    'jpoptrnsptnrpnsv',
    'ltsotprqoptqotrw',
    'wwwuvvuwvvwvuwvx',
  ]),
  // Una perla de ender.
  end_gateway: art('C5FFF8 BEFAEF 40DFC4 3FDBC0 38A491 37A18F 37A08E 369D8B 288274 278173 267E70 1A6358 1A6156 0F4B43 0F4A42 072B2A 072A29 021C1A', [
    '.....qqpppp.....',
    '...pphgjkefpp...',
    '..qhhkklmllefp..',
    '.pgkcbmooolljfp.',
    '.qgdalonooolmkq.',
    'qgkaloorrroolihq',
    'pgklnnrrrrroljhp',
    'pkilorrrrrroljkp',
    'piimorrrrrrnmjip',
    'qhilorrrrrrnljeq',
    'phimoorrrrnodjhp',
    '.qhjlonnnoocafp.',
    '.pggkllnolcajgp.',
    '..pehkklmiiffq..',
    '...qqggkkffpq...',
    '.....pppppp.....',
  ]),
  // Un ojo de ender.
  stronghold: art('ECFBD5 B8F387 B5EF85 B0E981 76C05E 74BD5C 73BB5B 72B85A 4B9991 4A968E 49958D 48938B 4C8E49 4B8C48 4A8A47 2F6B6D 2E6A6C 2D686A 17383C 17373B 13291A', [
    '.....ttsstt.....',
    '...ssqilikqss...',
    '..spikkegkkrqt..',
    '.tqkkccgfogkprt.',
    '.sjldcghunehiqt.',
    'sriddcfuuohfnipt',
    'sikbabhuuumgnkqs',
    'slicbehuuumgokjs',
    'skkdehfuuuognkis',
    'tqlfchfuuumenirt',
    'trjlfffuuumgnprt',
    '.skjlhffumfnjrs.',
    '.spjklghugmjpps.',
    '..sppklhfjlqps..',
    '...ssppjjqqss...',
    '.....stttts.....',
  ]),
};

/** Lo que sale mientras un tipo no tiene dibujo: un signo de pregunta. */
export const GENERIC_PIXEL_ICON = art('FFFFFF 969696 8E8E8E 868686 3B3B3B', [
  'bcdcbddccdccbdbb',
  'cbcbdbdcbcbbdbcd',
  'bccdbdbbddcddbdd',
  'ddbbddbbdbbbbbbc',
  'cdbddcaaaabcbdbb',
  'cdcbbaaeeaabbcdb',
  'ddcddceebaaecbcc',
  'bdcccddbaaeecdbd',
  'bcbcbcdaaeebcdbd',
  'ddbccccbeedcdccc',
  'dccdddbaaccccbcc',
  'dbcdcdbaaeccdbbd',
  'dbdbbdcdeeccdcdb',
  'cbdccbbdbdbddbdb',
  'cbdbbbbdcccbdbcb',
  'cbcddbbcbcbbbbdc',
]);

/**
 * Las mazmorras, por el monstruo de su generador: su cara detrás de la reja.
 * @type {Record<string, import('./pixel-art.mjs').Art>}
 */
export const DUNGEON_PIXEL_ICONS = {
  zombie: art('4A6E86 223645 5FA958 5BA354 488842 579D50 4C8E46 50944A 42803D 3E7A3A 3A7437 0B120B 121A11 2F602C 2C5A2A', [
    'abbabbabbabbabba',
    'bcdceecffdfdgedb',
    'bcggffffghcdfdfb',
    'adgeffffegcdccda',
    'bedfcdhhcdfchecb',
    'bhcddchhdcdfggfb',
    'aihejihhegjiggka',
    'bkhhijgeghjkehjb',
    'bklllmijijmlmmkb',
    'akmlllikikmmmlia',
    'bkhhkknooojjhejb',
    'biggiinnonjkhgkb',
    'agkiononnonoiiga',
    'bhkionoonnonjjgb',
    'bjeenoikijoohhjb',
    'abbabbabbabbabba',
  ]),
  skeleton: art('4A6E86 223645 CDCDCF C6C6C8 BFBFC1 A9A9AB A3A3A5 B0B0B2 252527 1E1E20 929294 414143 3A3A3C 8B8B8D', [
    'abbabbabbabbabba',
    'bcdefgdddeceffdb',
    'bdcdedffdcceecdb',
    'adeecdggdddddcca',
    'bgcecdcccegheedb',
    'bgceeeecdefhdedb',
    'aggfcdhfhfceggha',
    'bghhdchfffddfhgb',
    'bhiiiiceddjiijfb',
    'agiiijddeejijjfa',
    'bkgfhhllmmfgfhkb',
    'bnggghllllhghfnb',
    'aklllmlmllmllmka',
    'bnmmllmlllmmmmkb',
    'bfnnkkgggfknnnhb',
    'abbabbabbabbabba',
  ]),
  spider: art('4A6E86 223645 46392B 33291F 382D23 413527 4B3E2F 2E251C D11F18 E0241C 8E1410 99160F 17110E 1C1512', [
    'abbabbabbabbabba',
    'bcdecfgfdeedcgdb',
    'befgedccccdecgdb',
    'ahcgdhfcgfddffea',
    'bfiihhgfcghhjjcb',
    'bgijhhgffgdhjjcb',
    'adffeehdheedcgea',
    'bhfcdeddddhdcgdb',
    'bgiiijehehijjjgb',
    'acijiieeddiiiiga',
    'bekkijehdhiikkeb',
    'bekkjjhhddjjllhb',
    'agedeemmnmdeedca',
    'bgehhemmnmdhehcb',
    'bdnmnnhdeennnneb',
    'abbabbabbabbabba',
  ]),
};

/**
 * El dibujo de un tipo de estructura.
 * @param {string} type
 * @param {string} [mob]  de qué monstruo es una mazmorra, si se sabe
 */
export function structureArt(type, mob) {
  if (type === 'dungeon' && mob && Object.hasOwn(DUNGEON_PIXEL_ICONS, mob)) return DUNGEON_PIXEL_ICONS[mob];
  return Object.hasOwn(PIXEL_ICONS, type) ? PIXEL_ICONS[type] : GENERIC_PIXEL_ICON;
}

/** Capas que no son estructuras (filtros del mapa). */
export const LAYER_PIXEL_ICONS = {
  // Biomas: pradera, bosque, desierto y nieve, partidos por un río.
  biomes: [
    '................',
    '.kkkkkkkkkkkkkk.',
    'kVVVVVVAAveeeeek',
    'kVVVVVVAAveeeeek',
    'kVVVVVAAveeeeeek',
    'kVVVVVAAeeeeeeek',
    'kVVVVAAveeeeeewk',
    'kYVVVAAveeeewwwk',
    'kYYYVAAAeewwwwwk',
    'kYYYYYAAAwwwwwwk',
    'kYYYYYYAAAwwwwwk',
    'kYYYYYYYAAAwwwwk',
    'kYYYYYYYYAAwwwwk',
    'kYYYYYYYYAAAwwwk',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
  // Real: lo que se ve desde arriba, una casa con su camino, árboles y la orilla del agua.
  real: [
    '................',
    '.kkkkkkkkkkkkkk.',
    'kVvVvvVttvvVAAAk',
    'kVeevVvttvVyyAAk',
    'kveeVvvttvvVyAAk',
    'kvVvvnnnnnnvvyAk',
    'kVvvvnbbbbnvVyAk',
    'kvVvvnbRRbnvvVyk',
    'kttttnbRRbnttttk',
    'kttttnbbbbnttttk',
    'kvvVvnnnnnnvVvvk',
    'kVvvvVvttvvvveek',
    'kveevvVttVvvVeek',
    'kvVevvvttvvVvvvk',
    '.kkkkkkkkkkkkkk.',
    '................',
  ],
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
  // La cara de un slime.
  slime_chunks: art('90D27B 8CCB77 7FC669 7DC368 7BC167 7ABE65 60A44D 5EA14B 5D9E4A 569745 549444 529143 20401A', [
    'bcceeebd',
    'dggghihc',
    'dgmjkmgc',
    'ehmlkmic',
    'eilkljga',
    'dhlkmkgf',
    'chiiggie',
    'eaefaffd',
  ], 4),
};
