import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOT_ITEMS } from '../../../../core/guides/loot/items.mjs';
import { checkDrawing, isDrawing } from '../../map/drawing.test-helper.mjs';
import { FARMS } from '../../../../core/guides/farms/data.mjs';
import { PIECES } from '../../../../core/guides/farms/plans.mjs';
import { ARMORS, COLORS, FOODS, KIN, MARKS } from '../../../../core/guides/horses/data.mjs';
import { BLOCKS as MINED, NO_PICK, PICKS } from '../../../../core/guides/pickaxes/data.mjs';
import * as achievements from './achievements/icons.mjs';
import * as adventure from './adventure/icons.mjs';
import * as blocks from './blocks.mjs';
import * as enchanting from './enchanting/icons.mjs';
import * as farms from './farms/icons.mjs';
import * as farmTiles from './farms/tiles.mjs';
import * as horses from './horses/icons.mjs';
import * as loot from './loot/icons.mjs';
import * as mining from './mining/icons.mjs';
import * as objects from './objects.mjs';
import * as pickaxeArt from './pickaxe-art.mjs';
import * as pickaxes from './pickaxes/icons.mjs';
import * as potions from './potions/icons.mjs';
import * as villagers from './villagers/icons.mjs';
import * as whatsnew from './whatsnew/icons.mjs';

test('cada objeto de "¿Dónde consigo…?" tiene su dibujo', () => {
  assert.deepEqual(Object.keys(loot.LOOT_ICONS).sort(), LOOT_ITEMS().map((i) => i.id).sort());
});

test('cada pico y cada bloque de "Qué pico usar" tiene su dibujo', () => {
  for (const p of PICKS()) assert.ok(isDrawing(pickaxeArt.PICKAXES[p.id]), p.id);
  for (const b of [...MINED(), ...NO_PICK()]) assert.ok(isDrawing(blocks.BLOCKS[b.id]), b.id);
});

test('cada color, mancha, comida, armadura y pariente de "Caballos" tiene su dibujo', () => {
  for (const c of COLORS()) for (const m of MARKS()) assert.ok(isDrawing(horses.HORSES[c.id]?.[m.id]), `${c.id} ${m.id}`);
  for (const [list, icons] of [[FOODS(), horses.FOOD_ICONS], [ARMORS(), horses.ARMOR_ICONS], [KIN(), horses.KIN_ICONS]]) for (const x of list) assert.ok(isDrawing(icons[x.id]), x.id);
});

test('cada granja, cada material y cada pieza de los planos tiene su dibujo', () => {
  for (const f of FARMS()) {
    assert.ok(isDrawing(farms.FARM_ICONS[f.id]), f.id);
    for (const m of f.materials) assert.ok(isDrawing(farms.MATERIAL_ICONS[m.id]), `${f.id}: ${m.id}`);
  }
  for (const p of Object.values(PIECES())) assert.equal(isDrawing(farmTiles.TILES[p.id]), p.id !== 'outside', p.id);
});

/** Todos los dibujos que exporta un archivo: sueltos o en objetos por nombre, uno dentro de otro. */
function drawings(module, prefix = '') {
  return Object.entries(module)
    .filter(([, v]) => typeof v !== 'function')
    .flatMap(([name, v]) => (isDrawing(v) ? [[prefix + name, v]] : typeof v === 'object' ? drawings(v, `${prefix}${name}.`) : [[prefix + name, v]]));
}

test('los íconos de las guías están bien dibujados', () => {
  for (const [guide, module] of Object.entries({ achievements, adventure, blocks, enchanting, farms, farmTiles, horses, loot, mining, objects, pickaxeArt, pickaxes, potions, villagers, whatsnew })) {
    for (const [name, drawing] of drawings(module)) checkDrawing(drawing, `${guide}: ${name}`);
  }
});
