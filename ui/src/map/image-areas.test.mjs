import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine } from '../../../engine/index.mjs';
import { photoArea, previewArea, thumbnailArea } from './image-areas.mjs';
import { createMapService } from './tiles.mjs';

const engine = await loadEngine();
const service = createMapService(engine);
const DIMS = ['overworld', 'nether', 'end'];
/** En estas todavía no existía el End. */
const NO_END = new Set(['Beta 1.7', 'Beta 1.8']);

test('la foto y las miniaturas salen con todas las generaciones, en las tres dimensiones', () => {
  const small = thumbnailArea('small');
  // La foto entera a escala 8 tarda; un pedazo con la misma escala revisa lo mismo.
  const photo = { ...photoArea(), width: 32, height: 18 };
  for (const { name } of engine.versions) {
    for (const dim of DIMS) {
      if (dim === 'end' && NO_END.has(name)) continue;
      for (const area of [photo, small]) {
        const { pixels } = service.handle('image', { world: { seed: '4242', genVersion: name }, dim, ...area }).result;
        assert.equal(pixels.length, area.width * area.height * 4, `${name} ${dim} 1:${area.scale}`);
      }
    }
  }
});

test('donde el motor no da la escala de la foto, cada píxel es el bioma de su lugar', () => {
  const world = { seed: '4242', genVersion: '1.17.30' };
  const area = { x0: -256, z0: -160, width: 64, height: 40 };
  const photo = service.handle('image', { world, dim: 'overworld', ...area, scale: 8 }).result.pixels;
  const fine = service.handle('image', { world, dim: 'overworld', ...area, width: 128, height: 80, scale: 4 }).result.pixels;
  for (let row = 0; row < 40; row++) {
    for (let col = 0; col < 64; col++) {
      const a = (row * 64 + col) * 4;
      const b = (row * 2 * 128 + col * 2) * 4;
      assert.deepEqual([...photo.slice(a, a + 3)], [...fine.slice(b, b + 3)], `${col}, ${row}`);
    }
  }
});

test('la miniatura chica muestra el mismo pedazo que la de las tarjetas, con menos celdas', () => {
  const card = thumbnailArea('card');
  const small = thumbnailArea('small');
  assert.deepEqual([small.x0, small.z0, small.width * small.scale, small.height * small.scale], [card.x0, card.z0, card.width * card.scale, card.height * card.scale]);
  assert.ok(small.width * small.height * 16 <= card.width * card.height);
});

test('el pedazo de Inicio cubre toda la vista, en celdas completas', () => {
  const size = { width: 860, height: 420 };
  for (const view of [{ cx: 0.5, cz: 0.5, bpp: 2 }, { cx: -1233.5, cz: 987.25, bpp: 0.3 }, { cx: 5000, cz: -7000, bpp: 100 }]) {
    const a = previewArea(view, size);
    assert.ok(a.x0 <= view.cx - (size.width / 2) * view.bpp && a.x0 + a.width * a.scale >= view.cx + (size.width / 2) * view.bpp);
    assert.ok(a.z0 <= view.cz - (size.height / 2) * view.bpp && a.z0 + a.height * a.scale >= view.cz + (size.height / 2) * view.bpp);
    assert.ok(Number.isInteger(a.x0 / a.scale));
  }
});
