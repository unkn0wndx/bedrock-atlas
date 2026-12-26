import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFindKey } from './find-key.js';

const key = (key, held = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...held });

test('Ctrl+F o ⌘F, con mayúsculas fijas o sin ellas', () => {
  assert.ok(isFindKey(key('f', { ctrlKey: true })));
  assert.ok(isFindKey(key('F', { ctrlKey: true })));
  assert.ok(isFindKey(key('f', { metaKey: true })));
});

test('las demás teclas siguen siendo del campo o del sistema', () => {
  assert.ok(!isFindKey(key('f')));
  assert.ok(!isFindKey(key('g', { ctrlKey: true })));
  assert.ok(!isFindKey(key('f', { ctrlKey: true, shiftKey: true })));
  assert.ok(!isFindKey(key('f', { ctrlKey: true, altKey: true })));
});
