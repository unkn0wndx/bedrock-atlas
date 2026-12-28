import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AREA_OFFSET_MAX, AREA_POINTS_MAX, AREA_RADIUS_MAX } from '../api/contract.mjs';
import {
  areaColumn,
  areaText,
  fileArea,
  insertPoint,
  movePoint,
  parseArea,
  removePoint,
  rowArea,
  sameArea,
  storedArea,
  zoneBounds,
  zoneContains,
  zoneFromCircle,
  zoneFromPoints,
  zoneFromRect,
  zoneOutline,
  zoneSize,
} from './area.mjs';

const circle = (r, x = 0, z = 0) => ({ x, z, area: { shape: 'circle', r } });
const U = [[0, 0], [10, 0], [10, 90], [90, 90], [90, 0], [100, 0], [100, 100], [0, 100]];

/** Los chunks que toca, mirando muchos puntos de cada uno: lento, para comparar. */
function chunksByLooking(zone, step = 0.5) {
  const { x0, z0, x1, z1 } = zoneBounds(zone);
  const seen = new Set();
  for (let z = z0 + step / 2; z < z1; z += step) for (let x = x0 + step / 2; x < x1; x += step) if (zoneContains(zone, x, z)) seen.add(`${Math.floor(x / 16)},${Math.floor(z / 16)}`);
  return seen.size;
}

/** Números al azar que siempre son los mismos. */
function random(seed) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

/** Una estrella: sus lados nunca se cruzan, y casi siempre es cóncava. */
function star(rnd, corners, size) {
  const [cx, cz] = [Math.round((rnd() - 0.5) * 1000), Math.round((rnd() - 0.5) * 1000)];
  return Array.from({ length: corners }, (_, i) => {
    const angle = (i / corners) * 2 * Math.PI;
    const r = size * (0.2 + 0.8 * rnd());
    return [Math.round(cx + r * Math.cos(angle)), Math.round(cz + r * Math.sin(angle))];
  });
}

describe('revisar y guardar', () => {
  test('acepta un círculo y un polígono, sin campos de más, y nada es «sin área»', () => {
    assert.deepEqual(parseArea({ r: 5, shape: 'circle', color: 'azul' }), { shape: 'circle', r: 5 });
    const points = [[-0, 0], [10, 0], [0, 10]];
    const area = parseArea({ shape: 'polygon', points });
    assert.deepEqual(area, { shape: 'polygon', points: [[0, 0], [10, 0], [0, 10]] });
    points[0][0] = 7;
    assert.equal(area.points[0][0], 0, 'es una copia');
    assert.deepEqual([parseArea(null), parseArea(undefined)], [null, null]);
    assert.ok(parseArea({ shape: 'circle', r: AREA_RADIUS_MAX }));
  });

  test('rechaza lo que no es una zona', () => {
    const polygon = (points) => ({ shape: 'polygon', points });
    const ring = (n) => polygon(Array.from({ length: n }, (_, i) => [Math.round(500 * Math.cos((i / n) * 2 * Math.PI)), Math.round(500 * Math.sin((i / n) * 2 * Math.PI))]));
    assert.ok(parseArea(ring(AREA_POINTS_MAX)));
    for (const [bad, message] of [
      ['círculo', /no son válidos/],
      [7, /no son válidos/],
      [{ shape: 'hexagon' }, /no son válidos/],
      [{ shape: 'circle' }, /de 1 a/],
      [{ shape: 'circle', r: 0 }, /de 1 a/],
      [{ shape: 'circle', r: 2.5 }, /de 1 a/],
      [{ shape: 'circle', r: AREA_RADIUS_MAX + 1 }, /de 1 a/],
      [polygon(undefined), /no son válidos/],
      [polygon([[0, 0], [1, 0], [0, 1.5]]), /no son válidos/],
      [polygon([[0, 0], [1, 0], [0, 1, 2]]), /no son válidos/],
      [polygon([]), /al menos 3/],
      [polygon([[0, 0], [5, 5], [0, 0], [5, 5]]), /al menos 3/],
      [polygon([[0, 0], [5, 5], [10, 10]]), /no encierra nada/],
      [polygon([[0, 0], [5, 0], [AREA_OFFSET_MAX + 1, 9]]), /demasiado grande/],
      [ring(AREA_POINTS_MAX + 1), /hasta 96 esquinas/],
    ]) {
      assert.throws(() => parseArea(bad), message, JSON.stringify(bad));
    }
  });

  test('en la base y en los archivos, no saber el área no es lo mismo que no tener', () => {
    const area = zoneFromRect(0, 0, 16, 16).area;
    assert.deepEqual([areaColumn(area), areaColumn(null), areaColumn(undefined)], [areaText(area), 'null', null]);
    assert.deepEqual([rowArea(areaColumn(area)), rowArea('null'), rowArea(null)], [{ area }, { area: null }, {}]);
    assert.deepEqual([storedArea(areaText(area)), storedArea('null'), storedArea(null)], [area, null, null]);
    for (const text of ['{', '7', '{"shape":"star"}', '{"shape":"circle","r":-1}']) assert.deepEqual([storedArea(text), rowArea(text)], [null, {}], text);
    assert.deepEqual([fileArea(area), fileArea(null), fileArea(undefined), fileArea({ shape: 'star', arms: 5 })], [{ area }, { area: null }, {}, {}]);
  });

  test('dos áreas iguales dan el mismo texto, aunque sus campos vengan en otro orden', () => {
    assert.ok(sameArea({ r: 3, shape: 'circle' }, { shape: 'circle', r: 3 }));
    assert.ok(sameArea(null, undefined));
    assert.ok(!sameArea({ shape: 'circle', r: 3 }, { shape: 'circle', r: 4 }));
    assert.ok(!sameArea({ shape: 'circle', r: 3 }, null));
  });
});

describe('armar', () => {
  test('un círculo, por su centro y su orilla', () => {
    assert.deepEqual(zoneFromCircle(10, -20, 13, -16), circle(5, 10, -20));
    assert.deepEqual(zoneFromCircle(10.4, -0.2, 20.4, -0.2), circle(10, 10, 0));
    assert.equal(zoneFromCircle(0, 0, 1e6, 0).area.r, AREA_RADIUS_MAX, 'se queda en el máximo');
    assert.equal(zoneFromCircle(5, 5, 5, 5), null);
  });

  test('un rectángulo da igual desde qué esquina se dibuje', () => {
    const zone = zoneFromRect(0, 0, 16, 32);
    assert.deepEqual(zone, { x: 8, z: 16, area: { shape: 'polygon', points: [[-8, -16], [8, -16], [8, 16], [-8, 16]] } });
    assert.deepEqual([zoneFromRect(16, 32, 0, 0), zoneFromRect(16, 0, 0, 32)], [zone, zone]);
    assert.deepEqual([zoneFromRect(5, 5, 5, 40), zoneFromRect(0, 0, 0, 0)], [null, null]);
    const thin = zoneFromRect(3, 7, 4, 8);
    assert.deepEqual([thin.x, thin.z, zoneSize(thin).blocks], [3, 7, 1], 'un solo bloque');
    assert.equal(zoneSize(zoneFromRect(-AREA_OFFSET_MAX, 0, AREA_OFFSET_MAX, 10)).width, 2 * AREA_OFFSET_MAX);
    assert.equal(zoneFromRect(-AREA_OFFSET_MAX, 0, AREA_OFFSET_MAX + 2, 10), null, 'demasiado grande');
  });

  test('con puntos: quita los repetidos seguidos y conserva el lugar de cada esquina', () => {
    const zone = zoneFromPoints([[0, 0], [0, 0], [30, 0], [30, 0], [0, 30], [0, 0]]);
    assert.deepEqual(zoneOutline(zone), [[0, 0], [30, 0], [0, 30]]);
    assert.deepEqual([zone.x, zone.z], [10, 10], 'el marcador va en el centro');
    assert.deepEqual([zoneFromPoints([]), zoneFromPoints([[1, 1]]), zoneFromPoints([[0, 0], [9, 9], [18, 18]])], [null, null, null]);
    assert.equal(zoneFromPoints(Array.from({ length: AREA_POINTS_MAX + 1 }, (_, i) => [i, i * i])), null);
  });

  test('en una «U» el marcador no queda en el hueco', () => {
    const zone = zoneFromPoints(U);
    assert.ok(!zoneContains(zone, 50, 50), 'el centro cae en el hueco');
    assert.ok(zoneContains(zone, zone.x, zone.z));
    assert.deepEqual(zoneOutline(zone), U);
  });

  test('el marcador queda adentro de cualquier forma, también lejos del origen', () => {
    const rnd = random(4242);
    for (let n = 0; n < 400; n++) {
      const far = n % 2 ? 0 : 29_000_000;
      const points = star(rnd, 3 + Math.floor(rnd() * 40), 5 + rnd() * 3000).map(([x, z]) => [x + far, z - far]);
      const zone = zoneFromPoints(points);
      if (!zone) continue; // redondeada quedó sin superficie
      assert.ok(zoneContains(zone, zone.x, zone.z), JSON.stringify(points));
      assert.ok(parseArea(zone.area));
    }
    // Muy delgadas: casi ningún renglón tiene un punto entero adentro.
    for (const points of [[[0, 0], [1, 0], [0, 1]], [[0, 0], [100, 1], [0, 2]], [[0, 0], [200, 199], [201, 201]], [[0, 0], [40, 41], [0, 3]]]) {
      const zone = zoneFromPoints(points);
      assert.ok(zoneContains(zone, zone.x, zone.z), JSON.stringify(points));
    }
  });
});

describe('mover las esquinas', () => {
  const square = zoneFromRect(0, 0, 100, 100);

  test('el marcador se queda en su lugar mientras siga adentro', () => {
    const moved = movePoint(square, 0, -20, -30);
    assert.deepEqual([moved.x, moved.z, zoneOutline(moved)], [50, 50, [[-20, -30], [100, 0], [100, 100], [0, 100]]]);
    assert.deepEqual(zoneOutline(square)[0], [0, 0], 'la de antes no cambia');
    const cut = movePoint(square, 0, 90, 90);
    assert.notDeepEqual([cut.x, cut.z], [50, 50]);
    assert.ok(zoneContains(cut, cut.x, cut.z));
    assert.deepEqual(zoneOutline(cut), [[90, 90], [100, 0], [100, 100], [0, 100]]);
  });

  test('agregar y quitar una esquina', () => {
    const more = insertPoint(square, 1, 50, -10);
    assert.deepEqual(zoneOutline(more), [[0, 0], [50, -10], [100, 0], [100, 100], [0, 100]]);
    assert.deepEqual(removePoint(more, 1), square);
    assert.deepEqual(zoneOutline(insertPoint(square, 4, -10, 50)).at(-1), [-10, 50], 'al final también');
    const triangle = removePoint(square, 3);
    assert.equal(zoneOutline(triangle).length, 3);
    assert.equal(removePoint(triangle, 0), null, 'con tres ya no');
  });

  test('null cuando no se puede', () => {
    const full = zoneFromPoints(Array.from({ length: AREA_POINTS_MAX }, (_, i) => [i, i * i]));
    assert.equal(insertPoint(full, 1, -50, 0), null);
    assert.equal(movePoint(square, 0, 100, 0), null, 'encima de su vecina');
    assert.equal(insertPoint(square, 1, 0, 0), null);
    assert.equal(movePoint(zoneFromPoints([[0, 0], [10, 0], [0, 10]]), 2, 20, 0), null, 'ya no encierra nada');
    assert.equal(movePoint(square, 0, -AREA_OFFSET_MAX * 3, 0), null, 'demasiado lejos');
    for (const i of [-1, 9, 1.5, undefined]) assert.deepEqual([movePoint(square, i, 1, 1), insertPoint(square, i, 1, 1), removePoint(square, i)], [null, null, null], String(i));
    for (const other of [circle(5), { x: 0, z: 0, area: null }]) assert.deepEqual([movePoint(other, 0, 1, 1), insertPoint(other, 0, 1, 1), removePoint(other, 0)], [null, null, null]);
  });
});

describe('qué abarca', () => {
  test('al mover el marcador se mueve la zona', () => {
    const zone = zoneFromRect(0, 0, 16, 16);
    const moved = { ...zone, x: zone.x + 1000 };
    assert.deepEqual(zoneBounds(moved), { x0: 1000, z0: 0, x1: 1016, z1: 16 });
    assert.deepEqual(zoneBounds(circle(5, 10, 20)), { x0: 5, z0: 15, x1: 15, z1: 25 });
  });

  test('de 0 a 16 es un chunk justo: la última orilla ya no es parte', () => {
    const chunk = zoneFromRect(0, 0, 16, 16);
    assert.deepEqual(zoneSize(chunk), { width: 16, depth: 16, blocks: 256, chunks: 1 });
    assert.deepEqual([[0, 0], [15, 15], [16, 0], [0, 16], [-1, 0]].map(([x, z]) => zoneContains(chunk, x, z)), [true, true, false, false, false]);
    assert.equal(zoneSize(zoneFromRect(15, 15, 17, 17)).chunks, 4);
    assert.equal(zoneSize(zoneFromRect(-16, -16, 16, 16)).chunks, 4);
  });

  test('un círculo cuenta su orilla', () => {
    const zone = circle(5, 100, 100);
    assert.deepEqual([[105, 100], [103, 104], [104, 104], [106, 100]].map(([x, z]) => zoneContains(zone, x, z)), [true, true, false, false]);
    assert.deepEqual(zoneSize(circle(8, 8, 8)), { width: 16, depth: 16, blocks: 201, chunks: 1 });
    assert.equal(zoneSize(circle(1)).chunks, 4);
  });

  test('sin área no abarca nada', () => {
    const marker = { x: 1, z: 2, area: null };
    assert.deepEqual([zoneOutline(marker), zoneBounds(marker), zoneSize(marker), zoneContains(marker, 1, 2)], [null, null, null, false]);
    assert.equal(zoneOutline(circle(5)), null);
  });

  test('los chunks son los mismos que mirando punto por punto', () => {
    const rnd = random(7);
    assert.equal(zoneSize(zoneFromPoints(U)).chunks, chunksByLooking(zoneFromPoints(U)));
    for (let n = 0; n < 25; n++) {
      const zone = zoneFromPoints(star(rnd, 3 + Math.floor(rnd() * 12), 60));
      const [exact, looked] = [zoneSize(zone).chunks, chunksByLooking(zone, 0.25)];
      // Mirando se escapan las puntas más chicas; de más no puede haber.
      assert.ok(exact >= looked && exact - looked <= 2, `${exact} y ${looked}: ${JSON.stringify(zoneOutline(zone))}`);
      const round = circle(3 + Math.floor(rnd() * 50), Math.floor(rnd() * 40), Math.floor(rnd() * 40));
      const [exactRound, lookedRound] = [zoneSize(round).chunks, chunksByLooking(round, 0.25)];
      assert.ok(exactRound >= lookedRound && exactRound - lookedRound <= 2, `${exactRound} y ${lookedRound}: ${JSON.stringify(round)}`);
    }
  });

  test('la zona más grande se mide rápido', () => {
    const rnd = random(1);
    const huge = zoneFromPoints(Array.from({ length: AREA_POINTS_MAX }, (_, i) => {
      const angle = (i / AREA_POINTS_MAX) * 2 * Math.PI;
      const r = AREA_OFFSET_MAX * (0.5 + 0.4 * rnd());
      return [Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle))];
    }));
    const start = performance.now();
    const { blocks, chunks } = zoneSize(huge);
    const ms = performance.now() - start;
    assert.ok(chunks * 256 > blocks && chunks * 256 < blocks * 1.05);
    assert.ok(ms < 1000, `${ms} ms`);
    assert.deepEqual(zoneSize(circle(AREA_RADIUS_MAX)).width, 20_000);
  });
});
