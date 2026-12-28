// Lo que la búsqueda del mapa ofrece además de lo que ya se ve: buscar un bioma con "Lo más
// cercano" y abrir una herramienta o una capa por su nombre ("slime", "spawn", "morí"). Funciones
// puras (map-finds.test.mjs); cada resultado lleva lo que hace el mapa al elegirlo (map-intent.mjs).

import { FEATURES } from '../../../core/guide/features.mjs';
import { BIOMES, biomeLabel, biomesFor } from './biomes.mjs';
import { WANTS, insideKnown } from './inside.mjs';
import { findIntent } from './map-intent.mjs';
import { dimOfType, foldText, matchName, matchTypes, otherTypeNames } from './map-search.mjs';
import { DIALOG_ITEMS, MAP_TOOLS, toolMenuItems } from './map-tools.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/** Con menos letras, un nombre coincide con demasiadas cosas. */
const MIN_LETTERS = 3;
const MAX_BIOMES = 3;
const MAX_COMMANDS = 3;
const MAX_WANTS = 4;

const tooShort = (text) => foldText(text).replace(/[^\p{L}\p{N}]/gu, '').length < MIN_LETTERS;

/**
 * Los biomas de este mundo cuyo nombre coincide: primero los de la dimensión que se ve.
 * @param {string} text
 * @param {{ dim: 'overworld'|'nether'|'end', genVersion: string }} map
 * @returns {{ id: string, dim: 'overworld'|'nether'|'end', label: string, intent: object }[]}
 */
export function findBiomes(text, { dim, genVersion }) {
  if (tooShort(text)) return [];
  const dims = [dim, ...['overworld', 'nether', 'end'].filter((d) => d !== dim)];
  return dims
    .flatMap((d) => biomesFor(d, genVersion).map((id) => ({ id, dim: d, label: biomeLabel(id), intent: findIntent({ kind: 'biome', id, dim: d }) })))
    .map((b) => ({ ...b, score: matchName(text, b.label, `${BIOMES()[b.id].other ?? ''} ${b.id.replaceAll('_', ' ')}`) }))
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_BIOMES)
    .map(({ score: _, ...b }) => b);
}

/**
 * Estructuras por lo que tienen adentro ("elytra", "herrero", "bastión del tesoro"): primero las que
 * coinciden por su nombre. Ninguna si con esa generación no se sabe, ni si lo escrito es solo el tipo
 * ("aldea"): quien lo escribe busca cualquiera.
 * @param {string} text
 * @param {string} genVersion
 * @returns {{ id: string, want: import('./inside.mjs').WantId, dim: 'overworld'|'nether'|'end', label: string, intent: object }[]}
 */
export function findInside(text, genVersion) {
  if (tooShort(text) || !insideKnown(genVersion)) return [];
  return Object.entries(WANTS())
    .map(([want, w]) => ({ want, id: w.type, dim: dimOfType(w.type), label: w.label, score: matchName(text, w.label, `${w.words} ${otherTypeNames(w.type)}`) }))
    .filter((w) => w.score > 0 && !matchTypes(text, [w.id]).length)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_WANTS)
    .map(({ score: _, ...w }) => ({ ...w, intent: findIntent({ kind: 'structure', ...w }) }));
}

/** Las palabras con las que findInside() encuentra algo. */
export const insideWords = () => Object.values(WANTS()).map((w) => `${w.label} ${w.words}`);

/** Lo que se puede abrir por su nombre. `words`: las de su ficha de la Guía. */
const COMMANDS = perLanguage(() => {
  const wordsOf = (is) => FEATURES().find(is)?.words ?? '';
  const tools = [...new Map(MAP_TOOLS().flatMap((tool) => toolMenuItems(tool.dims[0])).map((item) => [item.id, item])).values()];
  return [
    ...tools.map(({ id, label, icon }) => ({
      id,
      label,
      icon,
      words: wordsOf((f) => f.covers.includes(DIALOG_ITEMS.includes(id) ? `menu:${id}` : `tool:${id}`)),
      intent: DIALOG_ITEMS.includes(id) ? { type: id } : { type: 'tool', tool: id },
    })),
    { id: 'slime-chunks', label: t('Ver los chunks de slimes'), icon: 'slime', words: wordsOf((f) => f.id === 'slime-chunks'), intent: { type: 'layer', layer: 'slimes' } },
    { id: 'spawn', label: t('Centrar en el spawn'), icon: 'spawn', words: wordsOf((f) => f.id === 'spawn'), intent: { type: 'spawn' } },
  ];
});

/** Los nombres con los que findCommands() encuentra algo. */
export const commandWords = () => COMMANDS().map((c) => c.label);

/**
 * Herramientas y capas que coinciden con lo escrito.
 * @param {string} text
 * @param {{ byWords?: boolean }} [opts]  byWords: también por las palabras de su ficha ("limo"); solo
 *   si no hay nada más, porque son palabras comunes ("casa", "base")
 */
export function findCommands(text, { byWords = false } = {}) {
  if (tooShort(text)) return [];
  return COMMANDS()
    .map((c) => ({ c, score: matchName(text, c.label, byWords ? c.words : '') }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_COMMANDS)
    .map(({ c: { words: _, ...command } }) => command);
}
