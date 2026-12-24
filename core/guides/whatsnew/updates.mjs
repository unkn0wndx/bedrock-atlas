// "Lo nuevo de tu versión": en qué versión de Bedrock llegó cada bioma y estructura, y qué hay de
// nuevo entre dos versiones. Fuentes en docs/guides/whatsnew.md. Lógica pura.
//
// No sale de `since` de ui/src/map/biomes.mjs: ese es la primera generación del motor que lo
// dibuja, y no siempre es la versión del juego (las cuevas de hielo, los biomas renombrados en la 1.18).

import { compareVersions } from '../../worlds/game-version.mjs';
import { NEWEST_GUIDE_VERSION, availability, guideVersion } from '../version.mjs';
import { perLanguage, t } from '../../i18n/index.mjs';

/**
 * @typedef {{ kind: 'biome'|'structure', id: string, dim: 'overworld'|'nether'|'end', since: string, experiment?: string, gen: string }} NewThing
 *   id: el nombre del motor; since y experiment: como en core/guides/version.mjs; gen: la primera
 *   generación del motor que lo dibuja (la prueba lo compara con el motor)
 */

const biome = (id, since, more = {}) => ({ kind: 'biome', id, dim: 'overworld', since, gen: since, ...more });
const structure = (id, since, more = {}) => ({ kind: 'structure', id, dim: 'overworld', since, gen: since, ...more });
const nether = { dim: 'nether' };

/**
 * De lo más viejo a lo más nuevo. Las geodas (1.17) no están: su posición calculada es poco confiable.
 * @type {readonly NewThing[]}
 */
export const NEW_THINGS = Object.freeze([
  biome('crimson_forest', '1.16', nether),
  biome('warped_forest', '1.16', nether),
  biome('soul_sand_valley', '1.16', nether),
  biome('basalt_deltas', '1.16', nether),
  structure('bastion_remnant', '1.16', nether),
  structure('ruined_portal_nether', '1.16', nether),
  structure('ruined_portal', '1.16'),
  biome('meadow', '1.18'),
  biome('grove', '1.18'),
  biome('snowy_slopes', '1.18'),
  biome('jagged_peaks', '1.18'),
  biome('frozen_peaks', '1.18'),
  biome('stony_peaks', '1.18'),
  biome('lush_caves', '1.18'),
  biome('dripstone_caves', '1.18'),
  biome('mangrove_swamp', '1.19'),
  biome('deep_dark', '1.19', { experiment: '1.18.30' }),
  structure('ancient_city', '1.19', { experiment: '1.18.30' }),
  biome('cherry_grove', '1.20', { experiment: '1.19.80' }),
  structure('trail_ruins', '1.20', { experiment: '1.19.80' }),
  structure('trial_chambers', '1.21'),
  biome('pale_garden', '1.21.50'),
  biome('sulfur_caves', '26.30', { experiment: '26.20', gen: '26.20' }),
  biome('dappled_forest', '26.50', { experiment: '26.40', gen: '26.40' }),
  structure('abandoned_camp', '26.50', { experiment: '26.40', gen: '26.40' }),
  biome('ice_caves', '26.70', { experiment: '26.60', gen: '26.60' }),
]);

/** Para lo de antes de la primera versión de la lista. */
export const OLDEST = '0';

/**
 * Los tramos entre una versión con algo nuevo y la siguiente: en todo el tramo hay lo mismo.
 * `from` es donde empieza. Al agregar una versión a NEW_THINGS, agrega su tramo (la prueba avisa).
 * @type {() => readonly { from: string, label: string }[]}
 */
export const ERAS = perLanguage(() => Object.freeze([
  { from: OLDEST, label: t('Antes de la 1.16') },
  { from: '1.16', label: t('1.16 o 1.17') },
  { from: '1.18', label: '1.18' },
  { from: '1.19', label: '1.19' },
  { from: '1.20', label: '1.20' },
  { from: '1.21', label: t('De la 1.21 a la 1.21.44') },
  { from: '1.21.50', label: t('De la 1.21.50 a la 26.20') },
  { from: '26.30', label: t('26.30 o 26.40') },
  { from: '26.50', label: t('26.50 o 26.60') },
  { from: '26.70', label: '26.70' },
]));

/** El tramo de una versión, o null si no se entiende. @param {string|null|undefined} version */
export function eraOf(version) {
  const v = guideVersion(version);
  return v ? ERAS().findLast((e) => e.from === OLDEST || compareVersions(v, e.from) >= 0).from : null;
}

/** Los tramos donde se pudo hacer un mundo que hoy está en `version`, del más nuevo al más viejo. */
export function erasUntil(version) {
  const last = eraOf(version) ?? eraOf(NEWEST_GUIDE_VERSION);
  return ERAS().slice(0, ERAS().findIndex((e) => e.from === last) + 1).reverse();
}

/**
 * Lo que hay en `version` y no había en el tramo `from`, por la versión en que llegó, de lo más
 * nuevo a lo más viejo. Lo que ahí todavía pide un experimento va aparte.
 * @param {string} from  de ERAS
 * @param {string|null} version  la de ahora; null: la más nueva
 * @returns {{ groups: { since: string, items: NewThing[] }[], experiments: NewThing[] }}
 */
export function newBetween(from, version) {
  const later = NEW_THINGS.filter((n) => from === OLDEST || compareVersions(n.since, from) > 0);
  const groups = new Map();
  for (const item of later.filter((n) => availability(n, version) === 'yes')) groups.set(item.since, [item, ...(groups.get(item.since) ?? [])]);
  return {
    groups: [...groups].map(([since, items]) => ({ since, items: items.reverse() })).reverse(),
    experiments: later.filter((n) => availability(n, version) === 'experiment'),
  };
}

/** Cuántas cosas nuevas hay. */
export const countNew = ({ groups }) => groups.reduce((sum, g) => sum + g.items.length, 0);

/**
 * Con qué se empieza si nadie ha elegido: la generación del mapa, cuando es de un tramo anterior al
 * de la versión del juego. El mundo ya existía entonces. Si no, null: la app no sabe cuándo se hizo.
 * @param {{ gameVersion: string|null, genVersion: string }|null} world
 */
export function guessFrom(world) {
  const now = eraOf(world?.gameVersion);
  const map = now && eraOf(world.genVersion);
  return map && map !== now && (map === OLDEST || compareVersions(map, now) < 0) ? map : null;
}

/**
 * Qué puede hacer el mapa de este mundo con algo de la lista.
 * 'find': lo dibuja. 'old-map': el juego ya lo tiene, pero la generación del mapa es anterior.
 * 'not-yet': el juego del mundo todavía no lo tiene (se eligió ver una versión más nueva).
 * @param {NewThing} item
 * @param {{ gameVersion: string|null, genVersion: string }} world
 * @returns {'find'|'old-map'|'not-yet'}
 */
export function onMap(item, world) {
  if (guideVersion(world.gameVersion) && availability(item, world.gameVersion) === 'no') return 'not-yet';
  return compareVersions(world.genVersion, item.gen) >= 0 ? 'find' : 'old-map';
}

/**
 * Lo que se guarda de esta guía en cada mundo. from: con qué versión se hizo, si se eligió; guess: la
 * que se supuso al abrirla (al cambiar la generación del mapa ya no se podría); seen: la versión del
 * juego con la que ya se abrió (Inicio deja de avisar).
 * @returns {{ from: string|null, guess: string|null, seen: string|null }}
 */
export function cleanWhatsNew(saved) {
  const era = (value) => (ERAS().some((e) => e.from === value) ? value : null);
  return { from: era(saved?.from), guess: era(saved?.guess), seen: typeof saved?.seen === 'string' ? saved.seen : null };
}

/**
 * Lo que Inicio avisa: que el mundo se actualizó y trae cosas nuevas. Null si no hay o si ya se vio.
 * @param {{ gameVersion: string|null, genVersion: string }} world
 * @param {unknown} saved
 */
export function updateNews(world, saved) {
  const { from, seen } = cleanWhatsNew(saved);
  const start = guessFrom(world) && (from ?? guessFrom(world));
  if (!start || seen === world.gameVersion) return null;
  const news = newBetween(start, world.gameVersion);
  return countNew(news) ? news : null;
}
