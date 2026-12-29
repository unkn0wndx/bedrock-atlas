// De dónde puede salir un objeto: cada tipo de cofre, bóveda, bloque para cepillar, trueque o
// criatura con su propia tabla en los archivos oficiales de Bedrock. `file` es esa tabla, dentro de
// behavior_pack/loot_tables: scripts/loot-tables.mjs la lee y escribe las probabilidades en
// tables.mjs. De dónde se sabe cuál es cuál: docs/guides/loot.md.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * @typedef {'chest'|'vault'|'dig'|'pot'|'mob'|'barter'|'fish'} SourceKind
 *   vault: se abre con llave. dig: arena o grava sospechosa, con el cepillo
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', want?: string }} Place  como FindOnMap
 *
 * @typedef {object} Source
 * @property {SourceKind} kind
 * @property {string} file
 * @property {string} group    dónde está (GROUPS)
 * @property {string} label    cuál de los de ahí
 * @property {string} [biome]  la tabla cambia dentro de ese bioma: así se calcula
 * @property {string[]} [only] solo se mira para estos objetos
 * @property {string} [want]   lo que tiene que haber adentro para que esté (WANTS de ui/src/map/inside.mjs)
 */

/** Todos los tipos, en el orden en que se muestran. */
export const KINDS = Object.freeze(['chest', 'vault', 'dig', 'pot', 'mob', 'barter', 'fish']);

const place = (dim, id) => ({ kind: 'structure', id, dim });
const biome = (dim, id) => ({ kind: 'biome', id, dim });

/**
 * Los lugares. `icon` es su estructura en el mapa; `places`, lo que se puede buscar. Sin `places`
 * la app no sabe dónde hay uno, y `note` lo dice.
 * @type {() => Record<string, { label: string, icon: string|null, places: Place[], note?: string }>}
 */
export const GROUPS = perLanguage(() => Object.freeze({
  ancient_city: { label: t('Ciudad antigua'), icon: 'ancient_city', places: [place('overworld', 'ancient_city')] },
  trial_chambers: { label: t('Cámaras de desafío'), icon: 'trial_chambers', places: [place('overworld', 'trial_chambers')] },
  stronghold: { label: t('Fortaleza'), icon: 'stronghold', places: [place('overworld', 'stronghold')] },
  mansion: { label: t('Mansión del bosque'), icon: 'mansion', places: [place('overworld', 'mansion')] },
  desert_pyramid: { label: t('Templo del desierto'), icon: 'desert_pyramid', places: [place('overworld', 'desert_pyramid')] },
  jungle_pyramid: { label: t('Templo de la selva'), icon: 'jungle_pyramid', places: [place('overworld', 'jungle_pyramid')] },
  igloo: { label: t('Iglú'), icon: 'igloo', places: [place('overworld', 'igloo')] },
  pillager_outpost: { label: t('Puesto de saqueadores'), icon: 'pillager_outpost', places: [place('overworld', 'pillager_outpost')] },
  village: { label: t('Aldea'), icon: 'village', places: [place('overworld', 'village')] },
  mineshaft: { label: t('Mina abandonada'), icon: 'mineshaft', places: [place('overworld', 'mineshaft')] },
  shipwreck: { label: t('Naufragio'), icon: 'shipwreck', places: [place('overworld', 'shipwreck')] },
  ocean_ruin: { label: t('Ruinas oceánicas'), icon: 'ocean_ruin', places: [place('overworld', 'ocean_ruin')] },
  warm_ocean_ruin: { label: t('Ruinas de un océano cálido'), icon: 'ocean_ruin', places: [biome('overworld', 'warm_ocean'), biome('overworld', 'lukewarm_ocean')], note: t('El mapa no distingue estas ruinas de las demás: busca el bioma y mira las que caen ahí.') },
  buried_treasure: { label: t('Tesoro enterrado'), icon: 'buried_treasure', places: [place('overworld', 'buried_treasure')] },
  trail_ruins: { label: t('Ruinas de un camino'), icon: 'trail_ruins', places: [place('overworld', 'trail_ruins')] },
  monument: { label: t('Monumento oceánico'), icon: 'monument', places: [place('overworld', 'monument')] },
  abandoned_camp: { label: t('Campamento abandonado'), icon: 'abandoned_camp', places: [place('overworld', 'abandoned_camp')] },
  ruined_portal: { label: t('Portal en ruinas'), icon: 'ruined_portal', places: [place('overworld', 'ruined_portal'), place('nether', 'ruined_portal_nether')] },
  dungeon: { label: t('Mazmorra'), icon: 'dungeon', places: [place('overworld', 'dungeon')], note: t('El mapa marca las posibles: puede que alguna no exista, y le faltan muchas.') },
  bastion_remnant: { label: t('Bastión en ruinas'), icon: 'bastion_remnant', places: [place('nether', 'bastion_remnant')] },
  fortress: { label: t('Fortaleza del Nether'), icon: 'fortress', places: [place('nether', 'fortress')] },
  end_city: { label: t('Ciudad del End'), icon: 'end_city', places: [place('end', 'end_city')] },
  piglins: { label: t('Trueque con piglins'), icon: null, places: [biome('nether', 'nether_wastes'), biome('nether', 'crimson_forest')] },
  drowned: { label: t('Ahogados'), icon: null, places: [biome('overworld', 'ocean')] },
  creeper: { label: t('Creepers'), icon: null, places: [] },
  ghast: { label: t('Ghasts'), icon: null, places: [biome('nether', 'soul_sand_valley'), biome('nether', 'basalt_deltas')] },
  zombie: { label: t('Zombi bebé montado en un pollo'), icon: null, places: [] },
  fishing: { label: t('Pescar'), icon: null, places: [] },
}));

const VILLAGE = 'chests/village/village_';
const TRIAL = 'chests/trial_chambers/';

/** @type {() => Record<string, Source>} */
export const SOURCES = perLanguage(() => Object.freeze({
  ancient_city: { kind: 'chest', file: 'chests/ancient_city.json', group: 'ancient_city', label: t('Cofre') },
  stronghold_corridor: { kind: 'chest', file: 'chests/stronghold_corridor.json', group: 'stronghold', label: t('Cofre de un altar') },
  stronghold_crossing: { kind: 'chest', file: 'chests/stronghold_crossing.json', group: 'stronghold', label: t('Cofre del almacén') },
  stronghold_library: { kind: 'chest', file: 'chests/stronghold_library.json', group: 'stronghold', label: t('Cofre de la biblioteca') },
  mansion: { kind: 'chest', file: 'chests/woodland_mansion.json', group: 'mansion', label: t('Cofre') },
  desert_pyramid: { kind: 'chest', file: 'chests/desert_pyramid.json', group: 'desert_pyramid', label: t('Cofre') },
  jungle_pyramid: { kind: 'chest', file: 'chests/jungle_temple.json', group: 'jungle_pyramid', label: t('Cofre') },
  igloo: { kind: 'chest', file: 'chests/igloo_chest.json', group: 'igloo', label: t('Cofre del sótano'), want: 'basement' },
  pillager_outpost: { kind: 'chest', file: 'chests/pillager_outpost.json', group: 'pillager_outpost', label: t('Cofre') },
  mineshaft: { kind: 'chest', file: 'chests/abandoned_mineshaft.json', group: 'mineshaft', label: t('Vagón con cofre') },
  mineshaft_sulfur: { kind: 'chest', file: 'chests/abandoned_mineshaft.json', group: 'mineshaft', label: t('Vagón con cofre, en las cuevas de azufre'), biome: 'sulfur_caves', only: ['disc_bounce'] },
  shipwreck_map: { kind: 'chest', file: 'chests/shipwreck.json', group: 'shipwreck', label: t('Cofre del mapa') },
  shipwreck_supply: { kind: 'chest', file: 'chests/shipwrecksupply.json', group: 'shipwreck', label: t('Cofre de provisiones') },
  shipwreck_treasure: { kind: 'chest', file: 'chests/shipwrecktreasure.json', group: 'shipwreck', label: t('Cofre del tesoro') },
  ocean_ruin_big: { kind: 'chest', file: 'chests/underwater_ruin_big.json', group: 'ocean_ruin', label: t('Cofre de una ruina grande') },
  ocean_ruin_small: { kind: 'chest', file: 'chests/underwater_ruin_small.json', group: 'ocean_ruin', label: t('Cofre de una ruina chica') },
  buried_treasure: { kind: 'chest', file: 'chests/buriedtreasure.json', group: 'buried_treasure', label: t('Cofre') },
  ruined_portal: { kind: 'chest', file: 'chests/ruined_portal.json', group: 'ruined_portal', label: t('Cofre') },
  dungeon: { kind: 'chest', file: 'chests/simple_dungeon.json', group: 'dungeon', label: t('Cofre') },
  camp_common: { kind: 'chest', file: 'chests/abandoned_camp_common_chest.json', group: 'abandoned_camp', label: t('Cofre') },
  camp_barrel: { kind: 'chest', file: 'barrels/abandoned_camp_barrel.json', group: 'abandoned_camp', label: t('Barril') },
  village_weaponsmith: { kind: 'chest', file: `${VILLAGE}weaponsmith.json`, group: 'village', label: t('Cofre del herrero de armas'), want: 'weaponsmith' },
  village_tannery: { kind: 'chest', file: `${VILLAGE}tannery.json`, group: 'village', label: t('Cofre del curtidor') },
  village_cartographer: { kind: 'chest', file: `${VILLAGE}cartographer.json`, group: 'village', label: t('Cofre del cartógrafo') },
  village_plains: { kind: 'chest', file: `${VILLAGE}plains_house.json`, group: 'village', label: t('Casa de las llanuras') },
  village_desert: { kind: 'chest', file: `${VILLAGE}desert_house.json`, group: 'village', label: t('Casa del desierto') },
  village_savanna: { kind: 'chest', file: `${VILLAGE}savanna_house.json`, group: 'village', label: t('Casa de la sabana') },
  village_taiga: { kind: 'chest', file: `${VILLAGE}taiga_house.json`, group: 'village', label: t('Casa de la taiga') },
  village_snowy: { kind: 'chest', file: `${VILLAGE}snowy_house.json`, group: 'village', label: t('Casa de la nieve') },
  bastion_treasure: { kind: 'chest', file: 'chests/bastion_treasure.json', group: 'bastion_remnant', label: t('Cofre de la sala del tesoro'), want: 'treasure' },
  bastion_bridge: { kind: 'chest', file: 'chests/bastion_bridge.json', group: 'bastion_remnant', label: t('Cofre del puente'), want: 'bridge' },
  bastion_stable: { kind: 'chest', file: 'chests/bastion_hoglin_stable.json', group: 'bastion_remnant', label: t('Cofre de los establos de hoglins'), want: 'hoglin_stable' },
  bastion_other: { kind: 'chest', file: 'chests/bastion_other.json', group: 'bastion_remnant', label: t('Los demás cofres') },
  fortress: { kind: 'chest', file: 'chests/nether_bridge.json', group: 'fortress', label: t('Cofre') },
  end_city: { kind: 'chest', file: 'chests/end_city_treasure.json', group: 'end_city', label: t('Cofre') },

  trial_vault: { kind: 'vault', file: `${TRIAL}reward.json`, group: 'trial_chambers', label: t('Bóveda, con una llave de desafío') },
  trial_ominous: { kind: 'vault', file: `${TRIAL}reward_ominous.json`, group: 'trial_chambers', label: t('Bóveda siniestra, con su propia llave') },
  trial_pot: { kind: 'pot', file: 'pots/trial_chambers/corridor.json', group: 'trial_chambers', label: t('Jarrón de un pasillo: rómpelo') },
  trail_ruins: { kind: 'dig', file: 'entities/trail_ruins_brushable_block_rare.json', group: 'trail_ruins', label: t('Grava sospechosa, si te toca la rara: se ve igual que la común') },
  warm_ocean_ruin: { kind: 'dig', file: 'entities/warm_ocean_ruins_brushable_block.json', group: 'warm_ocean_ruin', label: t('Arena sospechosa') },
  elder_guardian: { kind: 'mob', file: 'entities/elder_guardian.json', group: 'monument', label: t('Guardián ancestral') },
  evoker: { kind: 'mob', file: 'entities/evocation_illager.json', group: 'mansion', label: t('Evocador. También sale en las invasiones') },
  wither_skeleton: { kind: 'mob', file: 'entities/wither_skeleton.json', group: 'fortress', label: t('Esqueleto de Wither') },
  shulker: { kind: 'mob', file: 'entities/shulker.json', group: 'end_city', label: t('Shulker') },
  drowned: { kind: 'mob', file: 'entities/drowned_equipment.json', group: 'drowned', label: t('Se ve: lo lleva en la mano') },
  creeper: { kind: 'mob', file: 'entities/creeper.json', group: 'creeper', label: t('Si lo mata la flecha de un esqueleto') },
  ghast: { kind: 'mob', file: 'entities/ghast.json', group: 'ghast', label: t('Si lo matas con su propia bola de fuego') },
  zombie: { kind: 'mob', file: 'entities/zombie.json', group: 'zombie', label: t('Si lo matas tú o tu lobo') },
  barter: { kind: 'barter', file: 'entities/piglin_barter.json', group: 'piglins', label: t('Dales lingotes de oro') },
  fishing: { kind: 'fish', file: 'gameplay/fishing.json', group: 'fishing', label: t('Sin encantamientos en la caña') },
}));
