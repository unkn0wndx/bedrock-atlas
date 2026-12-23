import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRID_MIN_PX, LABEL_CORNER_PX, LABEL_EDGE_PX, drawGrid, gridColorsFrom, gridLabel, gridLayout, gridSpacing } from './grid-lines.mjs';
import { MAX_BPP, MIN_BPP, worldToScreen } from './view.mjs';

test('el espacio entre líneas es 16 · 2ⁿ bloques', () => {
  assert.equal(gridSpacing(1), 64);
  assert.equal(gridSpacing(2), 128);
  assert.equal(gridSpacing(0.25), 16);
  assert.equal(gridSpacing(8), 512);
  assert.equal(gridSpacing(MAX_BPP), 8192);
  for (let bpp = MIN_BPP; bpp <= MAX_BPP; bpp *= 1.37) {
    const s = gridSpacing(bpp);
    assert.equal(s % 16, 0, `bpp ${bpp}`);
    assert.equal(Math.log2(s / 16) % 1, 0, `bpp ${bpp}: ${s} no es 16 · 2ⁿ`);
  }
});

test('las líneas quedan entre 60 y 140 px, salvo muy de cerca, donde nunca bajan de 16 bloques', () => {
  for (let bpp = 1 / 8; bpp <= MAX_BPP; bpp *= 1.09) {
    const px = gridSpacing(bpp) / bpp;
    assert.ok(px >= GRID_MIN_PX && px <= 140, `bpp ${bpp}: ${px} px`);
  }
  assert.equal(gridSpacing(MIN_BPP), 16);
});

test('las líneas cubren lo que se ve, caen en múltiplos del espacio y en su píxel', () => {
  const view = { cx: 1000.5, cz: -300.25, bpp: 2, width: 900, height: 600 };
  const { spacing, xs, zs } = gridLayout(view);
  assert.equal(spacing, 128);
  assert.equal(xs.length, 14); // de X 128 a X 1792: el área va de 100.5 a 1900.5
  for (const l of xs) {
    assert.equal(Math.abs(l.value % spacing), 0);
    assert.ok(l.px >= 0 && l.px <= view.width);
    assert.ok(Math.abs(l.px - worldToScreen(view, l.value, 0).sx) < 1e-9);
  }
  for (const l of zs) {
    assert.equal(Math.abs(l.value % spacing), 0);
    assert.ok(Math.abs(l.px - worldToScreen(view, 0, l.value).sy) < 1e-9);
  }
  assert.ok(xs[1].px - xs[0].px >= GRID_MIN_PX);
});

test('los ejes X = 0 y Z = 0 se marcan y nunca salen como -0', () => {
  const view = { cx: 10, cz: -10, bpp: 1, width: 800, height: 600 };
  const { xs, zs } = gridLayout(view);
  const ax = xs.filter((l) => l.axis);
  const az = zs.filter((l) => l.axis);
  assert.equal(ax.length, 1);
  assert.equal(az.length, 1);
  assert.ok(Object.is(ax[0].value, 0));
  assert.ok(Object.is(az[0].value, 0));
  assert.equal(ax[0].label, 'X 0');
  assert.equal(gridLabel('Z', -0), 'Z 0');
  assert.equal(gridLabel('Z', -1024), 'Z -1024');
});

test('las etiquetas no se enciman en la esquina ni quedan cortadas en los bordes', () => {
  const view = { cx: 0, cz: 0, bpp: 1, width: 640, height: 480 };
  const { xs, zs } = gridLayout(view);
  for (const l of xs) {
    const expected = l.px >= LABEL_CORNER_PX.x && l.px <= view.width - LABEL_EDGE_PX;
    assert.equal(Boolean(l.label), expected, `X ${l.value} en ${l.px}px`);
  }
  for (const l of zs) {
    const expected = l.px >= LABEL_CORNER_PX.z && l.px <= view.height - LABEL_EDGE_PX;
    assert.equal(Boolean(l.label), expected, `Z ${l.value} en ${l.px}px`);
  }
  assert.ok(xs.some((l) => l.label) && zs.some((l) => l.label));
});

test('drawGrid pinta una etiqueta por línea con etiqueta y deja el contexto como estaba', () => {
  const calls = [];
  let depth = 0;
  const ctx = new Proxy(
    { measureText: (t) => ({ width: t.length * 6 }) },
    {
      get(target, key) {
        if (key in target) return target[key];
        if (key === 'save') return () => depth++;
        if (key === 'restore') return () => depth--;
        return (...args) => calls.push([key, ...args]);
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    },
  );
  const view = { cx: 0, cz: 0, bpp: 1, width: 640, height: 480 };
  drawGrid(ctx, view, 2, { labelFg: '#123456' });
  const { xs, zs } = gridLayout(view);
  const labels = calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
  assert.deepEqual(labels, [...xs, ...zs].filter((l) => l.label).map((l) => l.label));
  assert.equal(depth, 0);
  assert.equal(ctx.fillStyle, '#123456');
});

test('los colores salen de las variables --grid-* del tema y lo que falte queda por defecto', () => {
  const vars = { '--grid-line': ' rgba(1, 2, 3, 0.4) ', '--grid-label-fg': '#121A16' };
  const style = { getPropertyValue: (name) => vars[name] ?? '' };
  assert.deepEqual(gridColorsFrom(style), { line: 'rgba(1, 2, 3, 0.4)', labelFg: '#121A16' });
  assert.deepEqual(gridColorsFrom(null), {});
});
