import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEATURES } from '../../../core/guide/features.mjs';
import { MAP_BUTTONS, splitButtonNames } from './button-names.mjs';

test('el ícono va justo antes del nombre del botón, con sus comillas', () => {
  assert.deepEqual(splitButtonNames('Toca «Ir a coordenadas»'), [
    { text: 'Toca ', icon: null },
    { text: '«Ir a coordenadas»', icon: 'goto' },
  ]);
  assert.deepEqual(splitButtonNames('En el mapa, toca Herramientas y luego «Medir distancia».').map((p) => p.icon), [null, 'tools', 'measure']);
});

test('un texto sin botones, o con una palabra que solo se parece, queda igual', () => {
  for (const text of ['Escribe X y Z', 'Acércate', 'Acercarte al punto']) assert.deepEqual(splitButtonNames(text), [{ text, icon: null }]);
});

test('la Guía nombra los botones que son solo un ícono', () => {
  const icons = new Set(FEATURES().flatMap((f) => f.steps.flat()).flatMap(splitButtonNames).map((p) => p.icon));
  for (const [name, icon] of MAP_BUTTONS()) assert.ok(icons.has(icon), name);
});
