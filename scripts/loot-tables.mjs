// Escribe core/guides/loot/tables.mjs: en qué tablas de botín de Bedrock sale cada objeto de la
// guía "¿Dónde consigo…?" y con qué tiradas y pesos, en cada versión.
//
//   node scripts/loot-tables.mjs <carpeta>            lo escribe
//   node scripts/loot-tables.mjs <carpeta> --check    solo dice si cambiaría
//   node scripts/loot-tables.mjs <carpeta> --missing  qué tablas de la más nueva no se miran
//
// En <carpeta> va una carpeta por versión ("1.26.70.3") con el behavior_pack/loot_tables de esa
// etiqueta de https://github.com/Mojang/bedrock-samples. Cómo bajarlas: docs/guides/loot.md.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOOT_ITEMS } from '../core/guides/loot/items.mjs';
import { SOURCES } from '../core/guides/loot/sources.mjs';
import { compareVersions, normalizeGameVersion } from '../core/worlds/game-version.mjs';

const OUT = new URL('../core/guides/loot/tables.mjs', import.meta.url);

/** JSON con comentarios y comas de más, como lo escribe el juego. */
export function parseLoose(text) {
  const clean = text
    .replace(/^\uFEFF/, '')
    .replace(/("(?:[^"\\]|\\.)*")|\/\/.*|\/\*[\s\S]*?\*\//g, (_all, string) => string ?? '')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(clean);
}

const bare = (name) => String(name ?? '').replace(/^minecraft:/, '');
const range = (v) => (v !== null && typeof v === 'object' ? [v.min, v.max] : [v, v]);
const functionsOf = (entry) => (entry.functions ?? []).map((f) => ({ ...f, function: bare(f.function) }));

/** Qué parte de las veces que sale la entrada es lo que se busca: casi siempre todo o nada. */
export function shareOf(entry, match) {
  if (!match.ids.includes(bare(entry.name))) return 0;
  const functions = functionsOf(entry);
  // Un objeto con nombre propio ("piglin_banner_pattern") ya no lleva número.
  const data = functions.find((f) => f.function === 'set_data')?.data;
  if (match.data !== undefined && data !== undefined && data !== match.data) return 0;
  if (match.data !== undefined && data === undefined && bare(entry.name) === match.ids[0]) return 0;
  let share = 1;
  if (match.enchanted && !functions.some((f) => /enchant/.test(f.function))) return 0;
  if (match.enchant) {
    // `specific_enchants` los pone todos; `enchant_book_for_trading` escoge uno.
    const all = functions.find((f) => f.function === 'specific_enchants')?.enchants ?? [];
    const one = functions.find((f) => f.function === 'enchant_book_for_trading')?.enchantments ?? [];
    if (!all.some((e) => bare(e.id ?? e) === match.enchant)) share = one.filter((e) => bare(e.name) === match.enchant).length / (one.length || 1);
  }
  // De 0 a 1 es la mitad de las veces ninguno.
  const [min, max] = range(functions.find((f) => f.function === 'set_count')?.count ?? 1);
  return min === 0 ? share * (max / (max + 1)) : share;
}

/** Si la entrada cuenta en ese bioma (null: en ninguno de los que cambian la tabla). */
const entryApplies = (entry, biome) =>
  (entry.conditions ?? []).every((c) => {
    if (bare(c.condition) !== 'biome_has_tag') throw new Error(`Condición sin revisar en una entrada: ${c.condition}`);
    return c.operator === '!=' ? c.tag !== biome : c.tag === biome;
  });

/** Lo que se da por hecho: que lo mataste como pide la etiqueta de SOURCES. */
const ASSUMED = new Set(['killed_by_player', 'killed_by_player_or_pets', 'killed_by_entity', 'damaged_by_entity', 'passenger_of_entity', 'is_baby']);

function gateOf(pool) {
  let gate = 1;
  for (const c of pool.conditions ?? []) {
    const name = bare(c.condition);
    if (name === 'random_chance' || name === 'random_chance_with_looting') gate *= c.chance;
    else if (!ASSUMED.has(name)) throw new Error(`Condición sin revisar en un grupo: ${name}`);
  }
  return gate;
}

/** Peso del objeto y de todo en un grupo; lo que está en otra tabla entra con la parte que le toca. */
function weigh(pool, match, biome, read) {
  let hit = 0;
  let total = 0;
  for (const entry of pool.entries ?? []) {
    if (!entryApplies(entry, biome)) continue;
    const weight = entry.weight ?? 1;
    total += weight;
    if (entry.type === 'item') hit += weight * shareOf(entry, match);
    else if (entry.type === 'loot_table') hit += weight * nestedShare(entry.name, match, biome, read);
  }
  return [hit, total];
}

function nestedShare(name, match, biome, read) {
  const table = read(name.replace(/^loot_tables\//, ''));
  const hits = (table?.pools ?? []).map((pool) => ({ pool, w: weigh(pool, match, biome, read) })).filter((p) => p.w[0] > 0);
  if (!hits.length) return 0;
  const [{ pool, w }] = hits;
  if (hits.length > 1 || range(pool.rolls).some((n) => n !== 1) || gateOf(pool) !== 1) throw new Error(`Una tabla dentro de otra con más de una tirada: ${name}`);
  return w[0] / w[1];
}

/** Lo mata uno solo: de los grupos que piden a cierto asesino cuenta uno, todos traen lo mismo. */
const needsKiller = (pool) => (pool.conditions ?? []).some((c) => bare(c.condition) === 'killed_by_entity');

const clean = (n) => Number(n.toFixed(6));

/** Los grupos de una tabla donde sale el objeto (chance.mjs), o null si no sale. */
export function drawsOf(table, match, biome = null, read = () => null) {
  const draws = [];
  let killed = false;
  for (const pool of table?.pools ?? []) {
    const [hit, total] = weigh(pool, match, biome, read);
    if (!hit || (killed && needsKiller(pool))) continue;
    killed ||= needsKiller(pool);
    const gate = gateOf(pool);
    const [min, max] = range(pool.rolls);
    draws.push([min, max, clean(hit), total, ...(gate === 1 ? [] : [gate])]);
  }
  return draws.length ? draws : null;
}

/** "1.21.0.3" es la 1.21; "1.26.70.3", la 26.70. */
const gameVersion = (tag) => normalizeGameVersion(tag.split('.').slice(0, 3).map(Number).join('.')).replace(/^(1\.\d+)\.0$/, '$1');

function build(folder) {
  const versions = readdirSync(folder)
    .filter((name) => existsSync(join(folder, name, 'behavior_pack', 'loot_tables')))
    .map((tag) => ({ tag, version: gameVersion(tag) }))
    .sort((a, b) => compareVersions(a.version, b.version));
  if (!versions.length) throw new Error(`No hay tablas en ${folder}`);
  const cache = new Map();
  const reader = (tag) => (file) => {
    const path = join(folder, tag, 'behavior_pack', 'loot_tables', file);
    if (!cache.has(path)) cache.set(path, existsSync(path) ? parseLoose(readFileSync(path, 'utf8')) : null);
    return cache.get(path);
  };
  const tables = {};
  for (const item of LOOT_ITEMS()) {
    for (const [id, source] of Object.entries(SOURCES())) {
      if (source.only && !source.only.includes(item.id)) continue;
      const steps = [];
      for (const { tag, version } of versions) {
        const read = reader(tag);
        const draws = drawsOf(read(source.file), item.match, source.biome ?? null, read);
        if (JSON.stringify(draws) !== JSON.stringify(steps.at(-1)?.[1] ?? null)) steps.push([version, draws]);
      }
      if (steps.length) (tables[item.id] ??= {})[id] = steps;
    }
  }
  return { tables, versions, read: reader(versions.at(-1).tag) };
}

function render({ tables, versions }) {
  const rows = Object.entries(tables).map(([item, sources]) => {
    const lines = Object.entries(sources).map(([id, steps]) => `    ${id}: ${JSON.stringify(steps)},`);
    return `  ${item}: {\n${lines.join('\n')}\n  },`;
  });
  return `// Lo escribe scripts/loot-tables.mjs con las tablas de botín oficiales de Bedrock: no lo cambies a mano.
// objeto → fuente (sources.mjs) → [desde qué versión, grupos donde sale (chance.mjs) o null si ya no]

export const FIRST_VERSION = '${versions[0].version}';
export const LAST_VERSION = '${versions.at(-1).version}';

export const TABLES = Object.freeze({
${rows.join('\n')}
});
`;
}

if (process.argv[1]?.endsWith('loot-tables.mjs')) {
  const [folder, option] = process.argv.slice(2);
  if (!folder) throw new Error('Falta la carpeta con las tablas (docs/guides/loot.md).');
  const result = build(folder);
  if (option === '--missing') {
    const used = new Set(Object.values(SOURCES()).map((s) => s.file));
    const newest = join(folder, result.versions.at(-1).tag, 'behavior_pack', 'loot_tables');
    for (const f of readdirSync(newest, { recursive: true, encoding: 'utf8' }).map((name) => name.replaceAll('\\', '/'))) {
      if (!f.endsWith('.json') || /^(blocks|spawners|equipment)\//.test(f) || used.has(f)) continue;
      const found = LOOT_ITEMS().filter((i) => {
        try {
          return drawsOf(result.read(f), i.match, null, result.read);
        } catch (error) {
          console.log(`${f}: ${error.message}`);
          return false;
        }
      });
      if (found.length) console.log(`${f}: ${found.map((i) => i.id).join(', ')}`);
    }
  } else {
    const text = render(result);
    const old = existsSync(OUT) ? readFileSync(OUT, 'utf8').replaceAll('\r\n', '\n') : '';
    if (option === '--check') {
      console.log(old === text ? 'Está al día.' : 'Cambió: vuelve a escribirlo sin --check.');
      if (old !== text) process.exitCode = 1;
    } else {
      writeFileSync(OUT, text);
      console.log(`${Object.keys(result.tables).length} objetos, ${result.versions.length} versiones: de la ${result.versions[0].version} a la ${result.versions.at(-1).version}.`);
    }
  }
}
