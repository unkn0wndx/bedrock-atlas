import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { calmBehavior } from './calm-scroll.js';

afterEach(() => delete globalThis.matchMedia);

test('con menos movimiento pedido, el desplazamiento no se anima', () => {
  globalThis.matchMedia = (query) => ({ matches: query === '(prefers-reduced-motion: reduce)' });
  assert.equal(calmBehavior(), 'auto');
  globalThis.matchMedia = () => ({ matches: false });
  assert.equal(calmBehavior(), 'smooth');
  delete globalThis.matchMedia;
  assert.equal(calmBehavior(), 'smooth');
});
