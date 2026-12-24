import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_GRID, PALETTE } from '../../map/pixel-icons.mjs';
import * as adventure from './adventure/icons.mjs';
import * as enchanting from './enchanting/icons.mjs';
import * as mining from './mining/icons.mjs';
import * as potions from './potions/icons.mjs';
import * as villagers from './villagers/icons.mjs';
import * as whatsnew from './whatsnew/icons.mjs';

const isRows = (v) => Array.isArray(v) && v.every((r) => typeof r === 'string');

/** Todos los dibujos que exporta un archivo: sueltos o en un objeto por nombre. */
function drawings(module) {
  return Object.entries(module).flatMap(([name, v]) => (isRows(v) ? [[name, v]] : Object.entries(v).map(([k, rows]) => [`${name}.${k}`, rows])));
}

test('los íconos de las guías son de 16×16 y usan solo colores de PALETTE', () => {
  for (const [guide, module] of Object.entries({ adventure, enchanting, mining, potions, villagers, whatsnew })) {
    for (const [name, rows] of drawings(module)) {
      const where = `${guide}: ${name}`;
      assert.ok(isRows(rows), where);
      assert.equal(rows.length, ICON_GRID, where);
      for (const row of rows) {
        assert.equal(row.length, ICON_GRID, where);
        for (const c of row) assert.ok(c === '.' || Object.hasOwn(PALETTE, c), `${where}: “${c}” no está en PALETTE`);
      }
    }
  }
});
