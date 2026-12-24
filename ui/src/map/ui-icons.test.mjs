import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDrawing } from './drawing.test-helper.mjs';
import { GLYPHS, GLYPH_GRID, LOGO, UI_ICONS } from './ui-icons.mjs';

test('los íconos de los botones y el de la app están bien dibujados', () => {
  for (const [name, drawing] of Object.entries(UI_ICONS)) checkDrawing(drawing, name, 32);
  checkDrawing(LOGO, 'logo', 32);
  assert.deepEqual([LOGO.rows.length, LOGO.rows[0].length, LOGO.cell], [32, 32, 1]);
});

test('los de un solo color son de 11×11', () => {
  for (const [name, rows] of Object.entries(GLYPHS)) {
    assert.equal(rows.length, GLYPH_GRID, name);
    for (const row of rows) assert.match(row, new RegExp(`^[.#]{${GLYPH_GRID}}$`), name);
    assert.ok(rows.join('').includes('#'), name);
  }
});

test('cada <Icon name="…"> de la app existe', async () => {
  const src = fileURLToPath(new URL('../', import.meta.url));
  const used = new Set();
  for (const file of readdirSync(src, { recursive: true })) {
    if (!file.endsWith('.jsx')) continue;
    for (const [, name] of readFileSync(`${src}/${file}`, 'utf8').matchAll(/<Icon\s[^>]*?\bname="(\w+)"/g)) used.add(name);
  }
  assert.ok(used.size > 20);
  const icons = readFileSync(new URL('./icons.jsx', import.meta.url), 'utf8');
  for (const name of used) {
    const known = name === 'logo' || name in UI_ICONS || name in GLYPHS || new RegExp(`\\b${name}\\b`).test(icons);
    assert.ok(known, `<Icon name="${name}"> no está dibujado`);
  }
});
