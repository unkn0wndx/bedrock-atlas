import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackStack } from './back-button.js';

test('lo último que se abrió atiende "atrás" primero', () => {
  const stack = createBackStack();
  const calls = [];
  stack.push(() => calls.push('pantalla'));
  const closeDialog = stack.push(() => calls.push('diálogo'));
  assert.equal(stack.handle(), true);
  assert.deepEqual(calls, ['diálogo']);
  closeDialog();
  assert.equal(stack.handle(), true);
  assert.deepEqual(calls, ['diálogo', 'pantalla']);
});

test('si nadie lo atiende, avisa para que la app se minimice', () => {
  const stack = createBackStack();
  assert.equal(stack.handle(), false);
  stack.push(() => false);
  assert.equal(stack.handle(), false);
});

test('un handler que devuelve false le pasa el turno al de abajo', () => {
  const stack = createBackStack();
  const calls = [];
  stack.push(() => calls.push('abajo'));
  stack.push(() => false);
  assert.equal(stack.handle(), true);
  assert.deepEqual(calls, ['abajo']);
});

test('quitar dos veces el mismo handler no quita otro', () => {
  const stack = createBackStack();
  const a = stack.push(() => {});
  stack.push(() => {});
  a();
  a();
  assert.equal(stack.size, 1);
});
