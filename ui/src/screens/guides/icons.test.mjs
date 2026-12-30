import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOT_ITEMS } from '../../../../core/guides/loot/items.mjs';
import { checkDrawing, isDrawing } from '../../map/drawing.test-helper.mjs';
import { BLOCKS as MINED, NO_PICK, PICKS } from '../../../../core/guides/pickaxes/data.mjs';
import * as achievements from './achievements/icons.mjs';
import * as adventure from './adventure/icons.mjs';
import * as blocks from './blocks.mjs';
import * as enchanting from './enchanting/icons.mjs';
import * as loot from './loot/icons.mjs';
import * as mining from './mining/icons.mjs';
import * as objects from './objects.mjs';
import * as pickaxes from './pickaxes/icons.mjs';
import * as potions from './potions/icons.mjs';
import * as villagers from './villagers/icons.mjs';
import * as whatsnew from './whatsnew/icons.mjs';

test('cada objeto de "¿Dónde consigo…?" tiene su dibujo', () => {
  assert.deepEqual(Object.keys(loot.LOOT_ICONS).sort(), LOOT_ITEMS().map((i) => i.id).sort());
});

test('cada pico y cada bloque de "Qué pico usar" tiene su dibujo', () => {
  for (const p of PICKS()) assert.ok(isDrawing(blocks.PICKAXES[p.id]), p.id);
  for (const b of [...MINED(), ...NO_PICK()]) assert.ok(isDrawing(blocks.BLOCKS[b.id]), b.id);
});

/** Todos los dibujos que exporta un archivo: sueltos o en un objeto por nombre. */
function drawings(module) {
  return Object.entries(module)
    .filter(([, v]) => typeof v !== 'function')
    .flatMap(([name, v]) => (isDrawing(v) ? [[name, v]] : Object.entries(v).map(([k, d]) => [`${name}.${k}`, d])));
}

test('los íconos de las guías están bien dibujados', () => {
  for (const [guide, module] of Object.entries({ achievements, adventure, blocks, enchanting, loot, mining, objects, pickaxes, potions, villagers, whatsnew })) {
    for (const [name, drawing] of drawings(module)) checkDrawing(drawing, `${guide}: ${name}`);
  }
});
