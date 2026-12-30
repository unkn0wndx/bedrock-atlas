// La pantalla de cada guía del juego (sus datos están en core/guides/registry.mjs).

import { GUIDE_ICON as achievements } from './achievements/icons.mjs';
import { GUIDE_ICON as adventure } from './adventure/icons.mjs';
import { GUIDE_ICON as enchanting } from './enchanting/icons.mjs';
import { GUIDE_ICON as farms } from './farms/icons.mjs';
import { GUIDE_ICON as horses } from './horses/icons.mjs';
import { GUIDE_ICON as loot } from './loot/icons.mjs';
import { GUIDE_ICON as mining } from './mining/icons.mjs';
import { GUIDE_ICON as pickaxes } from './pickaxes/icons.mjs';
import { GUIDE_ICON as potions } from './potions/icons.mjs';
import { GUIDE_ICON as villagers } from './villagers/icons.mjs';
import { GUIDE_ICON as whatsnew } from './whatsnew/icons.mjs';
import AchievementsGuide from './achievements/AchievementsGuide.jsx';
import AdventureGuide from './adventure/AdventureGuide.jsx';
import EnchantingGuide from './enchanting/EnchantingGuide.jsx';
import FarmsGuide from './farms/FarmsGuide.jsx';
import HorsesGuide from './horses/HorsesGuide.jsx';
import LootGuide from './loot/LootGuide.jsx';
import MiningGuide from './mining/MiningGuide.jsx';
import PickaxesGuide from './pickaxes/PickaxesGuide.jsx';
import PotionsGuide from './potions/PotionsGuide.jsx';
import VillagersGuide from './villagers/VillagersGuide.jsx';
import WhatsNewGuide from './whatsnew/WhatsNewGuide.jsx';

/**
 * @typedef {object} GuideProps
 * @property {import('../../../../core/api/contract.mjs').World|null} world
 * @property {object} params  con lo que se abre; cada guía dice qué entiende
 * @property {{ label: string, onReturn: () => void }} back  a donde se estaba: la lista, Inicio u otra guía
 * @property {(place: import('./kit/FindOnMap.jsx').MapPlace) => void} onFind  "Buscar en mi mapa"
 * @property {(tool: string) => void} onTool  abre una herramienta del mapa (ui/src/map/map-tools.mjs), en el Overworld
 * @property {(id: import('../../../../core/guides/registry.mjs').GuideId, params?: object, label?: string) => void} onOpenGuide  `label`:
 *   cómo se llama lo que se deja, para el botón de regreso; si no, el título de la guía
 * @property {() => void} onReviewGeneration  abre "Revisar el cambio" de este mundo, en Mis mundos
 */

/** @type {Record<import('../../../../core/guides/registry.mjs').GuideId, import('react').ComponentType<GuideProps>>} */
export const GUIDE_SCREENS = {
  potions: PotionsGuide,
  adventure: AdventureGuide,
  enchanting: EnchantingGuide,
  mining: MiningGuide,
  pickaxes: PickaxesGuide,
  villagers: VillagersGuide,
  horses: HorsesGuide,
  farms: FarmsGuide,
  loot: LootGuide,
  achievements: AchievementsGuide,
  whatsnew: WhatsNewGuide,
};

/** El ícono de cada guía, para Inicio y la lista de la Guía. */
export const GUIDE_ICONS = { potions, adventure, enchanting, mining, pickaxes, villagers, horses, farms, loot, achievements, whatsnew };
