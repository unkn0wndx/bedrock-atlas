// De dónde sale un objeto en una versión del juego, con lo más probable primero. Lógica pura.

import { compareVersions } from '../../worlds/game-version.mjs';
import { currentLocale, listAnd, perLanguage, t } from '../../i18n/index.mjs';
import { idWords, matchName } from '../search-text.mjs';
import { guideVersion, inVersion } from '../version.mjs';
import { lootChance } from './chance.mjs';
import { LOOT_ITEMS, TRIM_IDS, lootItem } from './items.mjs';
import { GROUPS, SOURCES } from './sources.mjs';
import { FIRST_VERSION, LAST_VERSION, TABLES } from './tables.mjs';

/** Versiones donde cambia lo que sale en algún cofre. */
export const LOOT_VERSIONS = Object.freeze(['26.70', '26.50', '26.30', '1.21.130', '1.21.90', '1.21', '1.20']);

/** Antes no hay archivos oficiales: se usan los de la primera versión publicada. */
export const beforeTables = (version) => compareVersions(guideVersion(version) ?? LAST_VERSION, FIRST_VERSION) < 0;

const tableVersion = (version) => (beforeTables(version) ? FIRST_VERSION : (guideVersion(version) ?? LAST_VERSION));

/** Los grupos de una fuente en esa versión, o null si ahí no sale. */
export function drawsAt(steps, version) {
  const v = tableVersion(version);
  return steps.findLast(([since]) => compareVersions(v, since) >= 0)?.[1] ?? null;
}

/**
 * @typedef {{ id: string, label: string, kind: import('./sources.mjs').SourceKind, chance: number }} SourceRow
 * @typedef {object} GroupRow
 * @property {string} id
 * @property {string} label
 * @property {string|null} icon
 * @property {import('./sources.mjs').Place[]} places  vacío: no se puede buscar en el mapa
 * @property {string} [note]
 * @property {SourceRow[]} rows   de más a menos probable
 * @property {string[]} extra     otra manera de conseguirlo ahí mismo
 */

/**
 * @param {string} id  de LOOT_ITEMS
 * @param {string|null} version
 * @returns {{ groups: GroupRow[], others: import('./items.mjs').OtherWay[] }} others: las que no son de un lugar
 */
export function whereToGet(id, version) {
  const groups = new Map();
  const group = (key) => {
    if (!groups.has(key)) groups.set(key, { id: key, ...GROUPS()[key], rows: [], extra: [] });
    return groups.get(key);
  };
  const wants = new Map(); // de cada grupo, lo que pide cada cosa que lo pone ahí
  const ask = (key, want) => wants.set(key, new Set(wants.get(key)).add(want));
  for (const [source, steps] of Object.entries(TABLES[id] ?? {})) {
    const draws = drawsAt(steps, version);
    if (!draws) continue;
    const { group: key, label, kind, want } = SOURCES()[source];
    ask(key, want);
    group(key).rows.push({ id: source, label, kind, chance: lootChance(draws) });
  }
  const others = (lootItem(id)?.other ?? []).filter((o) => inVersion(o, version));
  for (const o of others) {
    if (!o.group) continue;
    ask(o.group, o.want);
    group(o.group).extra.push(o.text);
  }
  // Se busca uno que lo tenga solo si ahí no sale de ninguna otra parte.
  for (const g of groups.values()) {
    const [want, ...more] = wants.get(g.id);
    if (want && !more.length) g.places = g.places.map((p) => ({ ...p, want }));
  }
  for (const g of groups.values()) g.rows.sort((a, b) => b.chance - a.chance);
  const best = (g) => g.rows[0]?.chance ?? 1; // lo que no tiene tabla es seguro si lo encuentras
  return { groups: [...groups.values()].sort((a, b) => best(b) - best(a)), others: others.filter((o) => !o.group) };
}

/** true si en esa versión hay alguna forma de tenerlo encontrándolo. */
export const isFound = (id, version) => whereToGet(id, version).groups.length > 0;

/**
 * La primera versión donde sale, o undefined si ya salía en la primera de la que hay tablas.
 * @param {string} id
 */
export function foundSince(id) {
  if (isFound(id, FIRST_VERSION)) return undefined;
  const steps = [...Object.values(TABLES[id] ?? {}).flatMap((s) => s.map(([since]) => since)), ...(lootItem(id)?.other ?? []).map((o) => o.since)];
  return steps.filter(Boolean).sort(compareVersions).find((v) => isFound(id, v));
}

/** Los objetos que existen en esa versión y coinciden con lo escrito. Sin nada escrito, todos. */
export function searchLoot(text, version) {
  const items = LOOT_ITEMS().filter((i) => isFound(i.id, version));
  if (!text.trim()) return items;
  return items
    .map((item, i) => ({ item, i, score: matchName(text, item.name, `${item.words ?? ''} ${idWords(item.id)}`) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.item);
}

/** Las plantillas de acabado de esa versión. */
export const trimsAt = (version) => TRIM_IDS.filter((id) => isFound(id, version));

const numbers = perLanguage(() => {
  const of = (digits) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: digits });
  return { whole: of(0), fine: of(1) };
});
const percent = (n) => t('{n} %', { n });

/** "14 %", "2.1 %": con decimal solo si es menos de 10. Nunca redondea a 0 ni a 100. */
export function chanceText(chance) {
  if (chance >= 1) return percent('100');
  if (chance < 0.001) return t('menos de {percent}', { percent: percent(numbers().fine.format(0.1)) });
  return percent((chance < 0.1 ? numbers().fine : numbers().whole).format(Math.min(chance * 100, 99)));
}

const PER = perLanguage(() => ({
  chest: { each: t('por cofre'), oneIn: (n) => t('más o menos 1 de cada {n} cofres', { n }) },
  vault: { each: t('por bóveda'), oneIn: (n) => t('más o menos 1 de cada {n} bóvedas', { n }) },
  dig: { each: t('por bloque raro'), oneIn: (n) => t('más o menos 1 de cada {n} bloques', { n }) },
  pot: { each: t('por jarrón'), oneIn: (n) => t('más o menos 1 de cada {n} jarrones', { n }) },
  mob: { each: t('por criatura'), oneIn: (n) => t('más o menos 1 de cada {n} criaturas', { n }) },
  barter: { each: t('por lingote'), oneIn: (n) => t('más o menos 1 de cada {n} lingotes', { n }) },
  fish: { each: t('por pesca'), oneIn: (n) => t('más o menos 1 de cada {n} pescas', { n }) },
}));

/** "14 % por cofre". */
export const oddsText = ({ kind, chance }) => t('{percent} {each}', { percent: chanceText(chance), each: PER()[kind].each });

/** "más o menos 1 de cada 7 cofres", o null si sale casi siempre. */
export function oneInText({ kind, chance }) {
  const n = Math.round(1 / chance);
  return n >= 2 ? PER()[kind].oneIn(n) : null;
}

/** Dónde sale una plantilla, en un renglón: "Templo del desierto: 14 % por cofre". */
export function bestText(id, version) {
  const { groups } = whereToGet(id, version);
  const [first] = groups;
  if (!first?.rows.length) return '';
  return t('{place}: {odds}', { place: listAnd(groups.map((g) => g.label)), odds: oddsText(first.rows[0]) });
}
