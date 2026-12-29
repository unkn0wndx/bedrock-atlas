import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { ICONS_PER_MILLION_PX, PER_MILLION_BLOCKS, PLACE_BPP, isSlowType, maxBppOf, placeBpp, typesThatFit } from './structure-density.mjs';
import { groupOf, isListedType } from './structure-types.mjs';
import { MAX_BPP, MAX_SLOW_TILES, SLOW_TILE, structureTilesForRect } from './view.mjs';

const engine = await loadEngine();
const listed = engine.structureTypes.map((s) => s.name).filter(isListedType);
const common = [...listed, 'stronghold'].filter((type) => groupOf(type).defaultOn);
const OTHER_DIMS = ['ruined_portal_nether', 'bastion_remnant', 'fortress', 'end_city'];
const surface = [...new Set(common)].filter((type) => !OTHER_DIMS.includes(type));

test('se contó cada tipo que se puede prender', () => {
  for (const type of listed) assert.ok(PER_MILLION_BLOCKS[type] > 0, `falta "${type}" en PER_MILLION_BLOCKS`);
});

test('en la superficie siempre queda algo a la vista, por más que se aleje', () => {
  for (let bpp = 1; bpp <= MAX_BPP; bpp *= 2) assert.ok(typesThatFit(surface, bpp).size > 0, `a ${bpp} bloques por pixel`);
});

test('a 8 bloques por pixel, donde antes empezaban a desaparecer, se ven todas las comunes', () => {
  assert.deepEqual([...typesThatFit(surface, 8)].sort(), [...surface].sort());
  assert.ok(typesThatFit(surface, 16).has('village'));
});

test('al alejarse solo se van quitando tipos, empezando por los que más hay', () => {
  let before = new Set(surface);
  for (let bpp = 1; bpp <= MAX_BPP; bpp *= 1.1) {
    const now = typesThatFit(surface, bpp);
    for (const type of now) assert.ok(before.has(type), `"${type}" vuelve a salir a ${bpp}`);
    const shown = Math.max(...[...now].map((type) => PER_MILLION_BLOCKS[type]));
    for (const type of surface) if (!now.has(type) && bpp <= maxBppOf(type)) assert.ok(PER_MILLION_BLOCKS[type] >= shown, `"${type}" se oculta antes que otra que hay más`);
    before = now;
  }
});

test('lo que se ve nunca pasa de lo que cabe', () => {
  const all = [...surface, 'mineshaft', 'buried_treasure', 'ravine'];
  for (let bpp = 1; bpp <= MAX_BPP; bpp *= 1.3) {
    const icons = [...typesThatFit(all, bpp)].reduce((sum, type) => sum + PER_MILLION_BLOCKS[type] * bpp * bpp, 0);
    assert.ok(icons <= ICONS_PER_MILLION_PX + 1e-6, `${icons} a ${bpp}`);
  }
});

test('si solo dejas un tipo prendido, se ve desde más lejos', () => {
  assert.equal(typesThatFit(surface, 32).has('village'), false);
  assert.ok(typesThatFit(['village'], 32).has('village'));
});

test('los que el motor tarda en calcular no se piden de muy lejos', () => {
  assert.ok(maxBppOf('desert_well') < maxBppOf('jungle_pyramid'));
  assert.equal(typesThatFit(['desert_well'], 32).size, 0);
});

test('al ir a una estructura, por ejemplo desde un enlace, su ícono se ve aunque todo esté prendido', () => {
  const all = [...new Set([...listed, 'stronghold'])].filter((type) => !OTHER_DIMS.includes(type));
  for (const type of all) assert.ok(typesThatFit(all, placeBpp(type, MAX_BPP)).has(type), type);
  assert.equal(placeBpp('village', MAX_BPP), PLACE_BPP);
  assert.equal(placeBpp('dungeon', MAX_BPP), 1);
  assert.equal(placeBpp('dungeon', 0.5), 0.5, 'si ya está más cerca, no se aleja');
});

test('las mazmorras se ven solo de muy cerca, y en una pantalla 4K todavía caben sus cuadros', () => {
  assert.deepEqual(listed.filter(isSlowType), ['dungeon']);
  assert.equal(maxBppOf('dungeon'), 1);
  const margin = 160;
  const screen = { x0: -1920 - margin, z0: -1080 - margin, x1: 1920 + margin, z1: 1080 + margin };
  assert.ok(structureTilesForRect(screen, SLOW_TILE).length <= MAX_SLOW_TILES);
});
