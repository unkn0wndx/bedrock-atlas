// Los logros de Bedrock que dependen de encontrar un lugar. Son los de Bedrock: los avances de
// Java se llaman parecido y piden otra cosa. De dónde sale cada requisito: docs/guides/achievements.md.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * @typedef {'overworld'|'nether'|'end'} Dim
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: Dim }} Place  como FindOnMap
 *
 * @typedef {import('../version.mjs').InVersions & {
 *   id: string,
 *   place?: Place,          un bioma que hay que visitar; su nombre lo pone la pantalla
 *   loot?: string,          una plantilla de core/guides/loot/items.mjs
 *   easy?: true,            de los que se encuentran pronto
 * }} Stop
 *
 * @typedef {import('../version.mjs').InVersions & {
 *   id: string,
 *   title: string,          el nombre del logro
 *   en: string,             el que tiene en inglés, para encontrarlo en el juego
 *   how: string,            qué hay que hacer, con palabras propias
 *   note?: string,
 *   places?: Place[],
 *   words?: string,
 *   need?: number,          con `stops`: cuántas paradas pide
 *   stops?: Stop[],
 *   oneWorld?: true,        todas las paradas van en el mismo mundo
 *   guide?: { id: string, params: object, label: string },
 * }} Goal
 */

const biome = (id, dim = 'overworld') => ({ kind: 'biome', id, dim });
const structure = (id, dim = 'overworld') => ({ kind: 'structure', id, dim });
const biomeStop = (dim, more = {}) => (id) => ({ id, place: biome(id, dim), ...more });
const trimStop = (id) => ({ id: `${id}_trim`, loot: `${id}_trim` });

const EASY = ['plains', 'river', 'beach', 'forest', 'taiga', 'savanna', 'jungle', 'ocean', 'cold_ocean', 'lukewarm_ocean', 'sparse_jungle', 'sunflower_plains', 'birch_forest', 'bamboo_jungle', 'stony_shore', 'meadow'];
const REST = [
  'desert', 'swamp', 'dark_forest', 'snowy_plains', 'snowy_taiga', 'deep_ocean', 'flower_forest', 'windswept_hills', 'windswept_forest', 'windswept_gravelly_hills', 'windswept_savanna', 'savanna_plateau',
  'badlands', 'wooded_badlands', 'eroded_badlands', 'old_growth_birch_forest', 'old_growth_pine_taiga', 'old_growth_spruce_taiga', 'grove', 'snowy_slopes', 'jagged_peaks', 'frozen_peaks', 'stony_peaks',
  'frozen_river', 'snowy_beach', 'warm_ocean', 'deep_lukewarm_ocean', 'deep_cold_ocean', 'frozen_ocean', 'deep_frozen_ocean', 'ice_spikes', 'mushroom_fields', 'lush_caves', 'dripstone_caves',
];
const OCEANS = ['ocean', 'deep_ocean', 'lukewarm_ocean', 'deep_lukewarm_ocean', 'cold_ocean', 'deep_cold_ocean', 'warm_ocean', 'frozen_ocean', 'deep_frozen_ocean'];
const NETHER = ['nether_wastes', 'crimson_forest', 'warped_forest', 'soul_sand_valley', 'basalt_deltas'];

/** Los que piden varios lugares. @type {() => readonly Goal[]} */
export const COLLECTIONS = perLanguage(() => Object.freeze([
  {
    id: 'adventuring_time',
    title: t('Hora de aventuras'),
    en: 'Adventuring Time', // i18n: no se traduce
    how: t('Pisa 17 biomas distintos de la Superficie.'),
    note: t('Pueden ser de mundos distintos. Los del Nether y del End no cuentan.'),
    words: t('biomas visitar explorar diecisiete'),
    need: 17,
    stops: [
      ...EASY.map(biomeStop('overworld', { easy: true })),
      { id: 'cherry_grove', place: biome('cherry_grove'), easy: true, since: '1.20' },
      ...REST.map(biomeStop('overworld')),
      ...['mangrove_swamp', 'deep_dark'].map(biomeStop('overworld', { since: '1.19' })),
      { id: 'sulfur_caves', place: biome('sulfur_caves'), since: '26.30' },
      { id: 'ice_caves', place: biome('ice_caves'), since: '26.70' },
    ],
  },
  {
    id: 'seven_seas',
    title: t('Navega por los 7 mares'),
    en: 'Sail the 7 Seas', // i18n: no se traduce
    how: t('Visita los nueve océanos.'),
    note: t('Los nueve tienen que ser del mismo mundo.'),
    words: t('oceanos mares siete barco'),
    need: 9,
    oneWorld: true,
    stops: OCEANS.map(biomeStop('overworld')),
  },
  {
    id: 'hot_tourist',
    title: t('Destino turístico popular'),
    en: 'Hot tourist destination', // i18n: no se traduce
    how: t('Visita los cinco biomas del Nether.'),
    note: t('Pueden ser de mundos distintos.'),
    words: t('biomas nether visitar'),
    since: '1.16',
    need: 5,
    stops: NETHER.map(biomeStop('nether')),
  },
  {
    id: 'smithing_style',
    title: t('Herrería con estilo'),
    en: 'Smithing with style', // i18n: no se traduce
    how: t('Ponle a una armadura cada uno de estos ocho acabados, en la mesa de herrería.'),
    note: t('Cada plantilla se gasta al usarla. Aquí palomeas las que ya pusiste.'),
    words: t('plantillas armadura acabados'),
    since: '1.20',
    need: 8,
    stops: ['spire', 'snout', 'rib', 'ward', 'silence', 'vex', 'tide', 'wayfinder'].map(trimStop),
    guide: { id: 'loot', params: { view: 'trims' }, label: t('Ver dónde sale cada plantilla') },
  },
]));

export const DIMS = Object.freeze(['overworld', 'nether', 'end']);

/** Los que se cumplen en un lugar, de lo más fácil a lo más difícil. `dim`: a dónde hay que ir. @type {() => readonly (Goal & { dim: Dim })[]} */
export const SINGLES = perLanguage(() => Object.freeze([
  { id: 'ahoy', dim: 'overworld', title: t('¡Ah del barco!'), en: 'Ahoy!', how: t('Encuentra un naufragio.'), places: [structure('shipwreck')] }, // i18n: no se traduce
  { id: 'atlantis', dim: 'overworld', title: t('Atlantis?'), en: 'Atlantis?', how: t('Encuentra unas ruinas oceánicas.'), places: [structure('ocean_ruin')] }, // i18n: no se traduce
  { id: 'me_gold', dim: 'overworld', title: t('¡Mi oro!'), en: 'Me Gold!', how: t('Desentierra un tesoro enterrado y abre su cofre.'), places: [structure('buried_treasure')] }, // i18n: no se traduce
  { id: 'echolocation', dim: 'overworld', title: t('Ecoubicación'), en: 'Echolocation', how: t('Dale bacalao o salmón crudo a un delfín y síguelo hasta un tesoro.'), note: t('No hay delfines en los océanos fríos ni en los congelados.'), places: [biome('ocean'), biome('lukewarm_ocean')] }, // i18n: no se traduce
  { id: 'sound_of_music', dim: 'overworld', title: t('El dulce cantar'), en: 'Sound of Music', how: t('Pon un disco en un tocadiscos, en un prado.'), places: [biome('meadow')], since: '1.18' }, // i18n: no se traduce
  { id: 'cats', dim: 'overworld', title: t('Gatos a mansalva'), en: 'Plethora of Cats', how: t('Domestica veinte gatos callejeros con bacalao o salmón crudo.'), note: t('Salen en las aldeas. Pueden ser de mundos distintos.'), places: [structure('village')] }, // i18n: no se traduce
  { id: 'lion_hunter', dim: 'overworld', title: t('Cazador de leones'), en: 'Lion Hunter', how: t('Gánate la confianza de un ocelote con bacalao o salmón crudo.'), places: [biome('jungle')] }, // i18n: no se traduce
  { id: 'zoologist', dim: 'overworld', title: t('Zoólogo'), en: 'Zoologist', how: t('Cría dos pandas con bambú.'), note: t('Necesitan tener bambú plantado cerca.'), places: [biome('bamboo_jungle')] }, // i18n: no se traduce
  { id: 'llamas', dim: 'overworld', title: t('Me va la marcha'), en: 'So I Got That Going for Me', how: t('Haz una caravana de al menos cinco llamas: ponle una correa a una y las demás la siguen.'), places: [biome('windswept_hills'), biome('savanna')] }, // i18n: no se traduce
  { id: 'goat', dim: 'overworld', title: t('A flotar con la cabra'), en: 'Whatever Floats Your Goat', how: t('Sube una cabra a una barca y navega con ella.'), places: [biome('snowy_slopes'), biome('jagged_peaks'), biome('frozen_peaks')], since: '1.17' }, // i18n: no se traduce
  { id: 'axolotl', dim: 'overworld', title: t('¡El poder sanador de la amistad!'), en: 'The Healing Power of Friendship!', how: t('Pelea junto a un ajolote y gana: contra un ahogado o un guardián.'), note: t('Puedes llevártelo en una cubeta a donde haya con quién pelear.'), places: [biome('lush_caves')], since: '1.17' }, // i18n: no se traduce
  { id: 'froglights', dim: 'overworld', title: t('¡Nuestros poderes combinados!'), en: 'With Our Powers Combined!', how: t('Ten en tu inventario las tres luces de rana al mismo tiempo.'), note: t('Cada una sale cuando una rana de otro clima se come un cubo de magma pequeño. Las ranas salen en pantanos y manglares.'), places: [biome('swamp'), biome('mangrove_swamp')], since: '1.19' }, // i18n: no se traduce
  { id: 'careful_restoration', dim: 'overworld', title: t('Restauración cuidadosa'), en: 'Careful restoration', how: t('Haz un jarrón con cuatro fragmentos de cerámica, sin ladrillos.'), note: t('Los fragmentos salen al cepillar arena o grava sospechosa.'), places: [structure('desert_pyramid'), structure('trail_ruins'), structure('desert_well'), structure('ocean_ruin')], since: '1.20' }, // i18n: no se traduce
  { id: 'planting_past', dim: 'overworld', title: t('Plantar el pasado'), en: 'Planting the past', how: t('Planta una semilla de las que encuentra un rastreador.'), note: t('El huevo de rastreador sale en la arena sospechosa de las ruinas de océanos cálidos y tibios.'), places: [biome('warm_ocean'), biome('lukewarm_ocean')], since: '1.20', guide: { id: 'loot', params: { item: 'sniffer_egg' }, label: t('Ver dónde sale el huevo') } }, // i18n: no se traduce
  { id: 'heart_transplanter', dim: 'overworld', title: t('Trasplante de corazón'), en: 'Heart Transplanter', how: t('Pon un corazón de crepitante entre dos troncos de roble pálido, los tres en la misma dirección.'), places: [biome('pale_garden')], since: '1.21.50' }, // i18n: no se traduce
  { id: 'uh_oh', dim: 'overworld', title: t('¡Oh, no!'), en: 'Uh-oh.', how: t('Dale dinamita en la mano a un cubo de azufre.'), note: t('Si la recoge él solo del piso, no cuenta.'), places: [biome('sulfur_caves')], since: '26.30' }, // i18n: no se traduce
  { id: 'frostbite', dim: 'overworld', title: t('What goes around comes around'), en: 'What goes around comes around', how: t('Vence a un zombi de escarcha con una bola de hielo.'), places: [biome('ice_caves')], since: '26.70' }, // i18n: no se traduce
  { id: 'bad_feeling', dim: 'overworld', title: t('Tengo un mal presentimiento'), en: "I've got a bad feeling about this", how: t('Vence a un capitán saqueador, el que lleva el estandarte.'), places: [structure('pillager_outpost')] }, // i18n: no se traduce
  { id: 'attacked', dim: 'overworld', title: t('¡Nos atacan!'), en: "We're being attacked!", how: t('Empieza una invasión: entra a una aldea con Mal presagio.'), places: [structure('village')], guide: { id: 'adventure', params: { trip: 'raid' }, label: t('Prepararte para la invasión') } }, // i18n: no se traduce
  { id: 'birthday_song', dim: 'overworld', title: t('Canción de cumpleaños'), en: 'Birthday Song', how: t('Dale un pastel a un Allay, deja otro tirado cerca y toca un bloque de nota: tiene que soltarlo ahí.'), note: t('Hay Allays encerrados en algunos puestos de saqueadores y en las mansiones.'), places: [structure('pillager_outpost'), structure('mansion')], since: '1.19' }, // i18n: no se traduce
  { id: 'treasure_hunter', dim: 'overworld', title: t('Cazatesoros'), en: 'Treasure Hunter', how: t('Cómprale a un cartógrafo el mapa de un monumento o de una mansión y entra ahí con el mapa en la mano.'), note: t('Tiene que ser el lugar que marca ese mapa.'), places: [structure('village')], guide: { id: 'villagers', params: { job: 'cartographer' }, label: t('Ver qué vende el cartógrafo') } }, // i18n: no se traduce
  { id: 'let_it_go', dim: 'overworld', title: t('¡Suéltalo!'), en: 'Let It Go!', how: t('Camina sobre un océano profundo con unas botas con Paso helado.'), places: [biome('deep_ocean')] }, // i18n: no se traduce
  { id: 'deep_end', dim: 'overworld', title: t('En lo más profundo'), en: 'The Deep End', how: t('Vence a un guardián ancestral.'), places: [structure('monument')], guide: { id: 'adventure', params: { trip: 'monument' }, label: t('Prepararte para el monumento') } }, // i18n: no se traduce
  { id: 'dry_spell', dim: 'overworld', title: t('Hechizo de secar'), en: 'Dry Spell', how: t('Seca una esponja mojada en un horno y sácala.'), note: t('Cada guardián ancestral deja una.'), places: [structure('monument')] }, // i18n: no se traduce
  { id: 'feeling_ill', dim: 'overworld', title: t('Qué mal rollo'), en: 'Feeling Ill', how: t('Vence a un evocador.'), places: [structure('mansion')], guide: { id: 'adventure', params: { trip: 'mansion' }, label: t('Prepararte para la mansión') } }, // i18n: no se traduce
  { id: 'cheating_death', dim: 'overworld', title: t('Engañando a la muerte'), en: 'Cheating Death', how: t('Recibe un golpe mortal con un tótem de la inmortalidad en la mano.'), note: t('El tótem lo deja el evocador.'), places: [structure('mansion')] }, // i18n: no se traduce
  { id: 'revaulting', dim: 'overworld', title: t('Desbloqueo de la cámara'), en: 'Revaulting', how: t('Abre una bóveda siniestra con una llave de desafío siniestro.'), places: [structure('trial_chambers')], since: '1.21', guide: { id: 'adventure', params: { trip: 'trial_chambers' }, label: t('Prepararte para las cámaras') } }, // i18n: no se traduce
  { id: 'sneak_100', dim: 'overworld', title: t('Discreción 100'), en: 'Sneak 100', how: t('Pasa agachado junto a un sensor sculk sin activarlo.'), places: [structure('ancient_city'), biome('deep_dark')], since: '1.19' }, // i18n: no se traduce
  { id: 'it_spreads', dim: 'overworld', title: t('Se propaga'), en: 'It Spreads', how: t('Vence a una criatura que dé experiencia junto a un catalizador de sculk.'), places: [structure('ancient_city'), biome('deep_dark')], since: '1.19' }, // i18n: no se traduce
  { id: 'the_end', dim: 'overworld', title: t('¿El End?'), en: 'The End?', how: t('Activa el portal de una fortaleza y entra al End.'), places: [structure('stronghold')], guide: { id: 'adventure', params: { trip: 'end' }, label: t('Prepararte para el End') } }, // i18n: no se traduce

  { id: 'into_nether', dim: 'nether', title: t('Hacia el inframundo'), en: 'Into The Nether', how: t('Cruza un portal del Nether.'), note: t('Un portal en ruinas ya trae parte de la obsidiana.'), places: [structure('ruined_portal')], guide: { id: 'adventure', params: { trip: 'nether' }, label: t('Prepararte para el Nether') } }, // i18n: no se traduce
  { id: 'into_fire', dim: 'nether', title: t('El fuego eterno'), en: 'Into Fire', how: t('Recoge una vara de Blaze.'), places: [structure('fortress', 'nether')], guide: { id: 'adventure', params: { trip: 'fortress' }, label: t('Prepararte para la fortaleza') } }, // i18n: no se traduce
  { id: 'stay_hydrated', dim: 'nether', title: t('¡Mantente hidratado!'), en: 'Stay Hydrated!', how: t('Pon un Ghast seco dentro del agua.'), note: t('Está junto a los fósiles de este bioma.'), places: [biome('soul_sand_valley', 'nether')], since: '1.21.90' }, // i18n: no se traduce
  { id: 'the_beginning', dim: 'nether', title: t('¿El comienzo?'), en: 'The Beginning?', how: t('Invoca al Wither.'), note: t('Necesitas tres calaveras de esqueleto Wither, que salen en la fortaleza.'), places: [structure('fortress', 'nether')], guide: { id: 'adventure', params: { trip: 'wither' }, label: t('Prepararte para el Wither') } }, // i18n: no se traduce

  { id: 'great_view', dim: 'end', title: t('Qué buenas vistas hay aquí arriba'), en: 'Great View From Up Here', how: t('Sube 50 bloques flotando por los disparos de un Shulker.'), places: [structure('end_city', 'end')], guide: { id: 'adventure', params: { trip: 'end_city' }, label: t('Prepararte para la ciudad del End') } }, // i18n: no se traduce
  { id: 'super_sonic', dim: 'end', title: t('Supersónico'), en: 'Super Sonic', how: t('Con una elytra, cruza volando un hueco de un bloque a más de 40 metros por segundo.'), note: t('La elytra está en el barco de algunas ciudades del End. El hueco lo puedes hacer tú.'), places: [{ ...structure('end_city', 'end'), want: 'ship' }] }, // i18n: no se traduce
]));

/** @returns {Goal|null} */
export const goalById = (id) => [...COLLECTIONS(), ...SINGLES()].find((g) => g.id === id) ?? null;
