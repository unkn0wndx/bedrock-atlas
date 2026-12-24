import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPABILITY_KEYS, MOBILE_CAPABILITIES } from '../api/capabilities.mjs';
import { CONTROL_GROUPS } from './controls.mjs';
import { CATEGORIES, FEATURES, TEXT_LIMITS, featureAvailable, featureOf, featuresByCategory, needsWorld } from './features.mjs';
import { perLanguage } from '../i18n/index.mjs';

const FILE = 'core/guide/features.mjs';
const own = perLanguage(() => FEATURES().filter((f) => f.category !== 'guides'));
const report = (problems) => assert.equal(problems.length, 0, `Arregla esto en ${FILE}:\n- ${problems.join('\n- ')}`);

/** Todos los textos que se leen de una ficha, con el nombre del campo y su límite. */
function textsOf(f) {
  return [
    ['title', f.title, 'title'],
    ['short', f.short, 'short'],
    ['summary', f.summary, 'summary'],
    ['where', f.where, 'where'],
    ...[...f.needs, f.gives].map((p) => ['receta', p.label, 'part']),
    ...f.when.map((t) => ['when', t, 'when']),
    ...f.steps.flatMap(([title, text]) => [
      ['título de un paso', title, 'stepTitle'],
      ['texto de un paso', text, 'stepText'],
    ]),
    ...(f.note ? [['note', f.note, 'note']] : []),
    ...f.asks.map((t) => ['asks', t, 'ask']),
  ];
}

test('cada ficha tiene un id propio y una categoría que existe', () => {
  const seen = new Set();
  const categories = new Set(CATEGORIES().map((c) => c.id));
  const problems = [];
  for (const f of FEATURES()) {
    if (seen.has(f.id)) problems.push(`el id "${f.id}" está repetido`);
    seen.add(f.id);
    if (!/^[a-z]+(-[a-z]+)*$/.test(f.id)) problems.push(`"${f.id}": el id va en minúsculas y con guiones`);
    if (!categories.has(f.category)) problems.push(`"${f.id}": la categoría "${f.category}" no existe`);
  }
  report(problems);
  assert.deepEqual(featuresByCategory().map((c) => c.id), CATEGORIES().map((c) => c.id), 'hay una categoría sin fichas');
});

test('cada ficha dice qué hace, cuándo sirve y cómo se usa', () => {
  const problems = [];
  for (const f of FEATURES()) {
    for (const key of ['title', 'short', 'icon', 'summary', 'where', 'words']) if (!f[key]?.trim()) problems.push(`"${f.id}": falta ${key}`);
    if (!f.gives?.icon || !f.gives?.label) problems.push(`"${f.id}": falta gives`);
    if (!f.asks.length) problems.push(`"${f.id}": falta asks (cómo lo diría alguien que no sabe su nombre)`);
    // La del teclado tiene su propia página (controls.mjs).
    if (f.category === 'guides' || f.id === 'keyboard') continue;
    if (f.needs.length < 1 || f.needs.length > 2) problems.push(`"${f.id}": needs lleva una o dos cosas`);
    if (!f.when.length) problems.push(`"${f.id}": falta when`);
    if (f.steps.length < 2) problems.push(`"${f.id}": faltan pasos`);
  }
  report(problems);
});

test('los textos caben y dicen "semilla"', () => {
  const problems = [];
  for (const f of FEATURES()) {
    for (const [field, text, limit] of textsOf(f)) {
      if (text.length > TEXT_LIMITS[limit]) problems.push(`"${f.id}": ${field} tiene ${text.length} letras y caben ${TEXT_LIMITS[limit]}: "${text}"`);
      if (/\bseeds?\b/i.test(text)) problems.push(`"${f.id}": di "semilla" en ${field}: "${text}"`);
    }
    if (f.steps.length && !f.note?.trim() && f.note !== undefined) problems.push(`"${f.id}": note está vacía`);
  }
  report(problems);
});

test('los enlaces entre fichas existen, sin repetirse ni apuntar a sí mismas', () => {
  const problems = [];
  for (const f of FEATURES()) {
    if (!f.related.length) problems.push(`"${f.id}": falta related`);
    if (new Set(f.related).size !== f.related.length) problems.push(`"${f.id}": related tiene un id repetido`);
    for (const id of f.related) {
      if (id === f.id) problems.push(`"${f.id}": related apunta a sí misma`);
      else if (!featureOf(id)) problems.push(`"${f.id}": related apunta a "${id}", que no existe`);
    }
  }
  report(problems);
});

test('una función que el teléfono no tiene lo declara, y las guías del juego sirven en todos lados', () => {
  const problems = FEATURES().filter((f) => f.requires && !CAPABILITY_KEYS.includes(f.requires)).map((f) => `"${f.id}": la capacidad "${f.requires}" no existe`);
  report(problems);
  const onPhone = FEATURES().filter((f) => featureAvailable(f, MOBILE_CAPABILITIES));
  assert.ok(onPhone.length < FEATURES().length);
  assert.ok(onPhone.some((f) => f.id === 'sync-setup'));
  assert.ok(FEATURES().filter((f) => f.category === 'guides').every((f) => featureAvailable(f, MOBILE_CAPABILITIES)));
  assert.equal(needsWorld(featureOf('nearest')), true);
  assert.equal(needsWorld(featureOf('copy-seed')), true);
  assert.equal(needsWorld(featureOf('add-world')), false);
});

test('la hoja de teclas y gestos no tiene huecos', () => {
  assert.ok(own().length > 0);
  for (const g of CONTROL_GROUPS()) {
    assert.ok(g.title && g.items.length, g.id);
    for (const i of g.items) assert.ok(i.does && (i.on || i.keys?.length), `${g.id}: ${i.does}`);
  }
});
