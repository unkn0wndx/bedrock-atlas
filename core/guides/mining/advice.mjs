// Lo que la guía dice de cada mineral: por qué a esa altura, qué pico, qué suelta, qué biomas
// cambian algo y cómo minar ahí. Las alturas salen de distribution.mjs; aquí solo va lo que no
// se puede calcular. Fuentes: docs/guides/mining.md.

import { picksFor } from '../pickaxes/plan.mjs';
import { inVersion } from '../version.mjs';
import { aboveLava, bestHeights, hasOldHeights, shareAt, worldShape } from './distribution.mjs';
import { ALL_ORES, ORE_BIOMES, oreById } from './ores.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

/** @typedef {import('./ores.mjs').Ore} Ore  @typedef {import('./ores.mjs').OreBiome} OreBiome */

/** "Y -59", sin que el número se vaya a otro renglón. */
export const yText = (y) => `Y\u00a0${y}`;
/** "Y 10 a 117", siempre junto. */
export const rangeText = ({ from, to }) => (from === to ? yText(from) : t('Y {from} a {to}', { from, to }).replaceAll(' ', '\u00a0'));

const OLD = '1.17.99';
const NEW = '1.18';

/** El primer texto que toca en esa versión. */
const pick = (texts, version) => texts?.find((entry) => inVersion(entry, version))?.text ?? null;

/** @type {() => Record<string, { since?: string, until?: string, text: string }[]>} */
const WHY = perLanguage(() => ({
  coal: [
    { since: NEW, text: t('Abajo casi no hay. Aumenta con la altura hasta Y 96, y desde Y 136 vuelve a haber mucho.') },
    { until: OLD, text: t('Sale parejo desde la roca madre hasta Y 127.') },
  ],
  copper: [
    { since: NEW, text: t('Se junta alrededor de Y 48 y va bajando hacia los dos lados.') },
    { until: OLD, text: t('Sale parejo desde la roca madre hasta Y 63.') },
  ],
  iron: [
    { since: NEW, text: t('Tiene dos zonas: una bajo tierra, alrededor de Y 16, y otra en las montañas más altas.') },
    { until: OLD, text: t('Sale parejo desde la roca madre hasta Y 63.') },
  ],
  gold: [
    { since: NEW, text: t('Se junta alrededor de Y -16. De Y -48 para abajo hay un poco extra.') },
    { until: OLD, text: t('Sale parejo desde la roca madre hasta Y 31.') },
  ],
  redstone: [
    { since: NEW, text: t('Mientras más abajo, más hay. Debajo de Y -32 aumenta mucho.') },
    { until: OLD, text: t('Sale parejo, pero solo debajo de Y 16. A Y 11 quedas arriba de la lava.') },
  ],
  lapis: [
    { since: NEW, text: t('Se junta alrededor de Y 0. Más lejos también hay, pero encerrado en la roca.') },
    { until: OLD, text: t('Se junta alrededor de Y 15 y arriba de Y 30 ya no hay.') },
  ],
  diamond: [
    { since: '1.20.30', text: t('Mientras más abajo, más hay, hasta la roca madre.') },
    { since: NEW, text: t('Mientras más abajo, más hay, hasta la roca madre. Desde la versión 1.20.30 salen más.') },
    { until: OLD, text: t('Sale parejo, pero solo debajo de Y 16. A Y 11 quedas arriba de la lava.') },
  ],
  emerald: [
    { since: NEW, text: t('Solo sale en las montañas. Mientras más alto, más hay.') },
    { until: OLD, text: t('Solo sale debajo de las montañas, de una en una y parejo hasta Y 31.') },
  ],
  quartz: [{ text: t('Sale parejo en casi todo el Nether.') }],
  ancient_debris: [{ text: t('Se junta de Y 8 a 23, y esta es la mitad de esa franja. Más arriba hay, pero muy regado.') }],
}));

const WHY_IN_BIOME = perLanguage(() => ({
  badlands: [
    { since: NEW, text: t('Aquí sale parejo desde Y 32 hasta la cima, y mucho más que en otros biomas.') },
    { until: OLD, text: t('Aquí sale parejo de Y 32 a 79, y mucho más que en otros biomas.') },
  ],
}));

/** Por qué a esa altura, en una o dos frases. */
export function whyText(ore, version, biome = null) {
  const special = ORE_BIOMES[ore.id]?.changesHeights && biome ? pick(WHY_IN_BIOME()[biome], version) : null;
  return special ?? pick(WHY()[ore.id], version);
}

/** Los picos de esa versión con los que un mineral suelta algo, del más sencillo al mejor. */
export const picksForOre = (ore, version) => picksFor({ tier: ore.pick }, version);

/** Con qué picos sale. El de oro mina rápido, pero solo saca lo que saca el de madera. */
export function pickText(ore, version) {
  const has = (id) => picksForOre(ore, version).some((p) => p.id === id);
  if (ore.pick === 'wood') return t('Cualquiera, hasta el de madera.');
  if (ore.pick === 'stone') return has('copper') ? t('De piedra, de cobre o mejor. El de oro no sirve.') : t('De piedra o mejor. El de oro no sirve.');
  if (ore.pick === 'iron') return has('netherite') ? t('De hierro, diamante o Netherita.') : t('De hierro o de diamante.');
  return t('De diamante o Netherita.');
}

/** Lo que confunde de los picos de cobre y de oro: su nivel no es el que parece. */
export function pickNote(version) {
  return picksFor({ tier: 'stone' }, version).some((p) => p.id === 'copper')
    ? t('El pico de cobre saca lo mismo que el de piedra. El de oro, solo lo mismo que el de madera.')
    : t('El pico de oro solo saca lo mismo que el de madera.');
}

const DROPS = perLanguage(() => ({
  coal: [{ text: t('1 carbón') }],
  copper: [{ since: NEW, text: t('De 2 a 5 de cobre crudo') }, { text: t('De 2 a 3 de cobre crudo') }],
  iron: [{ since: '1.17', text: t('1 hierro crudo') }, { text: t('El bloque, para fundirlo') }],
  gold: [{ since: '1.17', text: t('1 oro crudo') }, { text: t('El bloque, para fundirlo') }],
  redstone: [{ text: t('4 o 5 de polvo de redstone') }],
  lapis: [{ since: '1.20.60', text: t('De 4 a 9 de lapislázuli') }, { text: t('De 4 a 8 de lapislázuli') }],
  diamond: [{ text: t('1 diamante') }],
  emerald: [{ text: t('1 esmeralda') }],
  quartz: [{ text: t('1 cuarzo') }],
  ancient_debris: [{ text: t('El bloque, para fundirlo') }],
}));

/** Qué suelta cada bloque sin encantamientos. */
export const dropText = (ore, version) => pick(DROPS()[ore.id], version);

/** El hierro y el oro soltaban el bloque entero hasta la 1.17: Fortuna no les hacía nada. */
export function fortuneWorks(ore, version) {
  if (ore.id === 'ancient_debris') return false;
  return ore.id === 'iron' || ore.id === 'gold' ? inVersion({ since: '1.17' }, version) : true;
}

export function enchantText(ore, version) {
  if (!fortuneWorks(ore, version)) return t('Siempre suelta el bloque entero: Fortuna y Toque sedoso no cambian nada.');
  return t('Fortuna: suelta más. Con Toque sedoso te llevas el bloque entero y lo rompes después con Fortuna.');
}

const BIOME_TEXT = perLanguage(() => ({
  coal: [{ since: NEW, text: t('En las montañas hay todavía más desde Y 128.') }],
  copper: [{ since: NEW, text: t('En las cuevas de espeleotemas las manchas son más grandes.') }],
  gold: [
    { since: NEW, text: t('En las tierras baldías hay mucho más, desde Y 32 hasta la cima.') },
    { until: OLD, text: t('En las tierras baldías hay mucho más, de Y 32 a 79.') },
  ],
  emerald: [
    { since: NEW, text: t('Solo en biomas de montaña: picos, laderas nevadas, arboledas, prados, arboledas de cerezos y colinas ventosas.') },
    { until: OLD, text: t('Solo en las montañas.') },
  ],
}));

/** Qué cambia en algunos biomas, o null si da igual. */
export const biomeText = (ore, version) => pick(BIOME_TEXT()[ore.id], version);

/** Algo más que conviene saber de ese mineral. */
const EXTRA = perLanguage(() => ({
  gold: [{ since: '1.16', text: t('En el Nether también hay oro, de Y 10 a 117, y suelta pepitas. Con Toque sedoso y un horno da el lingote entero. Al picarlo, los piglins cercanos se enojan.') }],
}));
export const extraText = (ore, version) => pick(EXTRA()[ore.id], version);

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

/** La altura con la que empieza el dibujo de todos: donde hay diamantes sin lava, o escombros ancestrales. */
export function startForAll(dim, version) {
  const [first, second] = (dim === 'nether' ? ['ancient_debris', 'quartz'] : ['diamond']).map(oreById);
  const ore = inVersion(first, version) ? first : second;
  return aboveLava(ore, version)?.y ?? startHeight(ore, version);
}

/** Si la mejor altura pide un cerro: cuánto hay donde el terreno es plano. */
export function flatLand(ore, version, biome = ore.home ?? null) {
  const { sea } = worldShape(ore.dim, version);
  const { main } = bestHeights(ore, version, biome);
  return main && sea !== null && main.from > sea && !ore.home ? { y: sea, share: shareAt(ore, sea, version, biome) } : null;
}

const SPACING = perLanguage(() => t('Haz un túnel de 2 de alto y saca ramas a los lados. Con 6 bloques entre rama y rama avanzas más; con 2 o 3 casi no se te escapa nada.'));
const WATER = perLanguage(() => t('Lleva una cubeta con agua y bloques a la mano: el agua apaga el fuego y endurece la lava, y un bloque tapa la fuga.'));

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
      t('Baja en escalera hasta {yText}, adentro del netherrack. El mar de lava llega a {lava}.', { yText: yText(15), lava: yText(worldShape('nether', version).lava) }),
      t('Haz un túnel largo. Los escombros casi nunca quedan pegados al aire: en las cuevas es raro verlos.'),
      t('Con dinamita vas más rápido: pon una en el piso cada 5 bloques. No rompe los escombros.'),
      t('El agua desaparece en el Nether. Lleva bloques para tapar la lava y una poción de resistencia al fuego.'),
    ];
  }
  if (ore.id === 'quartz') {
    return [
      t('Camina y revisa las paredes: el cuarzo queda a la vista.'),
      ...(inVersion({ since: '1.16' }, version) ? [t('Si haces un túnel, que sea a {yText}: de paso salen escombros ancestrales.', { yText: yText(15) })] : []),
      t('El agua desaparece en el Nether. Lleva bloques para tapar la lava.'),
    ];
  }
  if (ore.id === 'emerald' && !old) {
    return [t('Sube a una montaña y revisa sus paredes: las esmeraldas quedan a la vista.'), t('Salen de una en una o en grupos muy chicos: fíjate en los bloques sueltos.'), t('Si haces túneles, que sean cerca de la cima.')];
  }
  if (ore.id === 'coal' && !old) {
    return [t('Revisa las paredes de los cerros y las montañas: ahí queda mucho a la vista.'), t('Si bajas por otro mineral, junta el carbón antes de llegar a Y 0: más abajo ya no hay.')];
  }
  const lava = aboveLava(ore, version, biome);
  const goal = lava?.y ?? startHeight(ore, version, biome);
  const { lava: lavaTop } = worldShape(ore.dim, version);
  const steps = [];
  if (goal === lavaTop + 1) steps.push(t('Baja en escalera hasta {goal}, nunca derecho hacia abajo. De {lavaTop} para abajo las cuevas están llenas de lava.', { goal: yText(goal), lavaTop: yText(lavaTop) }));
  else steps.push(t('Baja en escalera hasta {goal}, nunca derecho hacia abajo: puedes caer en una cueva o en lava.', { goal: yText(goal) }));
  steps.push(SPACING(), WATER());
  if (!old && ore.id === 'diamond') steps.push(t('En las paredes de las cuevas salen menos que en un túnel. Donde hay agua sí conviene revisarlas.'));
  if (!old && ore.id === 'gold' && biome !== 'badlands') steps.push(t('En las paredes de las cuevas sale menos que en un túnel.'));
  if (!old && ore.id === 'iron') steps.push(t('¿Toba volcánica con hierro? Síguela: puede ser una veta enorme. Salen de Y -60 a -8.'));
  if (!old && ore.id === 'copper') steps.push(t('¿Granito con cobre? Síguelo: puede ser una veta enorme. Salen de Y 0 a 50.'));
  return steps;
}

/** ¿Se puede elegir en la guía? Un mineral o todos juntos. */
export const isMiningChoice = (id) => id === ALL_ORES || oreById(id) !== null;

/**
 * Lo guardado de esta guía: lo último que se vio.
 * @param {unknown} saved
 * @returns {{ ore: import('./ores.mjs').OreId|'all' }}
 */
export function cleanMining(saved) {
  return { ore: isMiningChoice(saved?.ore) ? saved.ore : 'diamond' };
}
