import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DRAWER_QUERY, SHEET_QUERY } from './layout.js';

test('las condiciones del panel son las mismas en JavaScript y en los estilos', () => {
  const css = readFileSync(new URL('./map.css', import.meta.url), 'utf8');
  for (const query of [SHEET_QUERY, DRAWER_QUERY]) assert.ok(css.includes(`@media ${query} {`), query);
});
