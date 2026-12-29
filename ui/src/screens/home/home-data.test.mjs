import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRUCTURE_TYPES } from '../../map/structure-types.mjs';
import { byDay, pendingStructures, placeText, recentActivity, withArticle } from './home-data.mjs';

const NOW = new Date(2026, 11, 23, 18, 0);
const ago = (hours) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
const world = { id: 'w', name: 'Mundo de prueba', createdAt: ago(100) };
const mark = (type, status, hours, extra = {}) => ({ dim: 'overworld', type, predX: 0, predZ: 0, status, realX: null, realZ: null, note: null, updatedAt: ago(hours), ...extra });
const marker = (id, created, updated = created, extra = {}) => ({ id, name: `Lugar ${id}`, dim: 'overworld', x: 0, z: 0, createdAt: ago(created), updatedAt: ago(updated), ...extra });

test('cada estructura lleva su artículo', () => {
  for (const [type, { label }] of Object.entries(STRUCTURE_TYPES())) {
    assert.match(withArticle(type), new RegExp(`^un(a|as)? ${label}$`, 'i'), `falta el artículo de ${type}`);
  }
  assert.equal(withArticle('algo_nuevo'), 'algo_nuevo');
  const labels = Object.keys(STRUCTURE_TYPES()).map(withArticle);
  assert.deepEqual([...new Set(labels)].sort(), [
    'un barranco', 'un bastión en ruinas', 'un campamento abandonado', 'un iglú', 'un lago de lava', 'un monumento oceánico', 'un naufragio',
    'un portal del End', 'un portal en ruinas', 'un pozo del desierto', 'un puesto de saqueadores', 'un templo de la selva', 'un templo del desierto',
    'un tesoro enterrado', 'una aldea', 'una cabaña de bruja', 'una ciudad antigua', 'una ciudad del End', 'una fortaleza', 'una fortaleza del Nether',
    'una geoda de amatista', 'una mansión del bosque', 'una mazmorra', 'una mina abandonada', 'unas cámaras de desafío', 'unas ruinas de un camino',
    'unas ruinas oceánicas',
  ]);
});

test('lo último sale de las fechas guardadas, de lo más nuevo a lo más viejo', () => {
  const list = recentActivity({
    world,
    marks: [mark('village', 'completed', 2), mark('igloo', 'found', 30), mark('mansion', 'missing', 50), mark('shipwreck', 'unchecked', 1)],
    markers: [marker('a', 40, 1), marker('b', 60)],
  });
  assert.deepEqual(list.map((a) => a.text), ['Cambiaste «Lugar a»', 'Completaste una aldea', 'Encontraste un iglú', 'Buscaste una mansión del bosque y no estaba']);
  assert.deepEqual(list[1].pick, { kind: 'mark', type: 'village', dim: 'overworld', x: 0, z: 0 });
  assert.deepEqual(byDay(list, NOW).map((d) => [d.label, d.items.length]), [['Hoy', 2], ['Ayer', 1], ['21 dic 2026', 1]]);
});

test('un marcador del Nether o del End dice dónde está', () => {
  const list = recentActivity({ world, marks: [], markers: [marker('a', 40, 1, { dim: 'nether' }), marker('b', 60, 60, { dim: 'end' }), marker('c', 70)] });
  assert.deepEqual(list.slice(0, 3).map((a) => a.text), ['Cambiaste «Lugar a» en el Nether', 'Guardaste «Lugar b» en el End', 'Guardaste «Lugar c»']);
});

test('una nota sin estado también cuenta, y un mundo recién agregado tiene algo que decir', () => {
  const noted = recentActivity({ world, marks: [mark('village', 'unchecked', 1, { note: 'Hay herrero' })], markers: [] });
  assert.equal(noted[0].text, 'Anotaste algo de una aldea');
  const [photo] = recentActivity({ world, marks: [mark('village', 'unchecked', 1, { photos: [{ id: 'a' }] })], markers: [] });
  assert.equal(photo.text, 'Le pusiste una foto a una aldea');
  const fresh = recentActivity({ world, marks: [], markers: [] });
  assert.deepEqual(fresh.map((a) => [a.text, a.pick]), [['Agregaste este mundo', null]]);
});

test('lo que agregaste y lo que ocultaste', () => {
  const marks = [mark('dungeon', 'unchecked', 1, { added: true }), mark('village', 'found', 2, { added: true }), mark('igloo', 'hidden', 3)];
  assert.deepEqual(recentActivity({ world, marks, markers: [] }).slice(0, 3).map((a) => a.text), ['Agregaste una mazmorra', 'Encontraste una aldea', 'Ocultaste un iglú']);
  const view = { dim: 'overworld', cx: 0, cz: 0 };
  assert.equal(placeText(view, [marker('a', 1, 1, { hidden: true })]), 'X 0, Z 0', 'un marcador oculto no dice dónde estás');
});

test('lo que falta completar va de lo más cercano a lo más lejano, y lo de otra dimensión al final', () => {
  const list = pendingStructures(
    [
      mark('fortress', 'found', 1, { dim: 'nether' }),
      mark('village', 'found', 1, { predX: 900, predZ: 0 }),
      mark('igloo', 'found', 1, { predX: 5000, predZ: 0, realX: 0, realZ: -120 }),
      mark('mansion', 'completed', 1),
    ],
    { dim: 'overworld', x: 0, z: 0 },
  );
  assert.deepEqual(list.map((p) => [p.type, p.where.replace(/\u00a0/g, ' ')]), [
    ['igloo', 'A 120 bloques al norte'],
    ['village', 'A 900 bloques al este'],
    ['fortress', 'En el Nether'],
  ]);
  assert.equal(pendingStructures([mark('village', 'found', 1)], null)[0].where, 'En la superficie');
});

test('dónde te quedaste: cerca de un marcador, o sus coordenadas', () => {
  const markers = [marker('casa', 1, 1, { x: 100, z: 100, name: 'Casa' })];
  assert.equal(placeText({ dim: 'overworld', cx: 20.5, cz: 30.5 }, markers), 'Cerca de «Casa»');
  assert.equal(placeText({ dim: 'nether', cx: 20.5, cz: -30.5 }, markers), 'X 20, Z -31');
});
