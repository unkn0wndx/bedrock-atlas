import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPlaceList } from './coord-list.mjs';

const brief = (p) => [p.name, p.x, p.y, p.z, p.dim];
const read = (text, options) => readPlaceList(text, options).places.map(brief);
const one = (text) => {
  const { places, pending } = readPlaceList(text);
  assert.equal(pending.length, 0, `${text}: ${JSON.stringify(pending)}`);
  assert.equal(places.length, 1, text);
  return places[0];
};
const O = 'overworld';

test('el nombre va antes o después, con dos o tres números y de muchas formas', () => {
  const cases = {
    'Base 120 64 -340': ['Base', 120, 64, -340, O],
    '120 64 -340 Base': ['Base', 120, 64, -340, O],
    'Base 120 -340': ['Base', 120, null, -340, O],
    'Base: 120, 64, -340': ['Base', 120, 64, -340, O],
    'Base:120,64,-340': ['Base', 120, 64, -340, O],
    'Base (120, 64, -340)': ['Base', 120, 64, -340, O],
    'Base [120/64/-340]': ['Base', 120, 64, -340, O],
    'Base - 120 64 -340': ['Base', 120, 64, -340, O],
    'Base – 120 64 –340': ['Base', 120, 64, -340, O],
    'Base — 120 64 −340': ['Base', 120, 64, -340, O],
    'Base 120 ~ -340': ['Base', 120, null, -340, O],
    'Base = 120 / 64 / -340': ['Base', 120, 64, -340, O],
    '• Base 120 64 -340': ['Base', 120, 64, -340, O],
    '- Base 120 64 -340': ['Base', 120, 64, -340, O],
    '- [ ] Base 120 64 -340': ['Base', 120, 64, -340, O],
    '- -120 64 -340': ['', -120, 64, -340, O],
    '3. Base 120 64 -340': ['Base', 120, 64, -340, O],
    '3) 120 64 -340': ['', 120, 64, -340, O],
    '**Base** 120 64 -340': ['Base', 120, 64, -340, O],
    'Morí en 120 64 -340': ['Morí', 120, 64, -340, O],
    'La casa está en 120 64 -340': ['La casa', 120, 64, -340, O],
    'Posición: 184, 70, -96': ['', 184, 70, -96, O],
    'Casa (vieja) 120 64 -340': ['Casa (vieja)', 120, 64, -340, O],
    '120 64 -340: Casa (vieja)': ['Casa (vieja)', 120, 64, -340, O],
    'Base;120;64;-340': ['Base', 120, 64, -340, O],
    'Base\t120\t64\t-340': ['Base', 120, 64, -340, O],
    '| Base | 120 | 64 | -340 |': ['Base', 120, 64, -340, O],
    '"Base",120,64,-340': ['Base', 120, 64, -340, O],
    'Base 120.7 64.0 -340.2': ['Base', 120, 64, -341, O],
    'Base 120.537 64.00000 -340.224': ['Base', 120, 64, -341, O],
    'Base 1,240, 64, -3,500': ['Base', 1240, 64, -3500, O],
    'Base 1\u202f240 64 -3\u00a0500': ['Base', 1240, 64, -3500, O],
    '🏠 Casa 120 64 -340': ['🏠 Casa', 120, 64, -340, O],
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(brief(one(text)), expected, text);
});

test('X, Y y Z con su letra, en cualquier orden', () => {
  const cases = {
    'Base X 120 Y 64 Z -340': [120, 64, -340],
    'Base x:120 y:64 z:-340': [120, 64, -340],
    'Base X=120, Z=-340': [120, null, -340],
    'Base Z: -340, X: 120': [120, null, -340],
    'Base x120 z-340': [120, null, -340],
    'Base X: 120 Y: 64 Z: - 340': [120, 64, -340],
    'Base 120x 64y -340z': [120, 64, -340],
    'Base X 1,240 · Z -500': [1240, null, -500],
  };
  for (const [text, [x, y, z]] of Object.entries(cases)) assert.deepEqual(brief(one(text)), ['Base', x, y, z, O], text);
});

test('los números del nombre no son coordenadas', () => {
  assert.deepEqual(brief(one('Aldea 2 120 64 -340')), ['Aldea 2', 120, 64, -340, O]);
  assert.deepEqual(brief(one('Aldea 2: 120 -340')), ['Aldea 2', 120, null, -340, O]);
  assert.deepEqual(brief(one('Aldea 2 - 120 64 -340')), ['Aldea 2', 120, 64, -340, O]);
  assert.deepEqual(brief(one('120 64 -340 2 cofres')), ['2 cofres', 120, 64, -340, O]);
  assert.deepEqual(brief(one('Granja 2x2 120 64 -340')), ['Granja 2x2', 120, 64, -340, O]);
  assert.deepEqual(brief(one('Base #2 120 -340')), ['Base #2', 120, null, -340, O]);
  assert.deepEqual(brief(one('Mina 24/12/2026 100 12 30')), ['Mina 24/12/2026', 100, 12, 30, O]);
  assert.deepEqual(brief(one('Base 10/12/24')), ['Base', 10, 12, 24, O]);
  assert.equal(readPlaceList('24/12/2026').places.length, 0);
  assert.deepEqual(brief(one('12/05/2024 Base 120 64 -340')), ['12/05/2024 Base', 120, 64, -340, O]);
});

test('«Aldea 2 120 -340» se decide con los demás renglones, y sin ellos se pide revisar', () => {
  assert.deepEqual(read('Base 100 -50\nAldea 2 120 -340')[1], ['Aldea 2', 120, null, -340, O]);
  const withY = readPlaceList('Base 100 64 -50\nCueva 5 12 -40').places[1];
  assert.deepEqual([...brief(withY), withY.doubt], ['Cueva', 5, 12, -40, O, null]);
  assert.equal(one('Aldea 2 120 -340').doubt, 'name');
  assert.equal(readPlaceList('Base 100 64 -50\nCasa 10 20\nAldea 2 120 -340').places[2].doubt, 'name', 'con los dos revueltos no se sabe');
  assert.deepEqual(brief(one('Aldea 2 1200 -340')), ['Aldea 2', 1200, null, -340, O], '1200 no puede ser una altura');
});

test('la dimensión, en el renglón o como título de sección', () => {
  const text = `Base 1 2
== NETHER ==
Fortaleza 12 70 -3
Portal: 15, 64, -42
The End:
Barco 1200 80 40
Overworld
Aldea 300 -50`;
  assert.deepEqual(read(text).map((r) => r[4]), [O, 'nether', 'nether', 'end', O]);
  assert.equal(readPlaceList(text).pending.length, 0, 'los títulos no quedan pendientes');
  for (const [title, dim] of [['Coordenadas del Nether', 'nether'], ['En el Nether:', 'nether'], ['No Nether', 'nether'], ['Dans le Nether', 'nether'], ['# Nether', 'nether'], ["Dans l'End", 'end'], ['Fim', 'end'], ['Fin', 'end'], ['Superfície', O], ['Surface', O]]) {
    assert.equal(read(`${title}\nLugar 1 2`, { dim: dim === O ? 'nether' : O })[0][4], dim, title);
  }
  for (const [line, name, dim] of [
    ['Fortaleza (Nether) 12 70 -3', 'Fortaleza', 'nether'],
    ['Nether: Fortaleza 12 70 -3', 'Fortaleza', 'nether'],
    ['Fortaleza 12 70 -3 Nether', 'Fortaleza', 'nether'],
    ['Fortaleza,12,70,-3,Nether', 'Fortaleza', 'nether'],
    ['Fortaleza - Nether - 12 70 -3', 'Fortaleza', 'nether'],
    ['Fortaleza del Nether 12 70 -3', 'Fortaleza del Nether', 'nether'],
    ['Nether fortress 12 70 -3', 'Nether fortress', 'nether'],
    ['End city 1200 60 40', 'End city', 'end'],
    ['Dead end 12 70 -3', 'Dead end', O],
    ['Portal al Nether 96 65 -150', 'Portal al Nether', O],
    ['Nether portal 96 65 -150', 'Nether portal', O],
    ['Camino al Nether 96 65 -150', 'Camino al Nether', O],
    ['Mina de netherita 96 15 -150', 'Mina de netherita', O],
  ]) {
    const p = one(line);
    assert.deepEqual([p.name, p.dim], [name, dim], line);
  }
});

test('el nombre puede ir en el renglón de arriba', () => {
  assert.deepEqual(read('Base principal\n120 64 -340\n\nGranja\n10 20'), [['Base principal', 120, 64, -340, O], ['Granja', 10, null, 20, O]]);
  assert.deepEqual(read('Aldeas:\n1 2\n3 4').map((r) => r[0]), ['Aldeas', 'Aldeas 2']);
});

test('dos lugares en un renglón se separan solo si está claro', () => {
  assert.deepEqual(read('Portal 100 64 200 -> Nether 12 70 25'), [['Portal', 100, 64, 200, O], ['Portal', 12, 70, 25, 'nether']]);
  assert.deepEqual(read('Base 1 2; Granja 3 4'), [['Base', 1, null, 2, O], ['Granja', 3, null, 4, O]]);
  assert.equal(readPlaceList('Base 1 2 y Granja 3 4').pending[0].why, 'unclear');
});

test('lo que no se entiende queda pendiente, tal cual y con su dimensión', () => {
  const { places, pending } = readPlaceList('Mis cosas\nBase 120 64 -340\nNether\ncomprar pan\nFortaleza 70\n1 2 3 4 5\nLejos 99999999 64 0\nRoto 120 64 -340b\n¡Listo!');
  assert.equal(places.length, 1);
  assert.deepEqual(pending.map((p) => [p.text, p.why, p.dim]), [
    ['Mis cosas', 'no-coords', O],
    ['comprar pan', 'no-coords', 'nether'],
    ['Fortaleza 70', 'no-coords', 'nether'],
    ['1 2 3 4 5', 'unclear', 'nether'],
    ['Lejos 99999999 64 0', 'unclear', 'nether'],
    ['Roto 120 64 -340b', 'unclear', 'nether'],
    ['¡Listo!', 'no-coords', 'nether'],
  ]);
  assert.deepEqual(readPlaceList(' \n--- \n\n'), { places: [], pending: [] });
  assert.equal(readPlaceList(`Base ${'1 '.repeat(5000)}`).pending.length, 1);
});

test('lo dudoso se señala', () => {
  const dots = one('Base 1.240 64 -500');
  assert.deepEqual([dots.x, dots.doubt], [1240, 'thousands']);
  assert.equal(one('Base 1,240,64,-340').doubt, 'thousands');
  assert.equal(one('Aldea 2 120 64 -340').doubt, null);
  assert.equal(one('Base 120 -340 64').doubt, 'height');
  assert.equal(readPlaceList('Nether\nTecho: 10 -5 20').places[0].doubt, 'height');
  assert.equal(one('Base 120 64 -340').doubt, null);
});

test('la categoría sale del nombre, en los cuatro idiomas', () => {
  const cases = { 'Mi casa': 'base', Home: 'base', Maison: 'base', Almacén: 'storage', Coffre: 'storage', Baú: 'storage', 'Granja de hierro': 'farm', 'Iron farm': 'farm', 'Ferme à fer': 'farm', 'Portail': 'portal', 'Portal de la base': 'portal', Aldea: 'other', Casamata: 'other' };
  for (const [name, category] of Object.entries(cases)) assert.equal(one(`${name} 1 2`).category, category, name);
});

test('un nombre larguísimo se recorta y completo queda en la nota; lo que sigue a los números, también', () => {
  const long = `Base ${'muy '.repeat(40)}lejos`;
  const p = one(`${long} 1 2`);
  assert.ok(p.name.length <= 100);
  assert.equal(p.note, long);
  const q = one('Base (120 64 -340) tiene tres cofres');
  assert.deepEqual([q.name, q.note], ['Base', 'tiene tres cofres']);
});

test('pasado el límite, lo demás queda pendiente', () => {
  const { places, pending } = readPlaceList('A 1 2\nB 3 4\nC 5 6\nD 7 8', { max: 2 });
  assert.deepEqual(places.map((p) => p.name), ['A', 'B']);
  assert.deepEqual(pending.map((p) => [p.text, p.why]), [['C 5 6', 'limit'], ['D 7 8', 'limit']]);
});

test('una libreta de verdad, con todo revuelto', () => {
  const { places, pending } = readPlaceList(`MUNDO SURVIVAL (con los primos)

- casa principal: x 120, y 64, z −340
- Aldea de los herreros 1,204 -88
2) granja de creepers -> -560 / 90 / 1.310
Cueva con diamantes!! (X: 88 Y: -54 Z: 410)
 mansión lejísimos 8450 70 -12300 llevar tótems

NETHER
portal casa 15 64 -42
Fortaleza (blazes) -130, 66, 201
bastión ???

End
ciudad con barco 1340 62 -880
preguntarle a Beto por la suya`);
  assert.deepEqual(places.map(brief), [
    ['casa principal', 120, 64, -340, O],
    ['Aldea de los herreros', 1204, null, -88, O],
    ['granja de creepers', -560, 90, 1310, O],
    ['Cueva con diamantes!!', 88, -54, 410, O],
    ['mansión lejísimos', 8450, 70, -12300, O],
    ['portal casa', 15, 64, -42, 'nether'],
    ['Fortaleza (blazes)', -130, 66, 201, 'nether'],
    ['ciudad con barco', 1340, 62, -880, 'end'],
  ]);
  assert.equal(places[4].note, 'llevar tótems');
  assert.deepEqual(pending.map((p) => p.text), ['MUNDO SURVIVAL (con los primos)', 'bastión ???', 'preguntarle a Beto por la suya']);
});
