import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { groupOf } from './structure-types.mjs';
import {
  DEFAULT_MAP_LAYERS,
  activeTypesFor,
  countByCategory,
  countByType,
  defaultTypeOn,
  emptyViewHint,
  enabledTypes,
  filterSections,
  filterSummary,
  hideAllTypes,
  isTypeOn,
  parseMapLayers,
  parseTypeChoices,
  serializeTypeChoices,
  setType,
  showAllTypes,
  toggleType,
  withoutUnreliable,
} from './type-filter.mjs';

const engine = await loadEngine();
const OFF = { showUnreliable: false };
const ON = { showUnreliable: true };

test('sin nada elegido, cada tipo sale como su capa: minas, tesoros y mazmorras apagados', () => {
  for (const t of ['village', 'pillager_outpost', 'monument', 'stronghold', 'fortress', 'end_city']) {
    assert.equal(defaultTypeOn(t, OFF), true, t);
  }
  for (const t of ['mineshaft', 'buried_treasure', 'dungeon']) assert.equal(defaultTypeOn(t, OFF), false, t);
});

test('geodas, lagos de lava y barrancos siguen el ajuste de poco confiables', () => {
  for (const t of ['amethyst_geode', 'lavalake', 'ravine']) {
    assert.equal(defaultTypeOn(t, OFF), false, t);
    assert.equal(defaultTypeOn(t, undefined), false, t);
    assert.equal(defaultTypeOn(t, ON), true, t);
  }
});

test('un tipo nuevo del motor sale prendido', () => {
  assert.equal(defaultTypeOn('cueva_de_hielo', OFF), true);
  assert.equal(isTypeOn({}, 'cueva_de_hielo', OFF), true);
});

test('prender y apagar un tipo guarda solo lo que difiere del valor por defecto', () => {
  let c = toggleType({}, 'village', OFF);
  assert.deepEqual(c, { village: false });
  c = toggleType(c, 'village', OFF);
  assert.deepEqual(c, {});
  c = setType(c, 'mineshaft', true, OFF);
  assert.deepEqual(c, { mineshaft: true });
  assert.equal(isTypeOn(c, 'mineshaft', OFF), true);
  assert.deepEqual([...enabledTypes(['village', 'mineshaft', 'dungeon'], c, OFF)], ['village', 'mineshaft']);
});

test('"Mostrar todas" no prende las poco confiables; "Ocultar todas" apaga todo', () => {
  const types = ['village', 'mineshaft', 'amethyst_geode'];
  const all = showAllTypes({ village: false }, types, OFF);
  assert.deepEqual([...enabledTypes(types, all, OFF)], ['village', 'mineshaft']);
  const none = hideAllTypes(all, types, ON);
  assert.equal(enabledTypes(types, none, ON).size, 0);
});

test('las elecciones de poco confiables no se guardan y se olvidan al cambiar el ajuste', () => {
  const c = { amethyst_geode: true, village: false };
  assert.deepEqual(JSON.parse(serializeTypeChoices(c)), { village: false });
  assert.deepEqual(withoutUnreliable(c), { village: false });
  const same = { village: false };
  assert.equal(withoutUnreliable(same), same, 'sin cambios devuelve el mismo objeto');
});

test('leer lo guardado tolera basura y descarta lo que no es un tipo con sí o no', () => {
  assert.deepEqual(parseTypeChoices(null), {});
  assert.deepEqual(parseTypeChoices('no es json'), {});
  assert.deepEqual(parseTypeChoices('[1,2]'), {});
  assert.deepEqual(parseTypeChoices('"village"'), {});
  assert.deepEqual(
    parseTypeChoices(JSON.stringify({ village: false, mineshaft: true, ravine: true, 'Mal Nombre': true, monument: 'sí', cueva_de_hielo: false })),
    { village: false, mineshaft: true, cueva_de_hielo: false },
  );
  const c = { village: false, dungeon: true };
  assert.deepEqual(parseTypeChoices(serializeTypeChoices(c)), c);
});

test('capas extra: marcadores y spawn prendidos, cuadrícula apagada, y se leen con tolerancia', () => {
  assert.deepEqual(parseMapLayers(null), DEFAULT_MAP_LAYERS);
  assert.deepEqual(parseMapLayers('basura'), DEFAULT_MAP_LAYERS);
  assert.deepEqual(parseMapLayers('{"grid":true,"markers":"no","otra":true}'), { markers: true, spawn: true, grid: true });
});

test('cada tipo usa el alejamiento máximo de su capa y avisa cuáles quedaron lejos', () => {
  const types = ['village', 'mineshaft', 'ravine'];
  const enabled = new Set(types);
  const near = activeTypesFor(types, enabled, 1);
  assert.deepEqual([...near.predicted], types);
  assert.equal(near.tooFar, false);
  const mid = activeTypesFor(types, enabled, groupOf('mineshaft').maxBpp);
  assert.deepEqual([...mid.predicted], ['village', 'mineshaft']);
  assert.deepEqual([...mid.farTypes], ['ravine']);
  const far = activeTypesFor(types, enabled, 4);
  assert.deepEqual([...far.predicted], ['village']);
  assert.deepEqual([...far.farTypes], ['mineshaft', 'ravine']);
  assert.ok(far.marked.has('mineshaft'), 'tus marcas se siguen viendo de lejos');
  assert.equal(far.tooFar, true);
  const off = activeTypesFor(types, new Set(['mineshaft']), 1);
  assert.equal(off.predicted.has('village'), false);
  assert.equal(off.marked.has('village'), false);
});

test('tus marcas de un tipo que no sale en los filtros se siguen viendo', () => {
  const { predicted, marked, farTypes } = activeTypesFor(['village'], new Set(), 64);
  assert.ok(marked.has('dungeon') && marked.has('end_gateway'));
  assert.equal(predicted.has('dungeon'), false, 'no se le piden al motor');
  assert.equal(farTypes.has('dungeon'), false, 'no pide acercarse para verlas');
});

test('el panel agrupa las comunes, luego minas y tesoros, y al final las poco confiables', () => {
  const sections = filterSections(['ravine', 'mineshaft', 'village', 'monument', 'cueva_de_hielo', 'pillager_outpost']);
  assert.deepEqual(
    sections.map((s) => [s.id, s.types]),
    [
      ['common', ['village', 'pillager_outpost', 'monument', 'cueva_de_hielo']],
      ['numerous', ['mineshaft']],
      ['unreliable', ['ravine']],
    ],
  );
  assert.equal(sections[2].unreliable, true);
  assert.deepEqual(filterSections([]), []);
});

test('cada dimensión tiene en el panel exactamente sus tipos, sin repetir', () => {
  for (const [dimName, dim] of Object.entries(DIM)) {
    const w = engine.world({ version: '1.21.60', seed: '4242', dim });
    try {
      const here = w.structureTypesHere();
      const listed = filterSections(here).flatMap((s) => s.types);
      assert.deepEqual([...listed].sort(), [...here].sort(), dimName);
      assert.equal(new Set(listed).size, listed.length, dimName);
    } finally {
      w.dispose();
    }
  }
});

test('el resumen cuenta cuántos tipos se ven', () => {
  assert.deepEqual(filterSummary(['village', 'monument', 'mineshaft'], new Set(['village', 'monument'])), { shown: 2, total: 3 });
});

test('la zona cuenta por tipo (de más a menos) y los marcadores por categoría', () => {
  const items = [{ type: 'village' }, { type: 'monument' }, { type: 'village' }, { type: 'igloo' }];
  assert.deepEqual(
    countByType(items).map((r) => [r.type, r.count]),
    [['village', 2], ['igloo', 1], ['monument', 1]],
  );
  assert.equal(countByType(items)[0].label, 'Aldea');
  const markers = [{ category: 'farm' }, { category: 'base' }, { category: 'farm' }, { category: 'rara' }];
  assert.deepEqual(
    countByCategory(markers).map((r) => [r.label, r.count]),
    [['Base', 1], ['Granja', 2], ['rara', 1]],
  );
});

test('sin estructuras a la vista dice hacia dónde ir', () => {
  assert.match(emptyViewHint({ dim: 'end', bpp: 2, center: { x: 0, z: 0 } }), /ciudades del End.*1,000 bloques.*aléjate o muévete/);
  assert.equal(emptyViewHint({ dim: 'end', bpp: 2, center: { x: 5000, z: 0 } }), 'No hay estructuras a la vista: aléjate o muévete');
  assert.equal(emptyViewHint({ dim: 'overworld', bpp: 8, center: { x: 0, z: 0 } }), 'No hay estructuras a la vista: muévete', 'más lejos se dejan de ver');
});
