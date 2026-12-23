// Lo que la guía dice de cada mineral: por qué a esa altura, qué pico, qué suelta, qué biomas
// cambian algo y cómo minar ahí. Las alturas salen de distribution.mjs; aquí solo va lo que no
// se puede calcular. Fuentes: docs/guides/mining.md.

import { inVersion } from '../version.mjs';
import { aboveLava, bestHeights, hasOldHeights, shareAt, worldShape } from './distribution.mjs';
import { ORE_BIOMES, oreById } from './ores.mjs';

/** @typedef {import('./ores.mjs').Ore} Ore  @typedef {import('./ores.mjs').OreBiome} OreBiome */

/** "Y -59", sin que el número se vaya a otro renglón. */
export const yText = (y) => `Y\u00a0${y}`;
/** "Y 10 a 117", siempre junto. */
export const rangeText = ({ from, to }) => (from === to ? yText(from) : `${yText(from)}\u00a0a\u00a0${to}`);

const OLD = '1.17.99';
const NEW = '1.18';

/** El primer texto que toca en esa versión. */
const pick = (texts, version) => texts?.find((t) => inVersion(t, version))?.text ?? null;

/** @type {Record<string, { since?: string, until?: string, text: string }[]>} */
const WHY = {
  coal: [
    { since: NEW, text: 'Abajo casi no hay. Aumenta con la altura hasta Y\u00a096, y desde Y\u00a0136 vuelve a haber mucho.' },
    { until: OLD, text: 'Sale parejo desde la roca madre hasta Y\u00a0127.' },
  ],
  copper: [
    { since: NEW, text: 'Se junta alrededor de Y\u00a048 y va bajando hacia los dos lados.' },
    { until: OLD, text: 'Sale parejo desde la roca madre hasta Y\u00a063.' },
  ],
  iron: [
    { since: NEW, text: 'Tiene dos zonas: una bajo tierra, alrededor de Y\u00a016, y otra en las montañas más altas.' },
    { until: OLD, text: 'Sale parejo desde la roca madre hasta Y\u00a063.' },
  ],
  gold: [
    { since: NEW, text: 'Se junta alrededor de Y\u00a0-16. De Y\u00a0-48 para abajo hay un poco extra.' },
    { until: OLD, text: 'Sale parejo desde la roca madre hasta Y\u00a031.' },
  ],
  redstone: [
    { since: NEW, text: 'Mientras más abajo, más hay. Debajo de Y\u00a0-32 aumenta mucho.' },
    { until: OLD, text: 'Sale parejo, pero solo debajo de Y\u00a016. A Y\u00a011 quedas arriba de la lava.' },
  ],
  lapis: [
    { since: NEW, text: 'Se junta alrededor de Y\u00a00. Más lejos también hay, pero encerrado en la roca.' },
    { until: OLD, text: 'Se junta alrededor de Y\u00a015 y arriba de Y\u00a030 ya no hay.' },
  ],
  diamond: [
    { since: '1.20.30', text: 'Mientras más abajo, más hay, hasta la roca madre.' },
    { since: NEW, text: 'Mientras más abajo, más hay, hasta la roca madre. Desde la versión 1.20.30 salen más.' },
    { until: OLD, text: 'Sale parejo, pero solo debajo de Y\u00a016. A Y\u00a011 quedas arriba de la lava.' },
  ],
  emerald: [
    { since: NEW, text: 'Solo sale en las montañas. Mientras más alto, más hay.' },
    { until: OLD, text: 'Solo sale debajo de las montañas, de una en una y parejo hasta Y\u00a031.' },
  ],
  quartz: [{ text: 'Sale parejo en casi todo el Nether.' }],
  ancient_debris: [{ text: 'Se junta de Y\u00a08 a 23, y esta es la mitad de esa franja. Más arriba hay, pero muy regado.' }],
};

const WHY_IN_BIOME = {
  badlands: [
    { since: NEW, text: 'Aquí sale parejo desde Y\u00a032 hasta la cima, y mucho más que en otros biomas.' },
    { until: OLD, text: 'Aquí sale parejo de Y\u00a032 a 79, y mucho más que en otros biomas.' },
  ],
};

/** Por qué a esa altura, en una o dos frases. */
export function whyText(ore, version, biome = null) {
  const special = ORE_BIOMES[ore.id]?.changesHeights && biome ? pick(WHY_IN_BIOME[biome], version) : null;
  return special ?? pick(WHY[ore.id], version);
}

/** El pico más sencillo que sirve. El de oro mina rápido, pero solo saca lo que saca el de madera. */
export function pickText(ore, version) {
  const netherite = inVersion({ since: '1.16' }, version);
  if (ore.pick === 'wood') return 'Cualquiera, hasta el de madera.';
  if (ore.pick === 'stone') return 'De piedra o mejor. El de oro no sirve.';
  if (ore.pick === 'iron') return netherite ? 'De hierro, diamante o Netherita.' : 'De hierro o de diamante.';
  return 'De diamante o Netherita.';
}

const DROPS = {
  coal: [{ text: '1 carbón' }],
  copper: [{ since: NEW, text: 'De 2 a 5 de cobre crudo' }, { text: 'De 2 a 3 de cobre crudo' }],
  iron: [{ since: '1.17', text: '1 hierro crudo' }, { text: 'El bloque, para fundirlo' }],
  gold: [{ since: '1.17', text: '1 oro crudo' }, { text: 'El bloque, para fundirlo' }],
  redstone: [{ text: '4 o 5 de polvo de redstone' }],
  lapis: [{ since: '1.20.60', text: 'De 4 a 9 de lapislázuli' }, { text: 'De 4 a 8 de lapislázuli' }],
  diamond: [{ text: '1 diamante' }],
  emerald: [{ text: '1 esmeralda' }],
  quartz: [{ text: '1 cuarzo' }],
  ancient_debris: [{ text: 'El bloque, para fundirlo' }],
};

/** Qué suelta cada bloque sin encantamientos. */
export const dropText = (ore, version) => pick(DROPS[ore.id], version);

/** El hierro y el oro soltaban el bloque entero hasta la 1.17: Fortuna no les hacía nada. */
export function fortuneWorks(ore, version) {
  if (ore.id === 'ancient_debris') return false;
  return ore.id === 'iron' || ore.id === 'gold' ? inVersion({ since: '1.17' }, version) : true;
}

export function enchantText(ore, version) {
  if (!fortuneWorks(ore, version)) return 'Siempre suelta el bloque entero: Fortuna y Toque sedoso no cambian nada.';
  return 'Fortuna: suelta más. Con Toque sedoso te llevas el bloque entero y lo rompes después con Fortuna.';
}

const BIOME_TEXT = {
  coal: [{ since: NEW, text: 'En las montañas hay todavía más desde Y\u00a0128.' }],
  copper: [{ since: NEW, text: 'En las cuevas de espeleotemas las manchas son más grandes.' }],
  gold: [
    { since: NEW, text: 'En las tierras baldías hay mucho más, desde Y\u00a032 hasta la cima.' },
    { until: OLD, text: 'En las tierras baldías hay mucho más, de Y\u00a032 a 79.' },
  ],
  emerald: [
    { since: NEW, text: 'Solo en biomas de montaña: picos, laderas nevadas, arboledas, prados, arboledas de cerezos y colinas ventosas.' },
    { until: OLD, text: 'Solo en las montañas.' },
  ],
};

/** Qué cambia en algunos biomas, o null si da igual. */
export const biomeText = (ore, version) => pick(BIOME_TEXT[ore.id], version);

/** Algo más que conviene saber de ese mineral. */
const EXTRA = {
  gold: [{ since: '1.16', text: 'En el Nether también hay oro, de Y\u00a010 a 117, y suelta pepitas. Con Toque sedoso y un horno da el lingote entero. Al picarlo, los piglins cercanos se enojan.' }],
};
export const extraText = (ore, version) => pick(EXTRA[ore.id], version);

/**
 * La altura con la que empieza el dibujo. Si el mineral sale parejo, la que además deja otros:
 * a Y 11 (antes de la 1.18) hay diamantes, y a Y 15 en el Nether, escombros ancestrales.
 */
export function startHeight(ore, version, biome = ore.home ?? null) {
  const { main } = bestHeights(ore, version, biome);
  if (!main) return 0;
  const shared = ore.dim === 'nether' ? 15 : 11;
  const partner = oreById(ore.dim === 'nether' ? 'ancient_debris' : 'diamond');
  const useful = main.wide && main.from <= shared && shareAt(partner, shared, version) === 1;
  return useful ? shared : main.y;
}

/** Si la mejor altura pide un cerro: cuánto hay donde el terreno es plano. */
export function flatLand(ore, version, biome = ore.home ?? null) {
  const { sea } = worldShape(ore.dim, version);
  const { main } = bestHeights(ore, version, biome);
  return main && sea !== null && main.from > sea && !ore.home ? { y: sea, share: shareAt(ore, sea, version, biome) } : null;
}

const SPACING = 'Haz un túnel de 2 de alto y saca ramas a los lados. Con 6 bloques entre rama y rama avanzas más; con 2 o 3 casi no se te escapa nada.';
const WATER = 'Lleva una cubeta con agua y bloques a la mano: el agua apaga el fuego y endurece la lava, y un bloque tapa la fuga.';

/**
 * Cómo minar ahí, paso por paso.
 * @param {Ore} ore
 * @param {string|null} version
 * @param {OreBiome|null} [biome]
 * @returns {string[]}
 */
export function miningSteps(ore, version, biome = ore.home ?? null) {
  const old = hasOldHeights(version);
  if (ore.id === 'ancient_debris') {
    return [
      `Baja en escalera hasta ${yText(15)}, adentro del netherrack. El mar de lava llega a ${yText(worldShape('nether', version).lava)}.`,
      'Haz un túnel largo. Los escombros casi nunca quedan pegados al aire: en las cuevas es raro verlos.',
      'Con dinamita vas más rápido: pon una en el piso cada 5 bloques. No rompe los escombros.',
      'El agua desaparece en el Nether. Lleva bloques para tapar la lava y una poción de resistencia al fuego.',
    ];
  }
  if (ore.id === 'quartz') {
    return [
      'Camina y revisa las paredes: el cuarzo queda a la vista.',
      ...(inVersion({ since: '1.16' }, version) ? [`Si haces un túnel, que sea a ${yText(15)}: de paso salen escombros ancestrales.`] : []),
      'El agua desaparece en el Nether. Lleva bloques para tapar la lava.',
    ];
  }
  if (ore.id === 'emerald' && !old) {
    return ['Sube a una montaña y revisa sus paredes: las esmeraldas quedan a la vista.', 'Salen de una en una o en grupos muy chicos: fíjate en los bloques sueltos.', 'Si haces túneles, que sean cerca de la cima.'];
  }
  if (ore.id === 'coal' && !old) {
    return ['Revisa las paredes de los cerros y las montañas: ahí queda mucho a la vista.', 'Si bajas por otro mineral, junta el carbón antes de llegar a Y\u00a00: más abajo ya no hay.'];
  }
  const lava = aboveLava(ore, version, biome);
  const goal = lava?.y ?? startHeight(ore, version, biome);
  const { lava: lavaTop } = worldShape(ore.dim, version);
  const steps = [];
  if (goal === lavaTop + 1) steps.push(`Baja en escalera hasta ${yText(goal)}, nunca derecho hacia abajo. De ${yText(lavaTop)} para abajo las cuevas están llenas de lava.`);
  else steps.push(`Baja en escalera hasta ${yText(goal)}, nunca derecho hacia abajo: puedes caer en una cueva o en lava.`);
  steps.push(SPACING, WATER);
  if (!old && ore.id === 'diamond') steps.push('En las paredes de las cuevas salen menos que en un túnel. Donde hay agua sí conviene revisarlas.');
  if (!old && ore.id === 'gold' && biome !== 'badlands') steps.push('En las paredes de las cuevas sale menos que en un túnel.');
  if (!old && ore.id === 'iron') steps.push('¿Toba volcánica con hierro? Síguela: puede ser una veta enorme. Salen de Y\u00a0-60 a -8.');
  if (!old && ore.id === 'copper') steps.push('¿Granito con cobre? Síguelo: puede ser una veta enorme. Salen de Y\u00a00 a 50.');
  return steps;
}

/**
 * Lo guardado de esta guía: el último mineral que se vio.
 * @param {unknown} saved
 * @returns {{ ore: import('./ores.mjs').OreId }}
 */
export function cleanMining(saved) {
  return { ore: oreById(saved?.ore)?.id ?? 'diamond' };
}
