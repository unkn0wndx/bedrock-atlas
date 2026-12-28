// Los íconos de los marcadores. Van dentro de un marco cuadrado del color que elige el usuario
// (marker-pin.mjs). Son de dos clases:
// - Los propios, dibujados aquí (no son texturas del juego ni de otros mapas). Mismo formato que
//   pixel-icons.mjs: 16 filas de 16 letras con sus colores en orden, y el punto transparente.
// - Los del mapa: los mismos dibujos de las estructuras y capas de los filtros. Un tipo de
//   estructura nuevo entra solo, con su nombre y su dibujo.
//
// La llave es lo que se guarda en el marcador (`icon`, hasta 32 letras): "chest",
// "structure:village", "layer:spawn". No cambies una llave que ya existe: los marcadores guardados
// la siguen usando. Uno propio nuevo, agrégalo al final.

import { perLanguage, t } from '../../../core/i18n/index.mjs';
import { art } from './pixel-art.mjs';
import { LAYER_PIXEL_ICONS, structureArt } from './pixel-icons.mjs';
import { LAYER_GROUPS, typeInfo } from './structure-types.mjs';
import { UI_ICONS } from './ui-icons.mjs';

/** @type {Record<string, import('./pixel-art.mjs').Art>} */
const ART = {
  // Casa de piedra con techo de madera.
  house: art('FEE489 CBE6ED F9E087 FFB72F DAB573 93C3D5 D5B170 D2AF6F 8FBECE AEAEAE ABABAB AAAAAA A7A7A7 9B9B9B 989898 B89256 959595 B59055 B18C52 A47F46 9E7A44 757575 727272 906634 8C6332 71542A 6E5128 4D4D4D 4B4B4B 604424 5D4223 4B3115 492F15 292929', [
    '......ehhg......',
    '......supt......',
    '....egrsusgg....',
    '....rtsAApts....',
    '..ehtszklApshh..',
    '..rupAmmnozuru..',
    'ehssAokbfmjAruee',
    'rupAljvifojqzstr',
    'zAADBBCCBBBCDAzA',
    '..EljnFGFGljqD..',
    '..DkakFyxGqcjD..',
    '..EqdmGbbGjdlE..',
    '..DjAoGxxGlAqE..',
    '..DkjkGyHGokmD..',
    '..DvjoGxxFjmvD..',
    '..DvwmGyyFlwvE..',
  ]),
  // Cofre de madera con su cerrojo.
  chest: art('F4F4F4 A0A0A2 CB9035 C68D34 C38B33 BB812B B87F2A B47D29 A97120 A7701F A46E1F A36D1E 885716 845416 342A20 33291F 32281E 1C1611', [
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
  // Cama roja.
  bed: art('FFFFFF D1D1D1 CECECE 8A8A8A A97E43 A47A41 CE3B32 CB3A32 C93931 6C4F27 A42925 A22824 9E2723 701A1A 6D1A1A', [
    '................',
    '..........aaa...',
    '........iaaaac..',
    '......hghiaaaab.',
    '....ihhhgihaabcd',
    '..hghggiihhgbcod',
    '.hghgkgighhkkoof',
    'lggghigghgllnoof',
    'klhhhiliilmnno.f',
    'nklhhggmmloon..j',
    'oolkggllnooo....',
    '.onlllmnooe.....',
    '..oollooo.e.....',
    '..fooono..j.....',
    '..f..o..........',
    '..j.............',
  ]),
  // Puerta de madera con ventanas.
  door: art('C3E4F0 C1E2EE BDDEEA BBDCE7 C09B58 BE9A57 BC9856 BB9755 B99555 9E7C43 9A7841 705329 6F5128 6C4F27 4D4D51', [
    '...nnlnmmllnn...',
    '...mgffegffim...',
    '...mgaciiddel...',
    '...nicdifccgl...',
    '...mhhfghffin...',
    '...mgcdggcafn...',
    '...ngbbifcaim...',
    '...nififgiefm...',
    '...ngjkfekjon...',
    '...mfkeiejfhm...',
    '...nffgfgifhm...',
    '...nikjihjkfl...',
    '...mijjhhjkim...',
    '...nikjhekjin...',
    '...nhgiifiegm...',
    '...llnnmnnnmm...',
  ]),
  // Portal del Nether.
  portal: art('B07BF7 8C4AEC 7B3FE0 7430DC 5C1DC4 4B14A8 33245A 251940 1B1130 120B1E', [
    'gijjjhjghhgihghh',
    'iihggiigighiijih',
    'gjeefedbedaeefij',
    'hieeeebbeeeffeih',
    'jjbadddbabdefegg',
    'jgbeeefedbbdfehi',
    'ihbeffeefdadefih',
    'igeeedbdebbefeig',
    'iiefedbedaeefeig',
    'ggeeebbeeeffecgg',
    'hjefedbdeefdebgj',
    'jjcfebbbddebdbhj',
    'jgdffebabbbbbbhg',
    'hgdefeebdbbddegi',
    'ijghhgghhghjghii',
    'iiiiiggjhigjjggj',
  ]),
  // Trigo.
  wheat: art('F6DA72 F3D770 F0D46F EDD26E D8B64A D6B549 D3B248 D1B047 CFAE46 AA8B33 A78932 A48731 8E6A2C 8B682B 745D20 715B20', [
    '.........c.i.b..',
    '.......g.dfa.j.d',
    '......cebkfcid..',
    '.....ickedhldic.',
    '......dfbgkchbl.',
    '.....fcgkcickia.',
    '....dekahchkagk.',
    '.....bhakgckgb..',
    '....jgbgkbgbk...',
    '...oildgckhk....',
    '..onmjfbgk......',
    '.okemnmll.......',
    'olfkp.omp.......',
    'lilo..jio.......',
    'eko....kgp......',
    'lp......lo......',
  ]),
  // Árbol.
  tree: art('82CC43 74B63C 6AB334 5FA02E 55982B 4C8826 54832B 478223 7F6040 447321 3F741F 6E5232 37621B 5F4830 5C4326 533E26 2D5416 45321D', [
    '....ahaceecq....',
    '....haeaaeaj....',
    '..akkfkkkkkbbj..',
    '.cdbffbbkkkkffm.',
    '.ckdfdfkkbkbfdq.',
    'akkfkfkkkffkdkfq',
    'ckdkbkffffdbfbbg',
    'cbkffkbdfdkfdfbm',
    '.eddbfbffkbffkg.',
    '....j.iilr.g.j..',
    '......oilp......',
    '......llip......',
    '......ooin......',
    '......ioln......',
    '......iior......',
    '......llip......',
  ]),
  // Pico de hierro.
  pickaxe: art('FEFFFF F4F6F8 ECEFF0 CBCBD3 C8C8CF C2C2C8 BCBCC3 A5A5AC A0A0A7 9C9CA3 BA9462 98989E B4905F AE8B5C 7C7C83 78787F 936D44 8E6941 89663F 57575E 54545B 6E4E2E 6B4C2D 68492B 31291D 282829 2F261B 2B2620 262627 202022 251E19 261C13', [
    '....zzzzz.......',
    '...zgccadCz.....',
    '..Duhjhhgbez....',
    '...DuuuoligcC...',
    '....DDBkwoiecz..',
    '......ynqwpidz..',
    '.....AkqwEtjjaC.',
    '....AnsvF.Cphfz.',
    '...ynsxF..DtlgC.',
    '..ykqvF...Duhhz.',
    '.ymrxF.....DuhC.',
    'AkqwF......Dtoz.',
    'AsvF........Dz..',
    '.AF.............',
    '................',
    '................',
  ]),
  // Espada de diamante.
  sword: art('FEFFFF F5F8FA F1F4F6 EDEFF1 B8FAF2 B5F6EE B1F1E9 CACAD1 C4C4CB C0C0C7 BABAC1 40CCD2 3EC6CB 3CC0C5 956F45 8A663F 347680 32717C 306E78 6E4E2E 66482A 32281A 29292A 212B2C 282828 212724 15282A 261D13', [
    '............yyy.',
    '...........yabdy',
    '..........ybehbw',
    '.........wdgmjy.',
    '........ydeljw..',
    '.......wafljy...',
    '..A...wcgljy....',
    '.AqA.wafnkw.....',
    '.Arsxaglky......',
    '..Aqremkw.......',
    '...zqsiy........',
    '..vpurrsA.......',
    '.zotBAqrrA......',
    'AstB..AAA.......',
    'ArrA............',
    '.AA.............',
  ]),
  // Escudo.
  shield: art('D8D8DC D5D5DA D4D4D8 D2D2D6 9F9FA5 9E9EA4 9B9BA1 99999F A57E49 A17B47 9F7A47 906B3B 8D6A3A 8B6839 5E5E64 5C5C62 5B5B61 604423 5D4322', [
    '..aacbcdaddbda..',
    '..cfgfgehhegeq..',
    '..dfljsnklslgq..',
    '..ahmjslknsmeq..',
    '..cfinrkmjsigq..',
    '..agmkrmjnslgq..',
    '..dgmjrcdmslgq..',
    '..bgkmraoisigp..',
    '..dfljraplrngp..',
    '..cgmirmjmslgo..',
    '..cfjnskmkrkeq..',
    '..celirnimrleq..',
    '...bhnsnjmrho...',
    '....bfrinsep....',
    '.....dgfego.....',
    '......popp......',
  ]),
  // Corazón.
  heart: art('FFC8C4 E8221E A81512 1C0A0A', [
    '................',
    '..dddd....dddd..',
    '.dbbbbd..dbbbbd.',
    'dbaabbbddbbbbbbd',
    'dbaabbbbbbbbbbcd',
    'dbbbbbbbbbbbbbcd',
    'dbbbbbbbbbbbbbcd',
    'dbbbbbbbbbbbbccd',
    '.dbbbbbbbbbbbcd.',
    '..dbbbbbbbbbcd..',
    '...dbbbbbbbcd...',
    '....dbbbbbcd....',
    '.....dbbbcd.....',
    '......dbcd......',
    '.......dd.......',
    '................',
  ]),
  // Estrella del Nether.
  star: art('FFFFFF FEFEFE FDFDFD F7F17C F5EF7B AACED3 A9CDD2 A8CCD1 5F8B93 5E8991', [
    '.......ij.......',
    '.......gg.......',
    '..i...ibai...i..',
    '..hhi.fabf.jgf..',
    '...gaghabgfag...',
    '...ifbaaabagj...',
    '..jhgcaedachfi..',
    'ihaacaedddaaacfj',
    'ihccabddddaabcfj',
    '..jffccdecahfi..',
    '...jfcbcaaafj...',
    '...fafgcagfaf...',
    '..hhi.hbcf.ihf..',
    '..i...iabj...i..',
    '.......hh.......',
    '.......ij.......',
  ]),
  // Estandarte rojo.
  flag: art('F2F2F2 F1F1F1 EEEEEE EDEDED EBEBEB E8E8E8 8C693E 88673C BC4037 B83E36 AB332D A9322C A7322C A5312B 802420 7C2320 4C3519 6D1C1A', [
    '................',
    '.qgghgghggghghq.',
    '..kjlnnnknkjmo..',
    '..ilmlbceakmlr..',
    '..mnmbfaaackmp..',
    '..nmfcmedkbbio..',
    '..kifckabnffkr..',
    '..lkeabaedfdmo..',
    '..jmkfddfcbkkp..',
    '..nkknallbnnlr..',
    '..nkinnmkmnjko..',
    '..mkmlljmmnnko..',
    '..jnmmkmnlnlkr..',
    '..nkminnkninlo..',
    '..proroproropr..',
    '................',
  ]),
  // Cráneo de esqueleto, de 8×8.
  skull: art('E2E2E2 E0E0E0 DDDDDD DADADA C4C4C4 C1C1C1 BFBFBF AEAEAE ABABAB A9A9A9 8E8E8E 8A8A8A 3A3A3A', [
    'efifgfhe',
    'fjggehee',
    'jfdcddgh',
    'ebcdcadi',
    'fmmccmme',
    'jabklaci',
    'immmmmmi',
    'ehbbccif',
  ], 4),
  // Montaña nevada.
  mountain: art('FFFFFF D3E2EC 7DBB45 979797 8A8A8A 7C7C7C 5E9634 797979 6E6E6E 636363 7A5636', [
    '................',
    '.......aa.......',
    '.......aa.......',
    '......aaa.......',
    '......aaab......',
    '......adeb......',
    '.....aaeejb.....',
    '.....afddhbb....',
    '....eeefdhhb....',
    '....feffejjhh...',
    '...fdfeffihii...',
    '...ffdfedjhiih..',
    '..dfdfeeeijjjji.',
    '.cgkkeedejiikkg.',
    'cgkkkddefiijkkkc',
    'gkkkkddefihikkkg',
  ]),
  // Barco con su remo.
  boat: art('E4BF86 E1BC84 DDB982 CB9D62 C99C61 C79A60 C4975E B18651 AC824F 966F3F 926C3D 8C6839 896538 5E4424 5D4223 433928 443421 3C2D1C 2F2313 2E1F10 20170C', [
    '...........pbls.',
    '..........pals..',
    '.........pcms...',
    'u.......pbms...u',
    'nu.....pbls...un',
    'nfq...pams...rhn',
    'ndhrqpblsqqqriio',
    'ntegeamgdfeffgtn',
    'unttcmttttttttou',
    'undclefiedfifdnu',
    'uoalijkjikkjhknu',
    'pcamjjkkjkjkknu.',
    'cbmmnonnnoooou..',
    'cmmsuuuuuuuuu...',
    'lls.............',
    'ss..............',
  ]),
  // Catalejo.
  eye: art('E6FBF6 FFE18D FCDD8B F39C57 F19B57 EE9955 6DC5BB 6AC1B7 C66B33 C26931 A3645B 9E6159 2F7F86 7B4741 79453F 4B2312 492212', [
    '..........qccq..',
    '.........qfbggq.',
    '........qfcgaggp',
    '.......qffbhghmq',
    '......pddcfbhmmp',
    '......qidebebmq.',
    '.....pnieedbeq..',
    '....plnjjdfp....',
    '...plloojip.....',
    '..plknnopq......',
    '.piflnoq........',
    'qjfeioq.........',
    'qidiiq..........',
    '.qijp...........',
    '..qq............',
    '................',
  ]),
  // Llave de las cámaras de desafío.
  key: art('FB9F78 F89D77 F59B75 FF9637 A6ABA3 FC9235 A3A8A0 A1A69E CE6945 C96744 7C817A 7A7F78 2E2622 2D2521', [
    '.....mmmmmm.....',
    '....mkhegekm....',
    '....nemmmmhm....',
    '....mffmnddm....',
    '....mlemnelm....',
    '....mglehlgm....',
    '.....mkkkgn.....',
    '......majm......',
    '......mbim......',
    '......najm......',
    '......mcimmm....',
    '......majcim....',
    '......mbjnn.....',
    '......nbibim....',
    '......mmmnmm....',
    '................',
  ]),
  // Diamante.
  gem: art('FFFFFF FDFDFD 98FBED 97F9EB 95F7E9 94F5E7 40DACC 3FD7C9 3ED6C8 22AAA0 22A89E 22A69C 0F6464 0F6363', [
    '................',
    '.....nmmmmn.....',
    '...nnebieklmm...',
    '..meabegegjklm..',
    '.nfaafcdgcgijkm.',
    '.necbeiifdhijlm.',
    '.mkklidddfkklgn.',
    '.mifflihihjgiim.',
    '.niefeglilhgjjm.',
    '..mgeegkkglglm..',
    '..ngcdhllgklkm..',
    '...mgfgllgjln...',
    '....nhfhlijm....',
    '.....mgggjm.....',
    '......nnnm......',
    '................',
  ]),
  // Antorcha.
  torch: art('FAFDFF FFFAB0 F0F3F5 EDEFF1 FCF1AB F9EFA9 F4EAA5 F9CD4A F5CA49 DEC493 ECC246 DBA132 BC9663 E08947 CB952E B4905F D68244 B08D5D D28043 AD8A5B 936D44 8C6841 89663F 6A4B2C 66492B 4A331D 452F1B 332710 2E271C 2F2812 352315 261D13 1B140E', [
    '......BDDE......',
    '.....BlihnE.....',
    '....BokeghsE....',
    '....DhbdaekD....',
    '....DigcbgqE....',
    '....EqkffksE....',
    '.....EnhksE.....',
    '.....CjrpuC.....',
    '.....CpvvxF.....',
    '.....CpuyxF.....',
    '.....CtvuxF.....',
    '.....CtwxxF.....',
    '.....CrwuyF.....',
    '.....CmvxxF.....',
    '.....FxxAzG.....',
    '......FFGG......',
  ]),
};

const OWN = perLanguage(() => ({
  house: { label: t('Casa'), art: ART.house },
  chest: { label: t('Cofre'), art: ART.chest },
  bed: { label: t('Cama'), art: ART.bed },
  door: { label: t('Puerta'), art: ART.door },
  portal: { label: t('Portal'), art: ART.portal },
  wheat: { label: t('Trigo'), art: ART.wheat },
  tree: { label: t('Árbol'), art: ART.tree },
  pickaxe: { label: t('Pico'), art: ART.pickaxe },
  sword: { label: t('Espada'), art: ART.sword },
  shield: { label: t('Escudo'), art: ART.shield },
  heart: { label: t('Corazón'), art: ART.heart },
  star: { label: t('Estrella'), art: ART.star },
  flag: { label: t('Bandera'), art: ART.flag },
  skull: { label: t('Peligro'), art: ART.skull },
  mountain: { label: t('Montaña'), art: ART.mountain },
  boat: { label: t('Barco'), art: ART.boat },
  eye: { label: t('Vista'), art: ART.eye },
  key: { label: t('Llave'), art: ART.key },
  gem: { label: t('Gema'), art: ART.gem },
  torch: { label: t('Antorcha'), art: ART.torch },
  fence: { label: t('Valla'), art: UI_ICONS.zone },
}));

/** Las estructuras, en el orden de sus capas. También las que el motor no calcula: esas se marcan a mano. */
const STRUCTURES = perLanguage(() =>
  Object.fromEntries(
    LAYER_GROUPS()
      .flatMap((g) => g.types)
      // En los filtros cada portal en ruinas sale en su dimensión; aquí salen juntos.
      .map((type) => [`structure:${type}`, { label: type === 'ruined_portal_nether' ? t('Portal en ruinas del Nether') : typeInfo(type).label, art: structureArt(type) }]),
  ),
);

const LAYERS = perLanguage(() => ({
  'layer:spawn': { label: t('Spawn'), art: UI_ICONS.spawn },
  'layer:slime_chunks': { label: t('Chunks de slimes'), art: LAYER_PIXEL_ICONS.slime_chunks },
}));

/** Todos, por su llave. @type {() => Record<string, { label: string, art: import('./pixel-art.mjs').Art }>} */
export const MARKER_ICONS = perLanguage(() => ({ ...OWN(), ...STRUCTURES(), ...LAYERS() }));

/** Llaves de los íconos, en el orden en que salen para elegir. */
export const MARKER_ICON_IDS = perLanguage(() => Object.freeze(Object.keys(MARKER_ICONS())));

/**
 * Los mismos, por grupos, como salen para elegir. Los propios van primero y sin título.
 * @type {() => { id: string, label: string|null, icons: string[] }[]}
 */
export const MARKER_ICON_GROUPS = perLanguage(() => [
  { id: 'own', label: null, icons: Object.keys(OWN()) },
  { id: 'structures', label: t('Estructuras'), icons: Object.keys(STRUCTURES()) },
  { id: 'layers', label: t('En el mapa'), icons: Object.keys(LAYERS()) },
]);

export function isMarkerIcon(id) {
  return typeof id === 'string' && Object.hasOwn(MARKER_ICONS(), id);
}
