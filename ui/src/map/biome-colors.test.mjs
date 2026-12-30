import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIM, loadEngine } from '../../../engine/index.mjs';
import { BIOME_COLORS } from './biome-colors.mjs';
import { SURFACE_Y, shownBiome } from './biomes.mjs';
import { colorDifference, labDifference, rgb } from './color.test-helper.mjs';
import { softenColor } from './palette.mjs';
import { createMapService } from './tiles.mjs';

const engine = await loadEngine();
const { palette } = createMapService(engine);
const newest = engine.versions.at(-1).name;
const nameOf = (id) => engine.biomeName(newest, id);
const colorOf = (id) => /** @type {[number, number, number]} */ ([...palette.slice(id * 4, id * 4 + 3)]);
const IDS = Array.from({ length: 256 }, (_, id) => id).filter((id) => nameOf(id));

test('la fórmula de diferencia de color da los valores publicados', () => {
  // De la tabla de prueba de Sharma, Wu y Dalal (2005).
  const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-4, `${got} en vez de ${want}`);
  near(labDifference([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425);
  near(labDifference([50, 0, 0], [50, -1, 2]), 2.3669);
  near(labDifference([50, 2.5, 0], [73, 25, -18]), 27.1492);
  near(labDifference([60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387]), 1.2644);
  assert.ok(Math.abs(colorDifference([255, 255, 255], [0, 0, 0]) - 100) < 0.1);
});

test('cada color es de un bioma que el motor conoce y sale tal cual en el mapa', () => {
  for (const [name, hex] of Object.entries(BIOME_COLORS)) {
    assert.match(hex, /^#[0-9a-f]{6}$/, name);
    const id = IDS.find((i) => nameOf(i) === name);
    assert.notEqual(id, undefined, `el motor no tiene ${name}`);
    assert.deepEqual(colorOf(id), rgb(hex), name);
  }
});

test('los demás biomas llevan el del motor, suavizado', () => {
  for (const id of IDS.filter((i) => !Object.hasOwn(BIOME_COLORS, nameOf(i)))) {
    assert.deepEqual(colorOf(id), softenColor(...engine.biomeColors.slice(id * 3, id * 3 + 3)), nameOf(id));
  }
});

test('un id es el mismo bioma en todas las versiones: por eso basta una paleta', () => {
  for (const { name: version } of engine.versions) {
    for (const id of IDS) {
      const name = engine.biomeName(version, id);
      if (name) assert.equal(shownBiome(name), shownBiome(nameOf(id)), `${version}: ${name}`);
    }
  }
});

test('si un bioma tiene su color, sus variantes de antes de la 1.18 también', () => {
  for (const name of IDS.map(nameOf)) {
    const shown = shownBiome(name);
    if (shown && Object.hasOwn(BIOME_COLORS, shown)) assert.ok(Object.hasOwn(BIOME_COLORS, name), `${name} se quedó con el color viejo de ${shown}`);
  }
});

/** Las fronteras de verdad entre dos biomas: qué parte de la frontera de uno de los dos es con el otro. */
function borders(version, seeds) {
  const N = 512;
  const pairs = new Map();
  const total = new Map();
  for (const seed of seeds) {
    const gen = engine.world({ version, seed, dim: DIM.overworld });
    const ids = gen.biomes({ scale: 64, x: -N / 2, z: -N / 2, w: N, h: N, y: SURFACE_Y });
    gen.dispose();
    for (let i = 0; i < ids.length; i++) {
      for (const j of [(i + 1) % N ? i + 1 : i, i + N < ids.length ? i + N : i]) {
        if (ids[i] === ids[j]) continue;
        const key = `${Math.min(ids[i], ids[j])}|${Math.max(ids[i], ids[j])}`;
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
        for (const id of [ids[i], ids[j]]) total.set(id, (total.get(id) ?? 0) + 1);
      }
    }
  }
  return [...pairs].map(([key, n]) => {
    const [a, b] = key.split('|').map(Number);
    return { a, b, share: Math.max(n / total.get(a), n / total.get(b)) };
  });
}

/** Lo más parecidos que se ven cuando el relieve le da más luz a uno que al otro. */
const LIGHTS = [0.88, 1, 1.12];
const shaded = (p, q) => Math.min(...LIGHTS.flatMap((f) => LIGHTS.map((g) => colorDifference(p.map((v) => v * f), q.map((v) => v * g)))));

// La más nueva y una de antes de la 1.18, con los biomas que ya no existen.
for (const { version, least } of [{ version: newest, least: 9 }, { version: '1.16', least: 7 }]) {
  test(`los biomas que hacen frontera se distinguen, también con las sombras del relieve · ${version}`, () => {
    const own = (id) => Object.hasOwn(BIOME_COLORS, nameOf(id));
    const engineColor = (id) => softenColor(...engine.biomeColors.slice(id * 3, id * 3 + 3));
    const common = borders(version, ['4242', '31337', '777']).filter(({ a, b, share }) => share > 0.01 && (own(a) || own(b)));
    assert.ok(common.length > 80, `${common.length} parejas`);
    const lost = { before: 0, now: 0 };
    for (const { a, b, share } of common) {
      const now = colorDifference(colorOf(a), colorOf(b));
      assert.ok(now >= least, `${nameOf(a)} y ${nameOf(b)} se parecen mucho: ${now.toFixed(1)}`);
      if (shaded(colorOf(a), colorOf(b)) < 5) lost.now += share;
      if (shaded(engineColor(a), engineColor(b)) < 5) lost.before += share;
    }
    assert.ok(lost.now <= lost.before, `con sombras se confunden más que con los colores del motor: ${JSON.stringify(lost)}`);
  });
}
