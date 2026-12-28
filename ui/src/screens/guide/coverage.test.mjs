// Mantiene viva la Guía: si aparece una herramienta, una pantalla, un ajuste, una opción del menú
// del mapa, una capacidad o una guía del juego sin ficha en core/guide/features.mjs, falla y dice
// cuál. También revisa que "Probar" lleve a algo que existe.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CAPABILITY_KEYS } from '../../../../core/api/capabilities.mjs';
import { DEFAULT_SETTINGS } from '../../../../core/db/settings.mjs';
import { FEATURES, THEMES, gameGuideFeatures } from '../../../../core/guide/features.mjs';
import { oreById } from '../../../../core/guides/mining/ores.mjs';
import { GAME_GUIDES } from '../../../../core/guides/registry.mjs';
import { VIEWS } from '../../../../core/guides/villagers/memory.mjs';
import { NAV_ITEMS } from '../../components/nav-items.js';
import { isDrawing } from '../../map/drawing.test-helper.mjs';
import { INTENT_LAYERS, INTENT_TYPES } from '../../map/map-intent.mjs';
import { MAP_TOOLS, pointMenuItems } from '../../map/map-tools.mjs';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import { findFeatureIcon } from './icons.mjs';
import { SITUATIONS } from './situations.mjs';
import { perLanguage } from '../../../../core/i18n/index.mjs';

const FILE = 'core/guide/features.mjs';
const SRC = fileURLToPath(new URL('../../', import.meta.url));

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' });
const read = (list) => list.map((f) => readFileSync(SRC + f, 'utf8')).join('\n');
const source = read(files.filter((f) => f.endsWith('.jsx')));
/** Los textos de la app, sin los de la propia Guía. */
const appTexts = read(files.filter((f) => /\.(jsx|js|mjs)$/.test(f) && !f.includes('.test.') && !/[\\/]guides?[\\/]/.test(f)));

/** Entre «» pero no son textos de la app: una opción del juego y ejemplos de búsqueda. */
const NOT_OURS = new Set(['Mostrar coordenadas', 'me morí', 'elytra']);

/** Todo lo que la app tiene y la Guía debe explicar: llave de `covers` → qué es. */
const NEEDED = perLanguage(() => new Map([
  ...NAV_ITEMS().map((n) => [`screen:${n.id}`, `la pantalla "${n.label}"`]),
  ...MAP_TOOLS().map((t) => [`tool:${t.id}`, `la herramienta del mapa "${t.label}"`]),
  ...Object.keys(DIM_LABELS()).flatMap((dim) => pointMenuItems(dim, null, { biome: 'plains', share: true }).map((m) => [`menu:${m.id}`, `la opción del menú del mapa "${m.label}"`])),
  ...Object.keys(DEFAULT_SETTINGS).map((k) => [`setting:${k}`, `el ajuste "${k}"`]),
  ...CAPABILITY_KEYS.map((k) => [`cap:${k}`, `la capacidad "${k}"`]),
  ...GAME_GUIDES().map((g) => [`guide:${g.id}`, `la guía del juego "${g.title}"`]),
]));

test('todo lo que tiene la app está en la Guía', () => {
  const covered = new Set(FEATURES().flatMap((f) => f.covers));
  const missing = [...NEEDED()].filter(([key]) => !covered.has(key));
  assert.equal(
    missing.length,
    0,
    `La Guía no explica esto. Agrega su ficha en ${FILE}, o ponlo en \`covers\` de la ficha que ya lo explica:\n${missing
      .map(([key, what]) => (key.startsWith('guide:') ? `- ${what}: ponla en GUIDE_SEARCH` : `- ${what}: covers: ['${key}']`))
      .join('\n')}`,
  );
});

test('la Guía no explica cosas que ya no existen', () => {
  const stale = FEATURES().flatMap((f) => f.covers.filter((key) => !NEEDED().has(key)).map((key) => `- "${f.id}": ${key}`));
  assert.equal(stale.length, 0, `Esto ya no está en la app. Actualiza o quita la ficha en ${FILE}:\n${stale.join('\n')}`);
});

test('cada ícono está dibujado', async () => {
  const problems = [];
  for (const f of FEATURES()) {
    for (const key of new Set([f.icon, f.gives.icon, ...f.needs.map((p) => p.icon)])) {
      const [kind, id] = key.split(':');
      const drawing = kind === 'guide' ? (await import(`../guides/${id}/icons.mjs`)).GUIDE_ICON : findFeatureIcon(key);
      if (!isDrawing(drawing)) problems.push(`- "${f.id}": ${key}`);
    }
  }
  assert.equal(problems.length, 0, `Estos íconos no existen. Dibújalos en ui/src/screens/guide/icons.mjs:\n${problems.join('\n')}`);
});

test('"Probar" lleva a algo que existe', () => {
  const screens = new Set(NAV_ITEMS().map((n) => n.id));
  const pages = new Set(FEATURES().map((f) => f.id));
  const problems = [];
  for (const { id, open } of FEATURES()) {
    if (!open || !screens.has(open.screen)) {
      problems.push(`- "${id}": open.screen no es una pantalla`);
      continue;
    }
    const { intent, spot, page } = open;
    if (page && !(open.screen === 'guide' && pages.has(page))) problems.push(`- "${id}": la página "${page}" no existe`);
    if (spot && !new RegExp(`(data-spot|\\bspot)=(\\{[^}]*)?["'][^"'}]*\\b${spot}\\b`).test(source) && !(spot in DEFAULT_SETTINGS && source.includes('data-spot={s.key}') && source.includes(`'${spot}'`)))
      problems.push(`- "${id}": ninguna pantalla tiene data-spot="${spot}"`);
    if (!intent) continue;
    if (open.screen !== 'map') problems.push(`- "${id}": intent solo lo entiende el mapa`);
    if (!INTENT_TYPES.includes(intent.type)) problems.push(`- "${id}": el mapa no entiende "${intent.type}" (ui/src/map/map-intent.mjs)`);
    if (intent.type === 'tool' && !MAP_TOOLS().some((t) => t.id === intent.tool)) problems.push(`- "${id}": la herramienta "${intent.tool}" no existe`);
    if (intent.type === 'layer' && !INTENT_LAYERS()[intent.layer]) problems.push(`- "${id}": la capa "${intent.layer}" no existe`);
  }
  assert.equal(problems.length, 0, `Corrige \`open\` en ${FILE}:\n${problems.join('\n')}`);
});

test('las situaciones de la portada llevan a una página que existe y entiende lo que se le pide', () => {
  const opens = {
    mining: (params) => oreById(params.ore),
    villagers: (params) => VIEWS.includes(params.view),
  };
  for (const s of SITUATIONS()) {
    assert.ok(FEATURES().some((f) => f.id === s.page), `"${s.label}": la página "${s.page}" no existe`);
    if (s.params) assert.ok(opens[s.page]?.(s.params), `"${s.label}": ${s.page} no entiende ${JSON.stringify(s.params)}`);
  }
});

test('cada tema y cada guía del juego tiene su color', () => {
  const css = readFileSync(new URL('./guide.css', import.meta.url), 'utf8');
  const missing = [...THEMES(), ...gameGuideFeatures()].filter(({ id }) => !css.includes(`[data-plate='${id}']`)).map((x) => x.id);
  assert.deepEqual(missing, [], 'Agrega su --plate en ui/src/screens/guide/guide.css');
});

test('los botones que nombran los pasos existen', () => {
  const problems = [];
  for (const f of FEATURES()) {
    const text = [...f.steps.flat(), ...f.when, f.note ?? '', f.where ?? ''].join('\n');
    for (const [, name] of text.matchAll(/«([^»]+)»/g)) {
      // «Volver a…» es el principio de un texto que cambia.
      if (!NOT_OURS.has(name) && !appTexts.includes(name.replace(/…$/, ''))) problems.push(`- "${f.id}": «${name}»`);
    }
  }
  assert.equal(problems.length, 0, `Estos textos ya no están en la app. Corrige sus pasos en ${FILE}:\n${problems.join('\n')}`);
});

test('la barra rápida de Inicio usa fichas que existen', () => {
  const idsOf = (name) => new RegExp(`\\b${name} = \\[([^\\]]+)\\]`).exec(source)[1].match(/[\w-]+/g);
  const pc = idsOf('QUICK_IDS');
  const phone = idsOf('PHONE_SLOTS');
  assert.equal(pc.length, 9, 'son nueve espacios, para las teclas 1 a 9');
  assert.equal(phone.length, 8, 'en el teléfono son dos renglones de cuatro');
  assert.deepEqual([...pc, ...phone].filter((id) => !FEATURES().some((f) => f.id === id)), []);
});
