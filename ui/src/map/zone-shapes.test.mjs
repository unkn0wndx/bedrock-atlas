import assert from 'node:assert/strict';
import test from 'node:test';
import { zoneFromPoints } from '../../../core/zones/area.mjs';
import { chunkGrid, cornersCrowded, isInSight, labelSpot, noteSpot, sideMiddles, zoneAt, zoneInk, zonePath, zonesToDraw } from './zone-shapes.mjs';

const circle = (id, x, z, r) => ({ id, x, z, area: { shape: 'circle', r } });
const square = (id, x, z, half) => ({ id, x, z, area: { shape: 'polygon', points: [[-half, -half], [half, -half], [half, half], [-half, half]] } });
const RECT = { x0: -500, z0: -500, x1: 500, z1: 500 };

test('entre zonas encimadas se toca la más chica, y otro toque ahí pasa a la que sigue', () => {
  const zones = [circle('grande', 0, 0, 200), square('chica', 20, 0, 10), circle('mediana', 0, 0, 50)];
  const view = { rect: RECT, bpp: 1 };
  assert.equal(zoneAt(zones, 20, 0, view).id, 'chica');
  assert.equal(zoneAt([...zones].reverse(), 20, 0, view).id, 'chica');
  assert.equal(zoneAt(zones, 0, 0, view).id, 'mediana');
  assert.equal(zoneAt(zones, 150, 0, view).id, 'grande');
  assert.equal(zoneAt(zones, 900, 0, view), null);
  assert.equal(zoneAt([], 0, 0, view), null);
  const next = (after) => zoneAt(zones, 20, 0, { ...view, after }).id;
  assert.deepEqual([next('chica'), next('mediana'), next('grande')], ['mediana', 'grande', 'chica']);
  assert.equal(next('una que está en otro lado'), 'chica');
  assert.equal(zoneAt(zones, 150, 0, { ...view, after: 'grande' }).id, 'grande', 'si está sola, sigue elegida');
});

test('no se toca una que no se ve: muy chica de lejos, o que abarca toda la pantalla', () => {
  const zones = [circle('a', 0, 0, 60)];
  assert.equal(zoneAt(zones, 0, 0, { rect: RECT, bpp: 40 }), null);
  assert.equal(zoneAt(zones, 0, 0, { rect: { x0: -10, z0: -10, x1: 10, z1: 10 }, bpp: 0.1 }), null);
  assert.equal(zoneAt(zones, 0, 0, { rect: { x0: -10, z0: -10, x1: 70, z1: 10 }, bpp: 0.1 }).id, 'a', 'su orilla se asoma');
});

test('al elegir una que ya se ve, el mapa no se mueve', () => {
  assert.equal(isInSight(square('a', 0, 0, 100), RECT), true);
  assert.equal(isInSight(square('a', 500, 0, 100), RECT), true, 'se ve la mitad');
  assert.equal(isInSight(square('a', 580, 0, 100), RECT), false);
  assert.equal(isInSight(square('enorme', 4000, 0, 3900), RECT), true, 'ocupa parte de la pantalla');
  assert.equal(isInSight(square('lejos', 4000, 0, 100), RECT), false);
});

test('solo se dibujan las que se ven y miden algo en pantalla, las grandes debajo', () => {
  const zones = [square('chica', 0, 0, 20), circle('lejos', 5000, 0, 60), circle('grande', 0, 0, 300), circle('orilla', 530, 0, 40)];
  assert.deepEqual(zonesToDraw(zones, { rect: RECT, bpp: 1 }).map((z) => z.id), ['grande', 'orilla', 'chica']);
  assert.deepEqual(zonesToDraw(zones, { rect: RECT, bpp: 16 }).map((z) => z.id), ['grande']);
  assert.deepEqual(zonesToDraw(zones, { rect: RECT, bpp: 16, keepId: 'chica' }).map((z) => z.id), ['grande', 'chica'], 'la elegida se ve siempre');
  assert.deepEqual(zonesToDraw([{ id: 'marcador', x: 0, z: 0, area: null }], { rect: RECT, bpp: 1 }), []);
});

test('una zona que abarca toda la pantalla se dibuja aunque sus esquinas queden lejos', () => {
  assert.equal(zonesToDraw([square('enorme', 0, 0, 9000)], { rect: { x0: 10, z0: 10, x1: 60, z1: 60 }, bpp: 0.1 }).length, 1);
});

test('de lejos se queda la orilla, y por dentro de una enorme el color se aclara', () => {
  const zone = square('a', 0, 0, 64);
  const ink = (bpp) => zoneInk(zone, bpp, 600);
  assert.equal(ink(16).fill, 0, 'a 8 pixeles, solo la orilla');
  assert.equal(ink(16).glow, 0);
  assert.ok(ink(16).line < ink(1).line);
  assert.ok(ink(4).fill > 0 && ink(4).fill < ink(1).fill);
  assert.ok(ink(1 / 16).fill < ink(1).fill / 2, 'adentro de una más grande que la pantalla');
  assert.ok(ink(1 / 16).fill > 0);
});

test('el nombre va debajo del marcador, más grande mientras más lugar hay', () => {
  const zone = circle('a', 0, 0, 64);
  const near = labelSpot(zone, 'Granja de hierro', 0.2);
  assert.equal(near.x, 0);
  assert.ok(near.y > 5, 'sin tapar el marcador');
  assert.equal(near.size, true);
  const far = labelSpot(zone, 'Granja de hierro', 0.6);
  assert.ok(far.letter < near.letter);
  assert.equal(labelSpot(zone, 'Granja de hierro', 2), null, 'a 64 pixeles no cabe');
  assert.equal(labelSpot(zone, 'Un nombre larguísimo que no se acaba nunca y no cabe', 0.6), null);
});

test('el nombre no queda debajo de otro marcador', () => {
  const zone = square('a', 0, 0, 150);
  const alone = labelSpot(zone, 'Base principal', 1);
  const other = { x: Math.round(alone.x + 20), z: Math.round(alone.y + 10) };
  const spot = labelSpot(zone, 'Base principal', 1, [zone, other]);
  const h = (spot.letter * 1.2 * (spot.size ? 1.62 : 1)) / 2;
  assert.ok(spot.y - h >= other.z + 5 || spot.y + h <= other.z - 52, JSON.stringify(spot));
  assert.deepEqual(labelSpot(zone, 'Base principal', 1, [{ x: 900, z: 900 }]), alone, 'uno de afuera no cuenta');
});

test('en una forma rara el nombre queda adentro, lejos del marcador si hace falta', () => {
  // Una «L»: el brazo de abajo es el único con lugar.
  const zone = { id: 'l', ...zoneFromPoints([[0, 0], [30, 0], [30, 160], [400, 160], [400, 240], [0, 240]]) };
  const spot = labelSpot(zone, 'Muelle del norte', 1);
  assert.ok(spot);
  const [x, z] = [zone.x + 0.5 + spot.x, zone.z + 0.5 + spot.y];
  const half = ('Muelle del norte'.length * spot.letter * 0.6) / 2;
  assert.ok(x - half > 0 && x + half < 400 && z > 160 && z < 240, `${x}, ${z}`);
});

test('el nombre nunca se sale: cien formas al azar', () => {
  let seed = 11;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  let shown = 0;
  for (let i = 0; i < 100; i++) {
    const n = 3 + Math.floor(random() * 9);
    const points = Array.from({ length: n }, (_, k) => {
      const far = 60 + random() * 300;
      return [Math.cos((2 * Math.PI * k) / n) * far, Math.sin((2 * Math.PI * k) / n) * far];
    });
    const zone = zoneFromPoints(points);
    const spot = labelSpot(zone, 'Puerto', 1);
    if (!spot) continue;
    shown++;
    const outline = zone.area.points.map(([dx, dz]) => [dx - 0.5, dz - 0.5]);
    const w = ('Puerto'.length * spot.letter * 0.6) / 2;
    for (const [x, y] of [[spot.x - w, spot.y], [spot.x + w, spot.y], [spot.x, spot.y]]) {
      let odd = false;
      outline.forEach(([ax, ay], k) => {
        const [bx, by] = outline[(k + 1) % outline.length];
        if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
      });
      assert.ok(odd, `forma ${i}`);
    }
  }
  assert.ok(shown > 60, `solo ${shown} llevan nombre`);
});

test('los trazos: el círculo sale de la mitad de su bloque y el polígono de las líneas', () => {
  const toPx = (n) => n * 2;
  assert.equal(zonePath(circle('a', 10, 20, 4), toPx, toPx, 0.5), 'M13 41a8 8 0 1 1 16 0a8 8 0 1 1 -16 0z');
  assert.equal(zonePath(square('b', 10, 20, 4), toPx, toPx, 0.5), 'M12 32L28 32L28 48L12 48z');
});

test('las líneas de los chunks caen en su lugar, y de lejos no se pintan', () => {
  const grid = chunkGrid((x) => (x - 5) / 0.5, (z) => (z - 5) / 0.5, 0.5);
  assert.equal(grid.side, 32);
  assert.equal(Math.abs((grid.x - (16 - 5) / 0.5) % 32), 0);
  assert.equal(chunkGrid((x) => x / 4, (z) => z / 4, 4), null);
});

test('solo los lados largos ofrecen agregar una esquina', () => {
  const corners = [[0, 0], [100, 0], [100, 20], [0, 20]];
  assert.deepEqual(sideMiddles(corners, 1), [{ i: 1, x: 50, z: 0 }, { i: 3, x: 50, z: 20 }]);
  assert.equal(sideMiddles(corners, 0.1).length, 4);
  assert.equal(sideMiddles(corners, 8).length, 0);
});

test('las medidas en vivo nunca se salen del mapa, y con el dedo van arriba de la mano', () => {
  const area = { x0: 0, y0: 0, x1: 800, y1: 600 };
  assert.deepEqual(noteSpot({ x: 100, y: 100 }, area, false), { x: 120, y: 120 });
  for (const touch of [false, true]) {
    for (const at of [{ x: 0, y: 0 }, { x: 800, y: 600 }, { x: 799, y: 1 }, { x: 1, y: 599 }]) {
      const { x, y } = noteSpot(at, area, touch);
      assert.ok(x >= 0 && y >= 0 && x + 150 <= 800 && y + 48 <= 600, JSON.stringify({ at, x, y, touch }));
    }
  }
  assert.ok(noteSpot({ x: 400, y: 300 }, area, true).y < 300 - 48);
});

test('de lejos, una forma con muchas esquinas juntas no las muestra; un rectángulo siempre', () => {
  const stairs = [];
  for (let i = 0; i < 6; i += 1) stairs.push([i * 16, i * 16], [(i + 1) * 16, i * 16]);
  stairs.push([0, 96]);
  assert.equal(cornersCrowded(stairs, 2), true);
  assert.equal(cornersCrowded(stairs, 0.5), false);
  assert.equal(cornersCrowded([[0, 0], [10, 0], [10, 10], [0, 10]], 4), false);
});
