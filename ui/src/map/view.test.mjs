import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_BPP,
  MAX_STRUCTURE_TILES,
  MIN_BPP,
  STRUCTURE_TILE,
  TILE_CELLS,
  blockAt,
  centerOn,
  niceScaleBar,
  panBy,
  pickScale,
  screenToWorld,
  spreadOverlaps,
  structureTileSize,
  structureTilesForRect,
  tileCellOrigin,
  tileRect,
  tileScreenRect,
  tilesForRect,
  viewToFit,
  visibleCenter,
  visibleRect,
  worldToScreen,
  zoomAt,
} from './view.mjs';

const view = { cx: 100, cz: -50, bpp: 2, width: 800, height: 600 };
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≠ ${b}`);

test('el centro de la vista cae en el centro del lienzo', () => {
  const p = worldToScreen(view, 100, -50);
  assert.deepEqual(p, { sx: 400, sy: 300 });
});

test('mundo → pantalla → mundo vuelve al mismo punto', () => {
  for (const [x, z] of [[0, 0], [-1234.5, 987.25], [100, -50]]) {
    const s = worldToScreen(view, x, z);
    const w = screenToWorld(view, s.sx, s.sy);
    close(w.x, x);
    close(w.z, z);
  }
});

test('+x va a la derecha y +z hacia abajo', () => {
  const a = worldToScreen(view, 100, -50);
  const b = worldToScreen(view, 110, -40);
  assert.ok(b.sx > a.sx && b.sy > a.sy);
  assert.equal(b.sx - a.sx, 10 / view.bpp);
});

test('blockAt redondea hacia abajo también en negativos', () => {
  const v = { cx: 0, cz: 0, bpp: 1, width: 100, height: 100 };
  assert.deepEqual(blockAt(v, 50, 50), { x: 0, z: 0 });
  assert.deepEqual(blockAt(v, 49.5, 49.5), { x: -1, z: -1 });
});

test('zoomAt deja fijo el bloque bajo el cursor', () => {
  const sx = 123;
  const sy = 456;
  const before = screenToWorld(view, sx, sy);
  const z = zoomAt(view, 2, sx, sy);
  assert.equal(z.bpp, 1);
  const after = screenToWorld(z, sx, sy);
  close(after.x, before.x);
  close(after.z, before.z);
});

test('zoomAt respeta los límites de acercamiento', () => {
  assert.equal(zoomAt({ ...view, bpp: MIN_BPP }, 4).bpp, MIN_BPP);
  assert.equal(zoomAt({ ...view, bpp: MAX_BPP }, 1 / 4).bpp, MAX_BPP);
  const same = { ...view, bpp: MIN_BPP };
  assert.equal(zoomAt(same, 2), same, 'sin cambio devuelve la misma vista');
});

test('arrastrar a la derecha mueve el mapa a la derecha (el centro va a la izquierda)', () => {
  const p = panBy(view, 50, -20);
  assert.equal(p.cx, 100 - 50 * 2);
  assert.equal(p.cz, -50 + 20 * 2);
});

test('centerOn apunta al centro del bloque', () => {
  const c = centerOn(view, 10, -3);
  assert.equal(c.cx, 10.5);
  assert.equal(c.cz, -2.5);
});

test('visibleRect mide el lienzo en bloques', () => {
  const r = visibleRect(view);
  assert.equal(r.x1 - r.x0, 800 * 2);
  assert.equal(r.z1 - r.z0, 600 * 2);
  const m = visibleRect(view, 10);
  assert.equal(m.x0, r.x0 - 20);
});

test('pickScale elige la escala más fina con celdas de al menos 1.2 px', () => {
  assert.equal(pickScale(1 / 16), 1);
  assert.equal(pickScale(0.5), 1);
  assert.equal(pickScale(1), 4);
  assert.equal(pickScale(2), 4);
  assert.equal(pickScale(3.4), 16);
  assert.equal(pickScale(10), 16);
  assert.equal(pickScale(20), 64);
  assert.equal(pickScale(100), 256);
  assert.equal(pickScale(MAX_BPP), 256);
});

test('un cuadro cubre TILE_CELLS celdas de su escala, también en negativos', () => {
  assert.deepEqual(tileCellOrigin(-1, 2), { x: -TILE_CELLS, z: 2 * TILE_CELLS });
  assert.deepEqual(tileRect(4, -1, 0), { x0: -512, z0: 0, x1: 0, z1: 512 });
  // La celda i del cuadro a escala s empieza en el bloque (origen + i)·s.
  const o = tileCellOrigin(3, -2);
  const r = tileRect(16, 3, -2);
  assert.equal(o.x * 16, r.x0);
  assert.equal(o.z * 16, r.z0);
});

test('tilesForRect cubre todo el área, sin repetir, del centro hacia afuera', () => {
  const rect = { x0: -700, z0: -10, x1: 300, z1: 900 };
  const scale = 4;
  const list = tilesForRect(rect, scale);
  const keys = new Set(list.map((t) => `${t.tx},${t.tz}`));
  assert.equal(keys.size, list.length);
  for (let x = rect.x0; x < rect.x1; x += 37) {
    for (let z = rect.z0; z < rect.z1; z += 41) {
      const tx = Math.floor(x / (TILE_CELLS * scale));
      const tz = Math.floor(z / (TILE_CELLS * scale));
      assert.ok(keys.has(`${tx},${tz}`), `falta el cuadro de ${x},${z}`);
    }
  }
  for (let i = 1; i < list.length; i++) assert.ok(list[i].d >= list[i - 1].d);
  // Un área justo en el borde no pide un cuadro de más.
  assert.equal(tilesForRect({ x0: 0, z0: 0, x1: 512, z1: 512 }, 4).length, 1);
});

test('cuadros vecinos comparten el borde en pantalla (sin rayas entre ellos)', () => {
  const v = { cx: 37.3, cz: -11.7, bpp: 1.37, width: 913, height: 611 };
  for (const dpr of [1, 1.25, 2]) {
    for (let tx = -3; tx <= 3; tx++) {
      const a = tileScreenRect(v, 4, tx, 0, dpr);
      const b = tileScreenRect(v, 4, tx + 1, 0, dpr);
      assert.equal(a.x + a.w, b.x, `dpr ${dpr} tx ${tx}`);
      const c = tileScreenRect(v, 4, tx, 1, dpr);
      assert.equal(a.y + a.h, c.y);
    }
  }
});

test('los cuadros de estructuras no se solapan y tienen bordes incluidos', () => {
  const list = structureTilesForRect({ x0: -1, z0: -1, x1: 1, z1: 1 });
  assert.equal(list.length, 4);
  const a = list.find((t) => t.sx === -1 && t.sz === -1);
  const b = list.find((t) => t.sx === 0 && t.sz === -1);
  assert.equal(a.x1, -1);
  assert.equal(b.x0, 0);
  assert.equal(b.x1, STRUCTURE_TILE - 1);
});

test('de lejos los cuadros de estructuras son más grandes: una pantalla 4K nunca pide miles', () => {
  assert.equal(structureTileSize(1), STRUCTURE_TILE);
  assert.equal(structureTileSize(8), STRUCTURE_TILE);
  for (let bpp = 8; bpp <= MAX_BPP; bpp *= 1.05) {
    const size = structureTileSize(bpp);
    assert.equal(size % STRUCTURE_TILE, 0);
    const rect = { x0: -1920 * bpp, z0: -1080 * bpp, x1: 1920 * bpp, z1: 1080 * bpp };
    assert.ok(structureTilesForRect(rect, size).length <= MAX_STRUCTURE_TILES, `${bpp} bloques por pixel`);
  }
});

test('la barra de escala usa largos redondos y no pasa del máximo', () => {
  assert.deepEqual(niceScaleBar(2, 110), { blocks: 200, px: 100 });
  assert.deepEqual(niceScaleBar(0.1, 110), { blocks: 10, px: 100 });
  const b = niceScaleBar(37, 110);
  assert.ok(b.px <= 110 && b.px > 110 / 5);
  assert.ok([1, 2, 5].includes(b.blocks / 10 ** Math.floor(Math.log10(b.blocks))));
});

test('spreadOverlaps separa los pines que caen en el mismo lugar y deja los demás quietos', () => {
  const shift = spreadOverlaps([{ x: 100, y: 100 }, { x: 300, y: 50 }, { x: 102, y: 101 }]);
  assert.equal(shift[1], 0);
  // Los dos que chocan quedan en fila, centrados en el primero, a 30 px uno del otro.
  close(100 + shift[0], 85);
  close(102 + shift[2], 115);
});

test('spreadOverlaps acomoda tres pines juntos sin que se encimen', () => {
  const pts = [{ x: 10, y: 10 }, { x: 10, y: 10 }, { x: 11, y: 9 }];
  const xs = spreadOverlaps(pts).map((d, i) => pts[i].x + d);
  assert.deepEqual(xs, [-20, 10, 40]);
  assert.deepEqual(spreadOverlaps([]), []);
});

/** spreadOverlaps como era antes de la rejilla: compara cada punto con todos los grupos. */
function spreadOneByOne(points, minPx = 16, stepPx = 30) {
  const dx = points.map(() => 0);
  const groups = [];
  points.forEach((p, i) => {
    const g = groups.find((c) => Math.abs(c.x - p.x) < minPx && Math.abs(c.y - p.y) < minPx);
    if (g) g.members.push(i);
    else groups.push({ x: p.x, y: p.y, members: [i] });
  });
  for (const g of groups) {
    const n = g.members.length;
    if (n < 2) continue;
    g.members.forEach((i, k) => {
      dx[i] = g.x - points[i].x + (k - (n - 1) / 2) * stepPx;
    });
  }
  return dx;
}

test('spreadOverlaps con rejilla da exactamente lo mismo que comparar todos contra todos', () => {
  let s = 11;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  let moved = 0;
  for (let round = 0; round < 200; round++) {
    const count = Math.floor(rnd() * 300);
    const size = 60 + rnd() * 1500;
    // La mitad de las veces en múltiplos de 8, para caer justo en los bordes de las casillas.
    const at = round % 2 ? () => (rnd() - 0.5) * size : () => Math.round(((rnd() - 0.5) * size) / 8) * 8;
    const pts = Array.from({ length: count }, () => ({ x: at(), y: at() }));
    const expected = spreadOneByOne(pts);
    assert.deepEqual(spreadOverlaps(pts), expected, `vuelta ${round}: ${count} puntos en ${size}`);
    assert.deepEqual(spreadOverlaps(pts, 30, 40), spreadOneByOne(pts, 30, 40));
    moved += expected.filter(Boolean).length;
  }
  assert.ok(moved > 1000, 'los datos al azar sí tienen puntos encimados');
});

test('viewToFit muestra todos los puntos con margen, en potencias de 2', () => {
  const pts = [{ x: 120, z: -120 }, { x: -240, z: 410 }];
  const v = viewToFit(pts, 800, 600);
  assert.equal(v.bpp, 2, '531 bloques de alto en 456 pixeles: 1.16, sube a 2');
  close(v.cx, (-240 + 121) / 2);
  close(v.cz, (-120 + 411) / 2);
  const full = { ...v, width: 800, height: 600 };
  for (const p of pts) {
    const s = worldToScreen(full, p.x + 0.5, p.z + 0.5);
    assert.ok(s.sx >= 72 && s.sx <= 728 && s.sy >= 72 && s.sy <= 528, `${p.x}, ${p.z} se ve`);
  }
  assert.equal(viewToFit([], 800, 600), null);
  assert.equal(viewToFit([{ x: 5, z: 5 }], 800, 600).bpp, 0.5, 'un solo punto: lo más cerca que deja minBpp');
  assert.equal(viewToFit([{ x: 0, z: 0 }, { x: 1e7, z: 0 }], 800, 600).bpp, MAX_BPP);
});

test('viewToFit deja los puntos arriba de lo que tapa el panel', () => {
  const pts = [{ x: 0, z: 0 }, { x: 0, z: 400 }];
  const v = viewToFit(pts, 400, 800, { coverBottom: 360 });
  const full = { ...v, width: 400, height: 800 };
  for (const p of pts) {
    const s = worldToScreen(full, p.x + 0.5, p.z + 0.5);
    assert.ok(s.sy >= 72 && s.sy <= 800 - 360 - 72, `Z ${p.z} queda arriba del panel (${s.sy})`);
  }
});

test('visibleCenter da el centro de lo que no tapa el panel', () => {
  const v = { cx: 100, cz: 200, bpp: 2, width: 400, height: 800 };
  assert.deepEqual(visibleCenter(v), { cx: 100, cz: 200, sx: 200, sy: 400 });
  const half = visibleCenter(v, 0.45);
  close(half.sy, 220);
  const at = screenToWorld(v, half.sx, half.sy);
  close(half.cz, at.z, 'el bloque y el pixel son el mismo punto');
  assert.equal(half.cx, at.x);
  close(visibleCenter(zoomAt(v, 2, half.sx, half.sy), 0.45).cz, half.cz, 'acercar ahí no lo mueve');
});
