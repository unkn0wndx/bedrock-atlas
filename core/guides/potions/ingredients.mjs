// Lo que se le pone al puesto de destilado: de dónde sale en Bedrock, cómo se arma y dónde
// buscarlo en el mapa. De dónde sale cada dato: docs/guides/potions.md.

import { availability } from '../version.mjs';

/**
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', since?: string }} Place
 *   id: el nombre del motor. since: si ahí se consigue desde esa versión del juego.
 * @typedef {object} Craft
 * @property {number} makes   cuántos salen
 * @property {[singular: string, plural: string, amount: number][]} parts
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

/** @type {Readonly<Record<string, Ingredient>>} */
export const INGREDIENTS = Object.freeze({
  blaze_powder: {
    id: 'blaze_powder',
    label: 'Polvo de Blaze',
    from: 'Las varas las sueltan los Blaze, en la fortaleza del Nether.',
    craft: { makes: 2, parts: [['vara de Blaze', 'varas de Blaze', 1]] },
    places: [FORTRESS],
  },
  nether_wart: {
    id: 'nether_wart',
    label: 'Verruga del Nether',
    from: 'Crece junto a las escaleras de la fortaleza del Nether, y en algunos bastiones. Siémbrala en arena de almas para tener más.',
    places: [FORTRESS, inNether('structure', 'bastion_remnant', '1.16')],
  },
  redstone: { id: 'redstone', label: 'Polvo de redstone', from: 'Del mineral de redstone, muy abajo, cerca de la piedra base.' },
  glowstone_dust: { id: 'glowstone_dust', label: 'Polvo de piedra luminosa', from: 'Rompe piedra luminosa en los techos del Nether: da de 2 a 4 por bloque.' },
  gunpowder: {
    id: 'gunpowder',
    label: 'Pólvora',
    from: 'La sueltan los creepers. También hay en cofres de los templos del desierto.',
    places: [onSurface('structure', 'desert_pyramid')],
  },
  dragon_breath: {
    id: 'dragon_breath',
    label: 'Aliento de dragón',
    from: 'En el End: usa una botella vacía en la nube morada que deja la Dragona viva. Si ya la venciste, revívela con 4 cristales del End. Se llega por el portal de una fortaleza.',
    places: [onSurface('structure', 'stronghold')],
  },
  fermented_spider_eye: {
    id: 'fermented_spider_eye',
    label: 'Ojo de araña fermentado',
    from: 'El hongo sale en la sombra de los pantanos y en el Nether.',
    craft: {
      makes: 1,
      parts: [
        ['ojo de araña', 'ojos de araña', 1],
        ['hongo marrón', 'hongos marrones', 1],
        ['azúcar', 'azúcares', 1],
      ],
    },
    places: [onSurface('biome', 'swamp')],
  },
  spider_eye: { id: 'spider_eye', label: 'Ojo de araña', from: 'Lo suelta más o menos la mitad de las arañas que matas.' },
  sugar: {
    id: 'sugar',
    label: 'Azúcar',
    from: 'La caña crece pegada al agua; en los pantanos hay más.',
    craft: { makes: 1, parts: [['caña de azúcar', 'cañas de azúcar', 1]] },
    places: [onSurface('biome', 'swamp')],
  },
  rabbit_foot: {
    id: 'rabbit_foot',
    label: 'Pata de conejo',
    from: 'La suelta 1 de cada 10 conejos, más o menos.',
    places: [onSurface('biome', 'desert'), onSurface('biome', 'taiga')],
  },
  glistering_melon_slice: {
    id: 'glistering_melon_slice',
    label: 'Rodaja de sandía resplandeciente',
    from: 'Las sandías crecen en la selva.',
    craft: {
      makes: 1,
      parts: [
        ['rodaja de sandía', 'rodajas de sandía', 1],
        ['pepita de oro', 'pepitas de oro', 8],
      ],
    },
    places: [onSurface('biome', 'jungle')],
  },
  golden_carrot: {
    id: 'golden_carrot',
    label: 'Zanahoria de oro',
    from: 'Hay zanahorias en los huertos de las aldeas de llanura y, menos, en las de nieve. En las de desierto, sabana y taiga no.',
    craft: {
      makes: 1,
      parts: [
        ['zanahoria', 'zanahorias', 1],
        ['pepita de oro', 'pepitas de oro', 8],
      ],
    },
    places: [onSurface('structure', 'village')],
  },
  magma_cream: {
    id: 'magma_cream',
    label: 'Crema de magma',
    from: 'La sueltan los cubos de magma grandes y medianos. O júntala con 1 polvo de Blaze y 1 bola de slime.',
    places: [inNether('biome', 'basalt_deltas', '1.16'), inNether('biome', 'nether_wastes')],
  },
  ghast_tear: {
    id: 'ghast_tear',
    label: 'Lágrima de Ghast',
    from: 'La suelta la mitad de los Ghast. Que no caiga en la lava.',
    places: [inNether('biome', 'nether_wastes'), inNether('biome', 'soul_sand_valley', '1.16')],
  },
  pufferfish: {
    id: 'pufferfish',
    label: 'Pez globo',
    from: 'Nada en los océanos cálidos y tibios. También se pesca con caña.',
    places: [onSurface('biome', 'warm_ocean'), onSurface('biome', 'lukewarm_ocean')],
  },
  phantom_membrane: {
    id: 'phantom_membrane',
    label: 'Membrana de fantasma',
    from: 'La suelta la mitad de los fantasmas. Salen de noche si llevas 3 días sin dormir.',
    since: '1.6',
  },
  turtle_shell: {
    id: 'turtle_shell',
    label: 'Caparazón de tortuga',
    from: 'Cada tortuga bebé suelta 1 escama al crecer. Viven en las playas y se crían con pasto marino.',
    craft: { makes: 1, parts: [['escama de tortuga', 'escamas de tortuga', 5]] },
    places: [onSurface('biome', 'beach')],
    since: '1.5',
  },
  breeze_rod: {
    id: 'breeze_rod',
    label: 'Vara de vorágine',
    from: 'Cada Vorágine suelta 1 o 2, en las cámaras de desafío.',
    places: [onSurface('structure', 'trial_chambers')],
    since: '1.21',
  },
  cobweb: {
    id: 'cobweb',
    label: 'Telaraña',
    from: 'Hay muchas en las minas abandonadas. Córtalas con tijeras: con espada sueltan hilo.',
    places: [onSurface('structure', 'mineshaft')],
  },
  slime_block: {
    id: 'slime_block',
    label: 'Bloque de slime',
    from: 'Los slimes salen de noche en pantanos y manglares.',
    craft: { makes: 1, parts: [['bola de slime', 'bolas de slime', 9]] },
    places: [onSurface('biome', 'swamp'), onSurface('biome', 'mangrove_swamp', '1.19')],
  },
  stone: { id: 'stone', label: 'Piedra', from: 'Cuece adoquín en un horno.' },
  ice_ball: {
    id: 'ice_ball',
    label: 'Bola de hielo',
    from: 'La sueltan los zombis de escarcha, en lugares nevados y en las cuevas de hielo.',
    places: [onSurface('biome', 'snowy_plains'), onSurface('biome', 'ice_caves', '26.70')],
    since: '26.70',
    experiment: '26.60',
  },
});

export const INGREDIENT_IDS = Object.freeze(Object.keys(INGREDIENTS));

/** Los lugares del mapa donde se consigue en esa versión, sin `since`. */
export function placesIn(places, version) {
  return (places ?? []).filter((p) => availability(p, version) === 'yes').map(({ kind, id, dim }) => ({ kind, id, dim }));
}
