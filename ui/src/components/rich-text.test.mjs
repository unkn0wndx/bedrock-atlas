import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tRich, tnRich } from './rich-text.js';

const html = (node) => renderToStaticMarkup(createElement('p', null, node));

test('las partes de una frase salen como elementos', () => {
  assert.equal(html(tRich('Ve a <b>X {x}</b>, {place}.', { x: 8, place: createElement('i', null, 'el Nether') })), '<p>Ve a <strong>X 8</strong>, <i>el Nether</i>.</p>');
  assert.equal(html(tRich('Abre <a>Ajustes</a>', null, { a: (inner) => createElement('button', null, inner) })), '<p>Abre <button>Ajustes</button></p>');
});

test('con cantidades elige singular o plural', () => {
  assert.equal(html(tnRich(1, '<b>{n}</b> bloque', '<b>{n}</b> bloques')), '<p><strong>1</strong> bloque</p>');
  assert.equal(html(tnRich(2000, '<b>{n}</b> bloque', '<b>{n}</b> bloques', { n: '2,000' })), '<p><strong>2,000</strong> bloques</p>');
});
