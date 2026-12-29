import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INSIDE_TYPES, WANTS, describeInside, insideKnown, wantsOf } from './inside.mjs';
import { STRUCTURE_TYPES } from './structure-types.mjs';

const texts = (type, details) => describeInside(type, details).facts.map((f) => f.text);

test('se sabe desde la generación 1.18', () => {
  assert.deepEqual(['1.16', '1.17', '1.18', '1.21.60', '26.60'].map(insideKnown), [false, false, true, true, true]);
});

test('si el motor no lo sabe, se dice que no se sabe', () => {
  for (const type of INSIDE_TYPES) {
    const r = describeInside(type, null);
    assert.match(r.facts[0].text, /no se sabe/);
    assert.deepEqual([r.places, r.note], [[], null]);
  }
  assert.deepEqual(texts('stronghold', { eyes: null }), ['No se sabe cuántos ojos trae el portal.']);
});

test('los ojos del portal: ninguno, uno que falta, varios y todos', () => {
  assert.match(texts('stronghold', { eyes: 0 })[0], /ningún ojo/);
  assert.equal(texts('stronghold', { eyes: 3 })[0], '3 de 12 ojos puestos: faltan 9.');
  assert.equal(texts('stronghold', { eyes: 11 })[0], '11 de 12 ojos puestos: falta 1.');
  assert.match(texts('stronghold', { eyes: 12 })[0], /los 12 ojos puestos/);
});

test('la ciudad con barco dice dónde está; sin barco no da ningún lugar', () => {
  const yes = describeInside('end_city', { ship: { x: -329, z: 1340 } });
  assert.match(yes.facts[0].text, /Tiene barco/);
  assert.deepEqual(yes.places.map(({ label, x, y, z }) => [label, x, y, z]), [['Barco', -329, null, 1340]]);
  assert.match(yes.note, /aproximados/);
  const no = describeInside('end_city', { ship: null });
  assert.match(no.facts[0].text, /No tiene barco/);
  assert.deepEqual(no.places, []);
});

test('la aldea: el cofre solo se promete en el herrero de armas que lo tiene', () => {
  const r = describeInside('village', {
    zombie: true, buildings: 21,
    weaponsmiths: [{ x: 1, z: 1, chest: false }, { x: 2, z: 2, chest: true }],
    armorers: [{ x: 3, z: 3 }], toolsmiths: [{ x: 4, z: 4 }],
  });
  assert.deepEqual(r.facts.map((f) => f.id), ['zombie', 'weaponsmith', 'buildings']);
  assert.equal(r.facts[1].text, 'Tiene 1 herrero de armas con cofre.');
  assert.deepEqual(r.places.map((p) => p.label), ['Herrero de armas con cofre', 'Herrero de armas, sin cofre', 'Casa del armero', 'Casa del ferretero']);
  assert.equal(new Set(r.places.map((p) => p.id)).size, 4);
});

test('la fortaleza del Nether dice qué no se ha comprobado, con la altura de los generadores', () => {
  const r = describeInside('fortress', { blazeSpawners: [{ x: 1, y: 64, z: 2 }], wartRooms: [] });
  assert.match(r.note, /verrugas están sin comprobar/);
  assert.equal(r.places[0].y, 64);
  assert.match(r.facts[0].text, /verrugas/);
});

test('la mazmorra dice de qué es su generador, a qué altura está y dónde quedan sus cofres', () => {
  const r = describeInside('dungeon', { mob: 'skeleton', x: 5, y: -30, z: 9, chests: [{ x: 7, y: -30, z: 9 }, { x: 5, y: -30, z: 12 }] });
  assert.deepEqual(r.places.map((p) => [p.label, p.x, p.y, p.z]), [['Generador de esqueletos', 5, -30, 9], ['Cofre', 7, -30, 9], ['Cofre', 5, -30, 12]]);
  assert.equal(new Set(r.places.map((p) => p.id)).size, 3);
  assert.match(r.note, /^Es posible, no seguro/);
  assert.match(texts('dungeon', { mob: 'zombie', x: 0, y: 0, z: 0, chests: [] })[0], /no tiene cofres/);
});

test('se puede buscar una mazmorra de cada monstruo', () => {
  assert.deepEqual(wantsOf('dungeon').map((w) => ['zombie', 'skeleton', 'spider'].filter((mob) => w.matches({ mob }))), [['zombie'], ['skeleton'], ['spider']]);
  for (const w of wantsOf('dungeon')) assert.ok(w.matches({ mob: w.mob }), 'su ícono es el de lo que busca');
});

test('cada tipo de bastión tiene su frase y su condición', () => {
  for (const { id, matches } of wantsOf('bastion_remnant')) {
    assert.ok(texts('bastion_remnant', { kind: id })[0], id);
    assert.equal(matches({ kind: id }), true);
    assert.equal(matches({ kind: 'otro' }), false);
  }
});

test('las condiciones son de tipos conocidos, y no saber nunca cumple', () => {
  for (const [id, w] of Object.entries(WANTS())) {
    assert.ok(INSIDE_TYPES.includes(w.type) && STRUCTURE_TYPES()[w.type], id);
  }
  assert.equal(WANTS().eyes.matches({ eyes: null }), false);
  assert.equal(WANTS().eyes.matches({ eyes: 2 }), false);
  assert.equal(WANTS().eyes.matches({ eyes: 3 }), true);
  assert.equal(WANTS().weaponsmith.matches({ weaponsmiths: [{ x: 0, z: 0, chest: false }] }), false);
});
