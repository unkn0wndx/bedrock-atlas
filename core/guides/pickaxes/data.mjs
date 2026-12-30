// Los picos de Bedrock y los bloques que se sacan con ellos. Fuentes y lo que falta confirmar:
// docs/guides/pickaxes.md. Las cuentas están en plan.mjs.

import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * Los niveles, del más sencillo al más alto. Un pico saca lo de su nivel y lo de los de abajo; con
 * uno más bajo el bloque se rompe, pero no suelta nada.
 */
export const TIERS = Object.freeze(['wood', 'stone', 'iron', 'diamond']);

/**
 * @typedef {'wood'|'gold'|'stone'|'copper'|'iron'|'diamond'|'netherite'} PickId
 * @typedef {'wood'|'stone'|'iron'|'diamond'} Tier
 *
 * @typedef {object} Pick
 * @property {PickId} id
 * @property {string} label
 * @property {Tier} tier
 * @property {number} speed   cuántas veces más rápido que sin herramienta
 * @property {number} uses    bloques que aguanta sin encantar
 * @property {string} about
 * @property {string} [since]       primera versión que lo tiene (core/guides/version.mjs)
 * @property {string} [experiment]  desde cuándo está, solo con su experimento
 *
 * @typedef {object} Block
 * @property {string} id       el del juego; también el de su dibujo
 * @property {string} label
 * @property {Tier} tier       el pico más sencillo con el que suelta algo
 * @property {number} hardness
 * @property {string} [other]  otras palabras con las que se busca
 * @property {string} [since]
 */

/** En el orden en que se suelen conseguir. @type {() => readonly Pick[]} */
export const PICKS = perLanguage(() => Object.freeze([
  { id: 'wood', label: t('Pico de madera'), tier: 'wood', speed: 2, uses: 60, about: t('Alcanza para la piedra y el carbón. Con la piedra que juntes haces uno mejor.') },
  { id: 'stone', label: t('Pico de piedra'), tier: 'stone', speed: 4, uses: 132, about: t('El primero que saca hierro. El oro, la redstone y los diamantes se rompen sin soltar nada.') },
  { id: 'copper', label: t('Pico de cobre'), tier: 'stone', speed: 5, uses: 191, since: '1.21.111', experiment: '1.21.100', about: t('Saca lo mismo que el de piedra. Es un poco más rápido y dura más.') },
  { id: 'gold', label: t('Pico de oro'), tier: 'wood', speed: 12, uses: 33, about: t('Es el más rápido, pero solo saca lo mismo que el de madera y se gasta muy pronto.') },
  { id: 'iron', label: t('Pico de hierro'), tier: 'iron', speed: 6, uses: 251, about: t('Con este ya salen los diamantes, el oro, la redstone y las esmeraldas. La obsidiana, todavía no.') },
  { id: 'diamond', label: t('Pico de diamante'), tier: 'diamond', speed: 8, uses: 1562, about: t('Saca todo lo que se puede sacar con un pico, también la obsidiana.') },
  { id: 'netherite', label: t('Pico de Netherita'), tier: 'diamond', speed: 9, uses: 2032, since: '1.16', about: t('Saca lo mismo que el de diamante. Es más rápido, dura más y no se quema en la lava.') },
]));

/** @type {() => readonly Block[]} */
export const BLOCKS = perLanguage(() => Object.freeze([
  { id: 'stone', label: t('Piedra'), tier: 'wood', hardness: 1.5, other: 'cobblestone' },
  { id: 'deepslate', label: t('Pizarra profunda'), tier: 'wood', hardness: 3, since: '1.17' },
  { id: 'coal_ore', label: t('Mineral de carbón'), tier: 'wood', hardness: 3 },
  { id: 'netherrack', label: t('Netherrack'), tier: 'wood', hardness: 0.4 },
  { id: 'quartz_ore', label: t('Mineral de cuarzo del Nether'), tier: 'wood', hardness: 3 },
  { id: 'nether_gold_ore', label: t('Mineral de oro del Nether'), tier: 'wood', hardness: 3, since: '1.16' },
  { id: 'end_stone', label: t('Piedra del End'), tier: 'wood', hardness: 3 },
  { id: 'furnace', label: t('Horno'), tier: 'wood', hardness: 3.5 },
  { id: 'redstone_block', label: t('Bloque de redstone'), tier: 'wood', hardness: 5 },

  { id: 'iron_ore', label: t('Mineral de hierro'), tier: 'stone', hardness: 3 },
  { id: 'copper_ore', label: t('Mineral de cobre'), tier: 'stone', hardness: 3, since: '1.17' },
  { id: 'lapis_ore', label: t('Mineral de lapislázuli'), tier: 'stone', hardness: 3 },
  { id: 'iron_block', label: t('Bloque de hierro'), tier: 'stone', hardness: 5 },
  { id: 'copper_block', label: t('Bloque de cobre'), tier: 'stone', hardness: 3, since: '1.17' },
  { id: 'lapis_block', label: t('Bloque de lapislázuli'), tier: 'stone', hardness: 3 },
  { id: 'raw_iron_block', label: t('Bloque de hierro crudo'), tier: 'stone', hardness: 5, since: '1.17' },
  { id: 'raw_copper_block', label: t('Bloque de cobre crudo'), tier: 'stone', hardness: 5, since: '1.17' },

  { id: 'gold_ore', label: t('Mineral de oro'), tier: 'iron', hardness: 3 },
  { id: 'redstone_ore', label: t('Mineral de redstone'), tier: 'iron', hardness: 3 },
  { id: 'diamond_ore', label: t('Mineral de diamante'), tier: 'iron', hardness: 3 },
  { id: 'emerald_ore', label: t('Mineral de esmeralda'), tier: 'iron', hardness: 3 },
  { id: 'gold_block', label: t('Bloque de oro'), tier: 'iron', hardness: 3 },
  { id: 'diamond_block', label: t('Bloque de diamante'), tier: 'iron', hardness: 5 },
  { id: 'emerald_block', label: t('Bloque de esmeralda'), tier: 'iron', hardness: 5 },
  { id: 'raw_gold_block', label: t('Bloque de oro crudo'), tier: 'iron', hardness: 5, since: '1.17' },

  { id: 'obsidian', label: t('Obsidiana'), tier: 'diamond', hardness: 35 },
  { id: 'crying_obsidian', label: t('Obsidiana llorosa'), tier: 'diamond', hardness: 35, since: '1.16' },
  { id: 'ancient_debris', label: t('Escombros ancestrales'), tier: 'diamond', hardness: 30, other: 'netherite netherita', since: '1.16' },
  { id: 'netherite_block', label: t('Bloque de netherita'), tier: 'diamond', hardness: 50, since: '1.16' },
  { id: 'respawn_anchor', label: t('Nexo de reaparición'), tier: 'diamond', hardness: 50, since: '1.16' },
]));

/** Los que no te llevas con ningún pico, y qué pasa si lo intentas. */
export const NO_PICK = perLanguage(() => Object.freeze([
  { id: 'bedrock', label: t('Roca madre'), text: t('No se rompe con nada.') },
  { id: 'end_portal_frame', label: t('Marco del portal del End'), text: t('No se rompe con nada.') },
  { id: 'mob_spawner', label: t('Generador de monstruos'), text: t('Con un pico se rompe y da experiencia, pero el bloque no sale ni con Toque sedoso.') },
  { id: 'budding_amethyst', label: t('Germinador de amatista'), since: '1.17', text: t('Si lo rompes se pierde, hasta con Toque sedoso. Déjalo en su lugar y saca los racimos.') },
  { id: 'reinforced_deepslate', label: t('Pizarra profunda reforzada'), since: '1.19', text: t('Tarda más de un minuto con cualquier pico y no suelta nada.') },
]));

/** Versiones donde cambia algo de esta guía. */
export const PICKAXE_MILESTONES = Object.freeze(['1.21.111', '1.19', '1.17', '1.16']);

export const pickById = (id) => PICKS().find((p) => p.id === id) ?? null;
export const blockById = (id) => BLOCKS().find((b) => b.id === id) ?? null;
