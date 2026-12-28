import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followOf, isNewSave, parseFollow, savedText, savedTextEvery, setFollow } from './follow.mjs';

const SAVED = '2026-12-28T10:00:00.000Z';
const T0 = Date.parse(SAVED);
const player = { dim: 'overworld', x: 1, y: 2, z: 3, bed: null, savedAt: SAVED };

test('empieza apagado en cada mundo, y apagarlo no deja nada', () => {
  assert.deepEqual(followOf({}, 'w1'), { on: false, seen: null });
  const on = setFollow({}, 'w1', { on: true, seen: null });
  assert.equal(followOf(on, 'w1').on, true);
  assert.equal(followOf(on, 'w2').on, false);
  assert.deepEqual(setFollow(on, 'w1', { on: false, seen: SAVED }), {});
});

test('cada guardado del juego cuenta una vez', () => {
  assert.equal(isNewSave({ on: true, seen: null }, player), true);
  assert.equal(isNewSave({ on: true, seen: SAVED }, player), false, 'si escribiste otra posición, se queda la tuya');
  assert.equal(isNewSave({ on: true, seen: SAVED }, { ...player, savedAt: '2026-12-28T10:05:00.000Z' }), true);
  assert.equal(isNewSave({ on: true, seen: SAVED }, { ...player, savedAt: '2026-12-28T09:59:00.000Z' }), false, 'uno de antes no es nuevo: no pisa la que escribiste');
  assert.equal(isNewSave({ on: false, seen: null }, player), false);
  assert.equal(isNewSave({ on: true, seen: null }, null), false);
});

test('lo guardado vuelve igual y lo dañado se ignora', () => {
  const all = setFollow(setFollow({}, 'w1', { on: true, seen: SAVED }), 'w2', { on: true });
  assert.deepEqual(parseFollow(JSON.stringify(all)), { w1: { on: true, seen: SAVED }, w2: { on: true, seen: null } });
  for (const bad of [null, '', '{', '[]', '3', 'null']) assert.deepEqual(parseFollow(bad), {});
  assert.deepEqual(parseFollow('{"a":null,"b":{"on":"si"},"c":{"on":true,"seen":5}}'), { c: { on: true, seen: null } });
});

test('dice hace cuánto guardó el juego', () => {
  assert.equal(savedText(SAVED, T0 + 40_400), 'Guardado hace 40 s');
  assert.equal(savedText(SAVED, T0 - 5_000), 'Guardado hace 0 s', 'los relojes no siempre cuadran');
  assert.equal(savedText(SAVED, T0 + 5 * 60_000), 'Guardado hace 5 min');
  assert.equal(savedTextEvery(SAVED, T0 + 40_000), 1_000);
  assert.equal(savedTextEvery(SAVED, T0 + 90_000), 20_000);
});
