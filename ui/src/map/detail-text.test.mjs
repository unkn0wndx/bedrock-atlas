import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axis, blocksText, markerLookText, markerPlaceText, spawnDistanceText, stateText, structurePlaceText, toolNoteText } from './detail-text.mjs';

const plain = (text) => text.replaceAll('\u00a0', ' ');

test('un número nunca queda solo en otro renglón', () => {
  assert.equal(axis('X', -264), 'X\u00a0-264');
  assert.equal(blocksText(1240), 'a\u00a01,240\u00a0bloques');
  assert.equal(spawnDistanceText(0, 1240, { x: 0, z: 0 }), 'a\u00a01,240\u00a0bloques del spawn');
  assert.equal(plain(spawnDistanceText(1, 0, { x: 0, z: 0, dim: 'end' })), 'a 1 bloque del centro del End');
  assert.equal(spawnDistanceText(1, 0, null), null, 'sin saber dónde es, no se dice nada');
});

test('de una estructura se dice de dónde sale su lugar', () => {
  const at = (more) => plain(structurePlaceText({ x: 136, z: -264, ...more }, null));
  assert.equal(at({}), 'Predicha en X 136 · Z -264');
  assert.equal(at({ moved: true }), 'Está en X 136 · Z -264');
  assert.equal(at({ added: true, moved: true }), 'Agregada por ti en X 136 · Z -264');
  assert.equal(plain(structurePlaceText({ x: 3, z: 4 }, { x: 0, z: 0 })), 'Predicha en X 3 · Z 4 · a 5 bloques del spawn');
});

test('que esté movida se dice junto a su estado, no en lugar de él', () => {
  assert.equal(stateText({ status: 'completed' }), 'Completada');
  assert.equal(stateText({ status: 'completed', moved: true }), 'Completada · Movida');
  assert.equal(stateText({ status: 'found', orphan: true }), 'Huérfana');
});

test('de un marcador, su categoría y su Y si la tiene', () => {
  const marker = { category: 'base', x: 120, y: null, z: -120 };
  assert.equal(plain(markerPlaceText(marker, null)), 'Mi marcador · Base · X 120 · Z -120');
  assert.equal(plain(markerPlaceText({ ...marker, y: 64 }, null)), 'Mi marcador · Base · X 120 · Y 64 · Z -120');
});

test('el color y el ícono se dicen aunque salgan de la categoría', () => {
  assert.equal(markerLookText({ category: 'storage', color: null, icon: null }), 'Ámbar · Cofre');
  assert.equal(markerLookText({ category: 'storage', color: 'blue', icon: null }), 'Azul · Cofre');
  assert.equal(markerLookText({ category: 'storage', color: 'de-otra-version', icon: 'de-otra-version' }), 'Ámbar · Cofre');
  assert.equal(markerLookText({ category: 'storage', color: '#57D38C', icon: null }), '#57D38C · Cofre');
});

test('debajo del nombre de una herramienta no se repite su nombre', () => {
  assert.equal(toolNoteText('Medir: toca el mapa para empezar', 'Medir distancia'), 'Toca el mapa para empezar');
  assert.equal(toolNoteText('Mis portales: todos conectan bien', 'Revisar mis portales'), 'Todos conectan bien');
  assert.equal(toolNoteText('Mesurer\u00a0: touchez la carte', 'Mesurer une distance'), 'Touchez la carte');
  assert.equal(toolNoteText('Aldea: a 300 bloques al norte', 'Lo más cercano'), 'Aldea: a 300 bloques al norte', 'lo encontrado sí se dice');
  assert.equal(toolNoteText('Todavía no tienes marcadores', 'Mis marcadores'), 'Todavía no tienes marcadores');
  assert.equal(toolNoteText('Medir', 'Medir'), null);
});

test('una zona dice que lo es y cuánto mide', () => {
  const at = { category: 'farm', x: 10, y: null, z: 20 };
  assert.match(markerPlaceText({ ...at, area: { shape: 'circle', r: 64 } }, null), /^Mi zona · Radio 64 · /);
  assert.match(markerPlaceText({ ...at, area: null }, null), /^Mi marcador · /);
});
