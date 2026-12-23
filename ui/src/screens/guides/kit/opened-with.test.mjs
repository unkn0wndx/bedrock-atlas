import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFresh, markUsed, openingState } from './opened-with.mjs';

const open = (saved, { ore }) => ({ ...saved, ore });

test('lo que trae el enlace se elige la primera vez; al volver manda lo que quedó elegido', () => {
  const params = { ore: 'gold' };
  assert.deepEqual(openingState({ ore: 'iron' }, params, open), { ore: 'gold' });
  markUsed(params);
  assert.deepEqual(openingState({ ore: 'coal' }, params, open), { ore: 'coal' });
});

test('abrir otra vez con lo mismo, desde otro botón, sí lo vuelve a elegir', () => {
  markUsed({ ore: 'gold' });
  assert.equal(isFresh({ ore: 'gold' }), true);
});

test('sin params queda lo guardado', () => {
  for (const params of [null, undefined]) {
    assert.equal(isFresh(params), false);
    assert.deepEqual(openingState({ ore: 'iron' }, params, open), { ore: 'iron' });
    assert.doesNotThrow(() => markUsed(params));
  }
});
