// Los minerales de Bedrock: cómo los reparte el juego en cada versión, con qué pico se sacan y
// qué biomas cambian algo. Fuentes y lo que falta confirmar: docs/guides/mining.md. Las cuentas
// están en distribution.mjs.

/**
 * @typedef {'coal'|'copper'|'iron'|'gold'|'redstone'|'lapis'|'diamond'|'emerald'|'quartz'|'ancient_debris'} OreId
 * @typedef {'mountains'|'badlands'|'dripstone'} OreBiome
 *
 * @typedef {object} Batch   Una tanda: el juego la intenta varias veces en cada chunk.
 * @property {string} [since]   primera versión con esta tanda
 * @property {string} [until]   última versión, incluida
 * @property {number} tries     intentos por chunk (½ y 1/9 son probabilidades)
 * @property {number} size      tamaño de la mancha, como lo escribe el juego (ver AVERAGE_BLOCKS)
 * @property {number} min       altura más baja
 * @property {number} max       altura más alta
 * @property {'even'|'peak'} shape  pareja en todo el rango, o más en `center` y menos hacia las orillas
 * @property {number} [center]  dónde hay más; sin esto, a la mitad de `min` y `max`
 * @property {OreBiome} [biome] solo sale en ese bioma
 * @property {OreBiome} [notIn] sale en todos menos en ese
 *
 * @typedef {object} Ore
 * @property {OreId|'nether_gold'} id
 * @property {string} label
 * @property {string} noun      como va dentro de una frase: "hay más hierro"
 * @property {string} [other]   otras palabras con las que se busca
 * @property {'overworld'|'nether'} dim
 * @property {string} [since]   primera versión que lo tiene
 * @property {'wood'|'stone'|'iron'|'diamond'} pick  el pico más sencillo que sirve
 * @property {OreBiome} [home]  solo sale ahí
 * @property {Batch[]} batches
 */

import { perLanguage, t } from '../../i18n/index.mjs';

/** Cualquier 1.17 o anterior; la 1.18 cambió la altura del mundo y todos los minerales. */
const OLD = '1.17.99';
const NEW = '1.18';

/**
 * Bloques que deja en promedio una mancha según su tamaño, en roca maciza. Lo que escribe el
 * juego no es la cuenta de bloques (una de 4 deja 2). Solo pesa cuánto aporta cada tanda.
 */
export const AVERAGE_BLOCKS = Object.freeze({ 1: 1, 2: 1, 3: 1.5, 4: 2, 7: 5, 8: 5.7, 9: 6.8, 10: 8.4, 12: 11.6, 14: 15.2, 17: 22.2, 20: 32.9 });

/** @type {() => readonly Ore[]} */
export const ORES = perLanguage(() => Object.freeze([
  {
    id: 'coal',
    label: t('Carbón'),
    noun: t('carbón'),
    dim: 'overworld',
    pick: 'wood',
    batches: [
      { until: OLD, tries: 20, size: 17, min: 0, max: 127, shape: 'even' },
      { since: NEW, tries: 20, size: 17, min: 0, max: 192, shape: 'peak' },
      { since: NEW, tries: 30, size: 17, min: 136, max: 320, shape: 'even' },
      { since: NEW, tries: 20, size: 17, min: 128, max: 256, shape: 'even', biome: 'mountains' },
    ],
  },
  {
    id: 'copper',
    label: t('Cobre'),
    noun: t('cobre'),
    dim: 'overworld',
    since: '1.17',
    pick: 'stone',
    batches: [
      { since: '1.17', until: OLD, tries: 20, size: 9, min: 0, max: 63, shape: 'even' },
      { since: NEW, tries: 16, size: 10, min: -16, max: 112, shape: 'peak', notIn: 'dripstone' },
      { since: NEW, tries: 16, size: 20, min: -16, max: 112, shape: 'peak', biome: 'dripstone' },
    ],
  },
  {
    id: 'iron',
    label: t('Hierro'),
    noun: t('hierro'),
    dim: 'overworld',
    pick: 'stone',
    batches: [
      { until: OLD, tries: 20, size: 9, min: 0, max: 63, shape: 'even' },
      { since: NEW, tries: 10, size: 10, min: -24, max: 56, shape: 'peak' },
      { since: NEW, tries: 90, size: 10, min: 80, max: 384, shape: 'peak' },
      { since: NEW, tries: 10, size: 4, min: -64, max: 72, shape: 'even' },
    ],
  },
  {
    id: 'gold',
    label: t('Oro'),
    noun: t('oro'),
    dim: 'overworld',
    pick: 'iron',
    batches: [
      { until: OLD, tries: 2, size: 9, min: 0, max: 31, shape: 'even' },
      { until: OLD, tries: 20, size: 9, min: 32, max: 79, shape: 'even', biome: 'badlands' },
      { since: NEW, tries: 4, size: 9, min: -64, max: 32, shape: 'peak' },
      { since: NEW, tries: 1 / 2, size: 9, min: -64, max: -48, shape: 'even' },
      { since: NEW, tries: 50, size: 9, min: 32, max: 256, shape: 'even', biome: 'badlands' },
    ],
  },
  {
    id: 'redstone',
    label: t('Redstone'),
    noun: t('redstone'),
    dim: 'overworld',
    pick: 'iron',
    batches: [
      { until: OLD, tries: 8, size: 8, min: 0, max: 15, shape: 'even' },
      { since: NEW, tries: 4, size: 8, min: -64, max: 15, shape: 'even' },
      { since: NEW, tries: 8, size: 8, min: -64, max: -32, center: -64, shape: 'peak' },
    ],
  },
  {
    id: 'lapis',
    label: t('Lapislázuli'),
    noun: t('lapislázuli'),
    dim: 'overworld',
    pick: 'stone',
    batches: [
      { until: OLD, tries: 1, size: 7, min: 0, max: 30, shape: 'peak' },
      { since: NEW, tries: 2, size: 7, min: -32, max: 32, shape: 'peak' },
      { since: NEW, tries: 4, size: 7, min: -64, max: 64, shape: 'even' },
    ],
  },
  {
    id: 'diamond',
    label: t('Diamante'),
    noun: t('diamante'),
    dim: 'overworld',
    pick: 'iron',
    batches: [
      { until: OLD, tries: 1, size: 8, min: 0, max: 15, shape: 'even' },
      { since: NEW, tries: 7, size: 4, min: -64, max: 16, center: -64, shape: 'peak' },
      { since: NEW, tries: 4, size: 8, min: -64, max: 16, center: -64, shape: 'peak' },
      { since: NEW, tries: 1 / 9, size: 12, min: -64, max: 16, center: -64, shape: 'peak' },
      { since: '1.20.30', tries: 2, size: 8, min: -64, max: -4, shape: 'even' },
    ],
  },
  {
    id: 'emerald',
    label: t('Esmeralda'),
    noun: t('esmeralda'),
    dim: 'overworld',
    pick: 'iron',
    home: 'mountains',
    batches: [
      { until: OLD, tries: 11, size: 1, min: 4, max: 31, shape: 'even', biome: 'mountains' },
      { since: NEW, tries: 100, size: 3, min: -16, max: 480, shape: 'peak', biome: 'mountains' },
    ],
  },
  {
    id: 'quartz',
    label: t('Cuarzo del Nether'),
    noun: t('cuarzo'),
    dim: 'nether',
    pick: 'wood',
    batches: [{ tries: 16, size: 14, min: 10, max: 117, shape: 'even' }],
  },
  {
    id: 'ancient_debris',
    label: t('Escombros ancestrales'),
    noun: t('escombros ancestrales'),
    other: t('netherita netherite'),
    dim: 'nether',
    since: '1.16',
    pick: 'diamond',
    batches: [
      { since: '1.16', tries: 2, size: 3, min: 8, max: 23, shape: 'even' },
      { since: '1.16', tries: 3, size: 2, min: 8, max: 119, shape: 'even' },
    ],
  },
]));

/** El oro del Nether no se elige aparte (da pepitas): solo sale al ver qué hay a cada altura. */
export const NETHER_GOLD = perLanguage(() => Object.freeze({
  id: 'nether_gold',
  label: t('Oro del Nether'),
  noun: t('oro del Nether'),
  dim: 'nether',
  since: '1.16',
  pick: 'wood',
  batches: [{ since: '1.16', tries: 10, size: 10, min: 10, max: 117, shape: 'even' }],
}));

/** Lo que se elige para verlos todos juntos, en lugar de un mineral. */
export const ALL_ORES = 'all';

/** @returns {Ore|null} */
export function oreById(id) {
  return ORES().find((o) => o.id === id) ?? null;
}

/**
 * Biomas donde cambia algo. `find` son los que se ofrece buscar en el mapa, con el nombre del
 * motor (ui/src/map/biomes.mjs); `changesHeights`: ahí la mejor altura es otra.
 * @type {Partial<Record<OreId, { biome: OreBiome, find: string[], changesHeights?: boolean }>>}
 */
export const ORE_BIOMES = Object.freeze({
  coal: { biome: 'mountains', find: ['stony_peaks', 'jagged_peaks'] },
  copper: { biome: 'dripstone', find: ['dripstone_caves'] },
  gold: { biome: 'badlands', find: ['badlands', 'wooded_badlands', 'eroded_badlands'], changesHeights: true },
  emerald: { biome: 'mountains', find: ['jagged_peaks', 'frozen_peaks', 'stony_peaks', 'windswept_hills'] },
});

/** Versiones donde cambia algo de esta guía. */
export const MINING_MILESTONES = Object.freeze(['1.20.30', '1.18', '1.17', '1.16']);
