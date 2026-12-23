import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameVersionFromParts, normalizeGameVersion } from './game-version.mjs';

test('normalizeGameVersion deja igual lo que ya está bien', () => {
  for (const v of ['1.21.132', '1.21', '1.20.81', '26.60', '26.60.3', '1.25.9']) assert.equal(normalizeGameVersion(v), v);
});

test('normalizeGameVersion pasa 1.26.x a 26.x', () => {
  assert.equal(normalizeGameVersion('1.26.60'), '26.60');
  assert.equal(normalizeGameVersion(' 1.26.60 '), '26.60');
  assert.equal(normalizeGameVersion('1.27.10.2'), '27.10.2');
  assert.equal(normalizeGameVersion('1.26'), '26');
});

test('normalizeGameVersion sin versión da null', () => {
  for (const v of [null, undefined, '', '  ']) assert.equal(normalizeGameVersion(v), null);
});

test('gameVersionFromParts lee las dos formas en que puede venir en level.dat', () => {
  assert.equal(gameVersionFromParts([1, 21, 132, 1, 0]), '1.21.132');
  assert.equal(gameVersionFromParts([1, 26, 60, 3, 0]), '26.60');
  assert.equal(gameVersionFromParts([26, 60, 0, 0, 0]), '26.60');
  assert.equal(gameVersionFromParts([26, 60, 3, 0, 0]), '26.60.3');
  assert.equal(gameVersionFromParts([1, 21, 0, 3, 0]), '1.21.0');
  assert.equal(gameVersionFromParts([]), null);
  assert.equal(gameVersionFromParts(undefined), null);
});
