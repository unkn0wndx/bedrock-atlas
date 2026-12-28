import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DRAWER_QUERY, SHEET_HALF_SHOWN, SHEET_QUERY } from './layout.js';

const css = readFileSync(new URL('./map.css', import.meta.url), 'utf8');

test('las condiciones del panel son las mismas en JavaScript y en los estilos', () => {
  for (const query of [SHEET_QUERY, DRAWER_QUERY]) assert.ok(css.includes(`@media ${query} {`), query);
});

test('a media pantalla, el mapa cuenta con que el panel tapa lo mismo que en los estilos', () => {
  assert.ok(css.includes(`--sheet-half: ${SHEET_HALF_SHOWN * 100}cqh;`));
});
