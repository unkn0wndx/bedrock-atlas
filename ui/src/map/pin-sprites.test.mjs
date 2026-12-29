import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pngBytes } from './pixel-art.mjs';
import { PIXEL_ICONS } from './pixel-icons.mjs';
import { PIN_SIDE, PIN_SIDE_FAR, STATUS_RING, addedBadge, lookKey, lookOf, movedBadge, photoBadge, pinGrid, pinOpacity, shipBadge, statusBadge } from './pin-sprites.mjs';
import { STATUS_INFO } from './structure-types.mjs';

const STATUSES = STATUS_INFO().map((s) => s.key);
const has = (grid, color) => grid.some((row) => row.includes(color));

test('el filo de cada estado es del mismo color que en el resto de la app', () => {
  const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(STATUS_RING).sort(), [...STATUSES].sort());
  for (const key of STATUSES) {
    const css = new RegExp(`\\[data-status='${key}'\\][^}]*--st-ring:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)?.[1];
    assert.equal(STATUS_RING[key].toLowerCase(), css?.toLowerCase(), key);
  }
});

test('cada pin cabe en su cuadro, de cerca y de lejos, con todo lo que puede llevar', () => {
  const extras = [{}, { orphan: true }, { selected: true }, { count: 2 }, { count: 340 }, { ship: true }, { added: true }, { moved: true }, { hasPhotos: true }, { hasPhotos: true, moved: true, picked: 'all' }, { hasPhotos: true, count: 340 }];
  for (const type of [...Object.keys(PIXEL_ICONS), 'cueva_de_hielo']) {
    for (const far of [false, true]) {
      for (const status of STATUSES) {
        for (const extra of extras) {
          const look = { type, status, far, ...extra };
          const grid = pinGrid(look);
          const side = far ? PIN_SIDE_FAR : PIN_SIDE;
          assert.ok(grid.length === side && grid.every((row) => row.length === side), lookKey(look));
          assert.ok(has(grid, STATUS_RING[status]), `${lookKey(look)}: sin el color de su estado`);
          assert.doesNotThrow(() => pngBytes(grid), lookKey(look));
        }
      }
    }
  }
});

test('nada se corta en la orilla del cuadro', () => {
  for (const type of Object.keys(PIXEL_ICONS)) {
    for (const far of [false, true]) {
      // La elegida es la que más ocupa.
      const grid = pinGrid({ type, status: 'completed', selected: true, far });
      const edge = [...grid[0], ...grid.at(-1), ...grid.flatMap((row) => [row[0], row.at(-1)])];
      assert.ok(edge.every((c) => !c || c === '#0B0F0D'), `${type}, far ${far}: la orilla corta algo más que su borde`);
    }
  }
});

test('el color no es lo único: cada estado lleva su propia insignia', () => {
  const shapes = STATUSES.map((s) => JSON.stringify(statusBadge(s).map((row) => row.map((c) => (c ? c !== STATUS_RING[s] : null)))));
  assert.equal(new Set(shapes).size, STATUSES.length);
  assert.equal(statusBadge('completed').length, 13);
  assert.equal(statusBadge('completed', true).length, 9);
  assert.equal(shipBadge().length, 13);
  assert.equal(addedBadge().length, 13);
  assert.notDeepEqual(pinGrid({ type: 'village', status: 'found', added: true }), pinGrid({ type: 'village', status: 'found' }), 'se nota cuál agregaste');
});

test('una movida y una con fotos se notan con cualquier estado, de cerca y de lejos', () => {
  assert.deepEqual([movedBadge().length, movedBadge(true).length, photoBadge().length, photoBadge(true).length], [13, 9, 13, 9]);
  for (const status of STATUSES) {
    for (const far of [false, true]) {
      const grids = [{}, { moved: true }, { hasPhotos: true }, { moved: true, hasPhotos: true }].map((extra) => JSON.stringify(pinGrid({ type: 'village', status, far, ...extra })));
      assert.equal(new Set(grids).size, 4, `${status}, far ${far}`);
    }
  }
  const [plain, camera] = [pinGrid({ type: 'village', status: 'completed' }), pinGrid({ type: 'village', status: 'completed', hasPhotos: true })];
  const half = plain.length / 2;
  assert.ok(plain.every((row, y) => row.every((c, x) => c === camera[y][x] || (x < half && y > half))), 'la cámara va abajo a la izquierda y no tapa la palomita');
});

test('un estado que esta versión no conoce se ve como sin revisar', () => {
  assert.deepEqual(pinGrid({ type: 'village', status: 'nuevo' }), pinGrid({ type: 'village', status: 'unchecked' }));
});

test('lo oculto se ve translúcido, más que una huérfana', () => {
  assert.equal(pinOpacity({ status: 'found' }), 1);
  assert.ok(pinOpacity({ status: 'hidden' }) < pinOpacity({ status: 'found', orphan: true }));
  assert.equal(pinOpacity({ status: 'hidden', orphan: true }), pinOpacity({ status: 'hidden' }));
});

test('la que no existe se ve en gris', () => {
  const grays = pinGrid({ type: 'village', status: 'missing' }).flat().filter((c) => c && c !== STATUS_RING.missing && c !== '#0B0F0D');
  assert.ok(grays.length > 100 && grays.every((c) => /^#(..)\1\1$/.test(c)));
});

test('una mazmorra lleva la cara de su monstruo; sin saberlo, la jaula', () => {
  const pins = [undefined, 'zombie', 'skeleton', 'spider'].map((mob) => JSON.stringify(pinGrid({ type: 'dungeon', status: 'unchecked', mob })));
  assert.equal(new Set(pins).size, 4);
  assert.deepEqual(pinGrid({ type: 'village', mob: 'zombie' }), pinGrid({ type: 'village' }));
});

test('varias en el mismo punto: el número, y el color de su estado solo si es el mismo en todas', () => {
  const item = (status, extra) => ({ type: 'village', status, ...extra });
  const one = item('found', { ship: true });
  assert.deepEqual(lookOf({ item: one, members: [one] }), { type: 'village', status: 'found', orphan: undefined, ship: true, mob: undefined, added: undefined, moved: undefined, hasPhotos: undefined });
  assert.deepEqual(lookOf({ item: item('found'), members: [item('found'), item('found')] }), { type: 'village', status: 'found', orphan: false, hasPhotos: false, count: 2 });
  assert.equal(lookOf({ item: item('found'), members: [item('found'), item('found', { hasPhotos: true })] }).hasPhotos, true, 'alguna tiene');
  assert.equal(lookOf({ item: item('found'), members: [item('found'), item('unchecked')] }).status, 'unchecked');
  assert.equal(lookOf({ item: item('found'), members: [item('found'), item('found', { orphan: true })] }).orphan, true);
  assert.notDeepEqual(pinGrid({ type: 'village', status: 'found', count: 2 }), pinGrid({ type: 'village', status: 'found', count: 3 }));
});
