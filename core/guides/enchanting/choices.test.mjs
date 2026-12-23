import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choiceFor, cleanChoices, combosFor, isCombo, knownItem, optionsFor, picksIn, setLevel, setMade, setPicks, setUses, toggleHave, togglePick } from './choices.mjs';

const EMPTY = { item: null, anvil: false, items: {} };

test('lo guardado se revisa: lo dañado o viejo se quita', () => {
  for (const bad of [null, undefined, 7, 'x', [], { items: 3 }, { items: { sword: null } }, { item: 'constructor' }]) assert.deepEqual(cleanChoices(bad), EMPTY);
  const saved = {
    item: 'sword',
    anvil: true,
    items: {
      sword: { picks: { sharpness: 9, smite: 2, looting: 0, power: 3, mending: 1, hasOwnProperty: 1 }, uses: 99, made: { sharpness: 4, mending: 1, looting: 1, constructor: 1 }, have: ['sharpness', 'smite', 'levels', 'levels', 4] },
      mace: { picks: { wind_burst: 3, density: 4, unbreaking: 3, fire_aspect: 2 }, made: { wind_burst: 1, density: 4, unbreaking: 1.5, fire_aspect: '1' } },
      boots: { picks: ['x'], uses: -2, made: 'x', have: 'x' },
      hat: { picks: {} },
    },
  };
  assert.deepEqual(cleanChoices(saved), {
    item: 'sword',
    anvil: true,
    items: {
      sword: { picks: { sharpness: 5, mending: 1 }, uses: 6, made: { sharpness: 4 }, have: ['sharpness', 'levels'] },
      mace: { picks: { wind_burst: 3, density: 4, unbreaking: 3, fire_aspect: 2 }, uses: 0, made: {}, have: [] },
      boots: { picks: {}, uses: 0, made: {}, have: [] },
    },
  });
  assert.deepEqual(cleanChoices(JSON.parse(JSON.stringify(cleanChoices(saved)))), cleanChoices(saved));
});

test('prender, apagar y no dejar prender lo que choca', () => {
  let c = togglePick(EMPTY, 'pickaxe', 'fortune');
  assert.deepEqual(choiceFor(c, 'pickaxe').picks, { fortune: 3 });
  assert.equal(togglePick(c, 'pickaxe', 'silk_touch'), c, 'choca');
  assert.equal(togglePick(c, 'pickaxe', 'looting'), c, 'no va en el pico');
  c = togglePick(c, 'pickaxe', 'fortune');
  assert.deepEqual(choiceFor(c, 'pickaxe').picks, {});
});

test('al cambiar un libro o los usos se despaloma lo que ya no es cierto', () => {
  let c = setPicks(EMPTY, 'sword', { sharpness: 5, mending: 1 });
  for (const id of ['sharpness', 'mending', 'levels', 'anvil']) c = toggleHave(c, 'sword', id);
  assert.deepEqual(choiceFor(c, 'sword').have, ['sharpness', 'mending', 'levels']);
  assert.equal(c.anvil, true);
  c = setLevel(c, 'sword', 'sharpness', 4);
  assert.deepEqual(choiceFor(c, 'sword').have, ['mending']);
  c = setUses(toggleHave(c, 'sword', 'levels'), 'sword', 2);
  assert.deepEqual(choiceFor(c, 'sword'), { picks: { sharpness: 4, mending: 1 }, uses: 2, made: {}, have: ['mending'] });
  assert.deepEqual(choiceFor(toggleHave(c, 'sword', 'mending'), 'sword').have, []);
});

test('lo anotado de un libro que se juntó se guarda, y se quita si el libro cambia', () => {
  let c = setPicks(EMPTY, 'sword', { sharpness: 5, looting: 3, mending: 1 });
  const made = () => choiceFor(c, 'sword').made;
  c = setMade(toggleHave(toggleHave(c, 'sword', 'levels'), 'sword', 'looting'), 'sword', 'sharpness', 2);
  assert.deepEqual(made(), { sharpness: 2 });
  assert.deepEqual(choiceFor(c, 'sword').have, ['looting'], 'cambió cuántos niveles hacen falta');
  c = setMade(setMade(c, 'sword', 'looting', 9), 'sword', 'power', 1);
  assert.deepEqual(made(), { sharpness: 2, looting: 2 });
  assert.deepEqual(cleanChoices(JSON.parse(JSON.stringify(c))), c);
  c = setMade(c, 'sword', 'looting', 0);
  assert.deepEqual(made(), { sharpness: 2 });
  c = togglePick(c, 'sword', 'looting');
  assert.deepEqual(made(), { sharpness: 2 }, 'quitar otro no lo toca');
  c = setLevel(c, 'sword', 'sharpness', 4);
  assert.deepEqual(made(), {});
});

test('las opciones dicen con qué chocan y qué no existe todavía', () => {
  const by = (list) => Object.fromEntries(list.map((o) => [o.id, o]));
  const boots = by(optionsFor('boots', { depth_strider: 2 }, '26.60'));
  assert.deepEqual(boots.frost_walker, { id: 'frost_walker', on: false, level: 2, blockedBy: ['depth_strider'], exists: true });
  assert.deepEqual(boots.depth_strider, { id: 'depth_strider', on: true, level: 2, blockedBy: [], exists: true });
  assert.equal(by(optionsFor('leggings', {}, '1.18')).swift_sneak.exists, false);
  assert.equal(by(optionsFor('leggings', {}, '1.19')).swift_sneak.exists, true);
  const mace = by(optionsFor('mace', { density: 5 }, '1.21'));
  assert.deepEqual(['breach', 'smite', 'bane_of_arthropods', 'wind_burst'].map((id) => mace[id].blockedBy.length), [1, 1, 1, 0]);
});

test('en un mundo viejo, lo recomendado no trae lo que falta', () => {
  assert.deepEqual(picksIn({ swift_sneak: 3, mending: 1 }, '1.18'), { mending: 1 });
  const [combo] = combosFor('leggings', '1.18');
  assert.ok(!('swift_sneak' in combo.picks));
  assert.ok(isCombo({ protection: 4, unbreaking: 3, mending: 1 }, combo.picks));
  assert.ok(!isCombo({ protection: 3, unbreaking: 3, mending: 1 }, combo.picks));
});

test('dos caminos que quedan iguales en una versión vieja se ofrecen una vez', () => {
  assert.equal(combosFor('boots', '1.16').length, 2);
  assert.equal(combosFor('boots', '1.14').length, 1);
});

test('solo objetos de la guía', () => {
  assert.equal(knownItem('mace'), 'mace');
  assert.equal(knownItem('toString'), null);
  assert.equal(knownItem(undefined), null);
});
