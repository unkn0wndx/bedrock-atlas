import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stylePatch, styleOf, stylesFor } from './map-style.mjs';

const surface = { dim: 'overworld', real: false };
const withReal = { dim: 'overworld', real: true };

test('Real solo está en los mundos que lo tienen, y Relieve solo en la superficie', () => {
  assert.deepEqual(stylesFor(surface), ['biomes', 'terrain']);
  assert.deepEqual(stylesFor(withReal), ['biomes', 'terrain', 'real']);
  assert.deepEqual(stylesFor({ dim: 'end', real: true }), ['biomes', 'real']);
  assert.deepEqual(stylesFor({ dim: 'nether', real: false }), ['biomes']);
});

test('con mapa real gana Real, si no se apagó', () => {
  assert.equal(styleOf({ showTerrain: true, showRealMap: true }, withReal), 'real');
  assert.equal(styleOf(undefined, withReal), 'real', 'encendido por defecto');
  assert.equal(styleOf({ showTerrain: true, showRealMap: false }, withReal), 'terrain');
  assert.equal(styleOf({ showTerrain: true, showRealMap: true }, surface), 'terrain');
  assert.equal(styleOf({ showTerrain: true }, { dim: 'end', real: false }), 'biomes');
});

test('elegir un estilo deja los ajustes en ese estilo', () => {
  for (const place of [surface, withReal, { dim: 'end', real: true }]) {
    for (const before of [{ showTerrain: true, showRealMap: true }, { showTerrain: false, showRealMap: false }]) {
      for (const style of stylesFor(place)) assert.equal(styleOf({ ...before, ...stylePatch(style, place) }, place), style);
    }
  }
});

test('en un mundo sin mapa real no se apaga el de los demás', () => {
  assert.deepEqual(stylePatch('terrain', surface), { showTerrain: true });
  assert.deepEqual(stylePatch('biomes', { dim: 'end', real: true }), { showRealMap: false }, 'ni se toca el relieve desde el End');
});
