import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArea, zoneBounds, zoneContains, zoneSize } from '../../../core/zones/area.mjs';
import { ZONE_TEMPLATES, savedSize, templateSize, templatesFor } from './zone-templates.mjs';

const CENTER = { x: 100, z: -37 };
const zoneOf = (id, center = CENTER) => templateSize(id).zoneAt(center);

test('todas se pueden guardar, también lejos y en coordenadas negativas', () => {
  const ids = new Set();
  for (const template of ZONE_TEMPLATES()) {
    for (const size of template.sizes) {
      assert.ok(!ids.has(size.id), size.id);
      ids.add(size.id);
      for (const center of [CENTER, { x: 0, z: 0 }, { x: -1, z: -1 }, { x: -29_999_000, z: 29_999_000 }]) {
        const zone = size.zoneAt(center);
        assert.doesNotThrow(() => parseArea(zone.area), size.id);
        assert.ok(zoneContains(zone, center.x, center.z), `${size.id}: el centro queda adentro`);
      }
    }
  }
  assert.equal(templateSize('otra'), null);
});

test('las medidas son las de la fuente (docs/tools.md)', () => {
  const radius = Object.fromEntries(['mobs-none', 'mobs-44', 'mobs-128', 'conduit-32', 'conduit-96'].map((id) => [id, zoneOf(id).area.r]));
  assert.deepEqual(radius, { 'mobs-none': 24, 'mobs-44': 44, 'mobs-128': 128, 'conduit-32': 32, 'conduit-96': 96 });
  const side = (id) => zoneSize(zoneOf(id)).width;
  assert.deepEqual(['village-golems', 'village-new', 'portal-search', 'chunks-1', 'chunks-3', 'chunks-5'].map(side), [17, 64, 256, 16, 48, 80]);
});

test('el Faro llega un bloque más al norte y al oeste', () => {
  [20, 30, 40, 50].forEach((reach, i) => {
    // De la orilla del Faro a la de la zona: al este y al sur se cuenta desde su otro lado.
    const { x0, z0, x1, z1 } = zoneBounds(zoneOf(`beacon-${i + 1}`));
    assert.deepEqual([CENTER.x - x0, CENTER.z - z0, x1 - CENTER.x - 1, z1 - CENTER.z - 1], [reach + 1, reach + 1, reach, reach]);
  });
});

test('los chunks quedan alineados con los del juego', () => {
  for (const id of ['chunks-1', 'chunks-3', 'chunks-5', 'simulation-4', 'simulation-10']) {
    const b = zoneBounds(zoneOf(id));
    for (const n of Object.values(b)) assert.equal(Math.abs(n % 16), 0, `${id}: ${n}`);
  }
  assert.equal(zoneSize(zoneOf('chunks-3')).chunks, 9);
});

test('la simulación abarca justo los chunks activos', () => {
  const [px, pz] = [Math.floor(CENTER.x / 16), Math.floor(CENTER.z / 16)];
  for (const n of [4, 6, 8, 10, 12]) {
    const zone = zoneOf(`simulation-${n}`);
    for (let dx = -n - 2; dx <= n + 2; dx++) {
      for (let dz = -n - 2; dz <= n + 2; dz++) {
        const active = Math.abs(dx) + Math.abs(dz) <= n + 1 && Math.max(Math.abs(dx), Math.abs(dz)) <= n;
        const corners = [[1, 1], [14, 1], [1, 14], [14, 14]].filter(([i, j]) => zoneContains(zone, (px + dx) * 16 + i, (pz + dz) * 16 + j)).length;
        assert.equal(corners, active ? 4 : 0, `simulación ${n}: el chunk ${dx}, ${dz} ${active ? 'sí' : 'no'} está activo`);
      }
    }
    assert.equal(zone.area.points.length, 8 * n - 4, 'todas van en escalones');
  }
});

test('una guardada se reconoce por lo que mide y su nombre; la simulación, aunque se llame distinto', () => {
  const saved = (id, name) => ({ ...zoneOf(id), name });
  for (const { sizes } of ZONE_TEMPLATES()) for (const size of sizes) assert.equal(savedSize(saved(size.id, size.name)), size.id);
  assert.equal(savedSize(saved('beacon-1', 'Faro de nivel 1 2')), 'beacon-1', 'la segunda lleva un número');
  assert.equal(savedSize(saved('beacon-1', 'Mi corral')), null, 'un cuadrado de 42 también se dibuja a mano');
  for (const n of [4, 6, 8, 10, 12]) assert.equal(savedSize(saved(`simulation-${n}`, 'Mi base')), `simulation-${n}`);
  const { x, z, area } = zoneOf('simulation-4');
  assert.equal(savedSize({ x, z, name: '', area: { ...area, points: area.points.map((p, i) => (i ? p : [p[0] + 1, p[1]])) } }), null, 'le movieron una esquina');
});

test('cada una dice qué preguntar y dónde ponerla', () => {
  for (const { id, ask, place, icon, sizes } of ZONE_TEMPLATES()) {
    assert.ok(place && icon, id);
    assert.equal(Boolean(ask), sizes.length > 1, id);
    for (const size of sizes) assert.ok(size.hint && size.name, size.id);
  }
});

test('cada dimensión solo ofrece las que sirven ahí', () => {
  const ids = (dim) => templatesFor(dim).map((t) => t.id);
  assert.ok(ids('overworld').includes('village'));
  assert.ok(!ids('nether').includes('village') && !ids('nether').includes('conduit'));
  assert.ok(!ids('end').includes('portal'));
});
