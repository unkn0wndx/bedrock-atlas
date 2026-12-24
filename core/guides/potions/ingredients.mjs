// Lo que se le pone al puesto de destilado: de dónde sale en Bedrock, cómo se arma y dónde
// buscarlo en el mapa. De dónde sale cada dato: docs/guides/potions.md.

import { availability } from '../version.mjs';
import { perLanguage, t, tn } from '../../i18n/index.mjs';

/**
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', since?: string }} Place
 *   id: el nombre del motor. since: si ahí se consigue desde esa versión del juego.
 * @typedef {object} Craft
 * @property {number} makes   cuántos salen
 * @property {[text: (n: number) => string, amount: number][]} parts  text: esa cantidad, ya escrita
 *
 * @typedef {object} Ingredient
 * @property {string} id
 * @property {string} label    como lo llama el juego en es_MX
 * @property {string} from     de dónde sale, en una o dos frases cortas
 * @property {Craft} [craft]   si se arma en la mesa de trabajo
 * @property {Place[]} [places]
 * @property {string} [since]
 * @property {string} [experiment]
 */

const inNether = (kind, id, since) => ({ kind, id, dim: 'nether', ...(since && { since }) });
const onSurface = (kind, id, since) => ({ kind, id, dim: 'overworld', ...(since && { since }) });
const FORTRESS = inNether('structure', 'fortress');
const goldNuggets = (n) => tn(n, '{n} pepita de oro', '{n} pepitas de oro');

/** @type {() => Readonly<Record<string, Ingredient>>} */
export const INGREDIENTS = perLanguage(() => Object.freeze({
  blaze_powder: {
    id: 'blaze_powder',
    label: t('Polvo de Blaze'),
    from: t('Las varas las sueltan los Blaze, en la fortaleza del Nether.'),
    craft: { makes: 2, parts: [[(n) => tn(n, '{n} vara de Blaze', '{n} varas de Blaze'), 1]] },
    places: [FORTRESS],
  },
  nether_wart: {
    id: 'nether_wart',
    label: t('Verruga del Nether'),
    from: t('Crece junto a las escaleras de la fortaleza del Nether, y en algunos bastiones. Siémbrala en arena de almas para tener más.'),
    places: [FORTRESS, inNether('structure', 'bastion_remnant', '1.16')],
  },
  redstone: { id: 'redstone', label: t('Polvo de redstone'), from: t('Del mineral de redstone, muy abajo, cerca de la piedra base.') },
  glowstone_dust: { id: 'glowstone_dust', label: t('Polvo de piedra luminosa'), from: t('Rompe piedra luminosa en los techos del Nether: da de 2 a 4 por bloque.') },
  gunpowder: {
    id: 'gunpowder',
    label: t('Pólvora'),
    from: t('La sueltan los creepers. También hay en cofres de los templos del desierto.'),
    places: [onSurface('structure', 'desert_pyramid')],
  },
  dragon_breath: {
    id: 'dragon_breath',
    label: t('Aliento de dragón'),
    from: t('En el End: usa una botella vacía en la nube morada que deja la Dragona viva. Si ya la venciste, revívela con 4 cristales del End. Se llega por el portal de una fortaleza.'),
    places: [onSurface('structure', 'stronghold')],
  },
  fermented_spider_eye: {
    id: 'fermented_spider_eye',
    label: t('Ojo de araña fermentado'),
    from: t('El hongo sale en la sombra de los pantanos y en el Nether.'),
    craft: {
      makes: 1,
      parts: [
        [(n) => tn(n, '{n} ojo de araña', '{n} ojos de araña'), 1],
        [(n) => tn(n, '{n} hongo marrón', '{n} hongos marrones'), 1],
        [(n) => tn(n, '{n} azúcar', '{n} azúcares'), 1],
      ],
    },
    places: [onSurface('biome', 'swamp')],
  },
  spider_eye: { id: 'spider_eye', label: t('Ojo de araña'), from: t('Lo suelta más o menos la mitad de las arañas que matas.') },
  sugar: {
    id: 'sugar',
    label: t('Azúcar'),
    from: t('La caña crece pegada al agua; en los pantanos hay más.'),
    craft: { makes: 1, parts: [[(n) => tn(n, '{n} caña de azúcar', '{n} cañas de azúcar'), 1]] },
    places: [onSurface('biome', 'swamp')],
  },
  rabbit_foot: {
    id: 'rabbit_foot',
    label: t('Pata de conejo'),
    from: t('La suelta 1 de cada 10 conejos, más o menos.'),
    places: [onSurface('biome', 'desert'), onSurface('biome', 'taiga')],
  },
  glistering_melon_slice: {
    id: 'glistering_melon_slice',
    label: t('Rodaja de sandía resplandeciente'),
    from: t('Las sandías crecen en la selva.'),
    craft: {
      makes: 1,
      parts: [
        [(n) => tn(n, '{n} rodaja de sandía', '{n} rodajas de sandía'), 1],
        [goldNuggets, 8],
      ],
    },
    places: [onSurface('biome', 'jungle')],
  },
  golden_carrot: {
    id: 'golden_carrot',
    label: t('Zanahoria de oro'),
    from: t('Hay zanahorias en los huertos de las aldeas de llanura y, menos, en las de nieve. En las de desierto, sabana y taiga no.'),
    craft: {
      makes: 1,
      parts: [
        [(n) => tn(n, '{n} zanahoria', '{n} zanahorias'), 1],
        [goldNuggets, 8],
      ],
    },
    places: [onSurface('structure', 'village')],
  },
  magma_cream: {
    id: 'magma_cream',
    label: t('Crema de magma'),
    from: t('La sueltan los cubos de magma grandes y medianos. O júntala con 1 polvo de Blaze y 1 bola de slime.'),
    places: [inNether('biome', 'basalt_deltas', '1.16'), inNether('biome', 'nether_wastes')],
  },
  ghast_tear: {
    id: 'ghast_tear',
    label: t('Lágrima de Ghast'),
    from: t('La suelta la mitad de los Ghast. Que no caiga en la lava.'),
    places: [inNether('biome', 'nether_wastes'), inNether('biome', 'soul_sand_valley', '1.16')],
  },
  pufferfish: {
    id: 'pufferfish',
    label: t('Pez globo'),
    from: t('Nada en los océanos cálidos y tibios. También se pesca con caña.'),
    places: [onSurface('biome', 'warm_ocean'), onSurface('biome', 'lukewarm_ocean')],
  },
  phantom_membrane: {
    id: 'phantom_membrane',
    label: t('Membrana de fantasma'),
    from: t('La suelta la mitad de los fantasmas. Salen de noche si llevas 3 días sin dormir.'),
    since: '1.6',
  },
  turtle_shell: {
    id: 'turtle_shell',
    label: t('Caparazón de tortuga'),
    from: t('Cada tortuga bebé suelta 1 escama al crecer. Viven en las playas y se crían con pasto marino.'),
    craft: { makes: 1, parts: [[(n) => tn(n, '{n} escama de tortuga', '{n} escamas de tortuga'), 5]] },
    places: [onSurface('biome', 'beach')],
    since: '1.5',
  },
  breeze_rod: {
    id: 'breeze_rod',
    label: t('Vara de vorágine'),
    from: t('Cada Vorágine suelta 1 o 2, en las cámaras de desafío.'),
    places: [onSurface('structure', 'trial_chambers')],
    since: '1.21',
  },
  cobweb: {
    id: 'cobweb',
    label: t('Telaraña'),
    from: t('Hay muchas en las minas abandonadas. Córtalas con tijeras: con espada sueltan hilo.'),
    places: [onSurface('structure', 'mineshaft')],
  },
  slime_block: {
    id: 'slime_block',
    label: t('Bloque de slime'),
    from: t('Los slimes salen de noche en pantanos y manglares.'),
    craft: { makes: 1, parts: [[(n) => tn(n, '{n} bola de slime', '{n} bolas de slime'), 9]] },
    places: [onSurface('biome', 'swamp'), onSurface('biome', 'mangrove_swamp', '1.19')],
  },
  stone: { id: 'stone', label: t('Piedra'), from: t('Cuece adoquín en un horno.') },
  ice_ball: {
    id: 'ice_ball',
    label: t('Bola de hielo'),
    from: t('La sueltan los zombis de escarcha, en lugares nevados y en las cuevas de hielo.'),
    places: [onSurface('biome', 'snowy_plains'), onSurface('biome', 'ice_caves', '26.70')],
    since: '26.70',
    experiment: '26.60',
  },
}));

export const INGREDIENT_IDS = perLanguage(() => Object.freeze(Object.keys(INGREDIENTS())));

/** Los lugares del mapa donde se consigue en esa versión, sin `since`. */
export function placesIn(places, version) {
  return (places ?? []).filter((p) => availability(p, version) === 'yes').map(({ kind, id, dim }) => ({ kind, id, dim }));
}
