import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_WORLDS, cleanView, parseViews, rememberViews, seenView } from './view-memory.mjs';

const view = (cx, cz, bpp = 2) => ({ cx, cz, bpp });

test('lo que se guarda de un mundo se lee igual: dimensión, centro y acercamiento', () => {
  const all = rememberViews({}, 'a', { dim: 'nether', views: { overworld: view(100.5, -20), nether: view(12.5, -2.5, 0.5) } }, 1000);
  const back = parseViews(JSON.stringify(all));
  assert.deepEqual(back, all);
  assert.equal(back.a.dim, 'nether');
  assert.deepEqual(back.a.views.nether, view(12.5, -2.5, 0.5));
  assert.deepEqual(back.a.views.overworld, view(100.5, -20));
});

test('cada mundo se recuerda por separado', () => {
  let all = rememberViews({}, 'a', { dim: 'overworld', views: { overworld: view(1, 1) } }, 1);
  all = rememberViews(all, 'b', { dim: 'end', views: { end: view(900, 0) } }, 2);
  all = rememberViews(all, 'a', { dim: 'overworld', views: { overworld: view(5, 5) } }, 3);
  assert.equal(all.a.views.overworld.cx, 5);
  assert.equal(all.b.dim, 'end');
});

test('se olvidan los mundos que llevan más tiempo sin abrirse', () => {
  let all = {};
  for (let i = 0; i <= MAX_WORLDS; i++) all = rememberViews(all, `m${i}`, { dim: 'overworld', views: { overworld: view(i, 0) } }, i + 1);
  assert.equal(Object.keys(all).length, MAX_WORLDS);
  assert.equal(all.m0, undefined);
  assert.ok(all[`m${MAX_WORLDS}`]);
});

test('lo dañado se ignora y no impide abrir el mapa', () => {
  assert.deepEqual(parseViews(null), {});
  assert.deepEqual(parseViews('no es json'), {});
  assert.deepEqual(parseViews('[1]'), {});
  const text = JSON.stringify({
    ok: { dim: 'overworld', views: { overworld: view(1, 2) }, at: 5 },
    sinVista: { dim: 'nether', views: { overworld: view(1, 2) } },
    otraDim: { dim: 'luna', views: { luna: view(1, 2) } },
    lejos: { dim: 'overworld', views: { overworld: view(1e12, 0) } },
    nada: null,
  });
  assert.deepEqual(Object.keys(parseViews(text)), ['ok']);
  assert.deepEqual(rememberViews({}, 'x', { dim: 'overworld', views: {} }, 1), {});
  assert.equal(cleanView({ cx: 0, cz: 0, bpp: 0 }), null);
  assert.equal(cleanView({ cx: 0, cz: 0, bpp: 9999 }).bpp, 128, 'el acercamiento queda dentro de lo que se puede');
});

test('se recuerda que un mundo ya se vio con su mapa real, y lo guardado antes no lo trae', () => {
  const place = { dim: 'overworld', views: { overworld: { cx: 1, cz: 2, bpp: 2 } } };
  const read = (all) => parseViews(JSON.stringify(all)).w;
  assert.equal(read(rememberViews({}, 'w', { ...place, sawReal: true }, 5)).sawReal, true);
  assert.equal('sawReal' in read(rememberViews({}, 'w', place, 5)), false);
  assert.equal('sawReal' in read({ w: { ...place, at: 5, sawReal: 'sí' } }), false);
});

test('Inicio usa el centro de lo que se veía; el mapa vuelve a quedar igual', () => {
  const all = rememberViews({}, 'a', { dim: 'overworld', views: { overworld: { ...view(10, 500), seenCz: 140.04 } } }, 1);
  const saved = parseViews(JSON.stringify(all)).a.views.overworld;
  assert.deepEqual(saved, { ...view(10, 500), seenCz: 140 });
  assert.deepEqual(seenView(saved), view(10, 140));
  assert.deepEqual(seenView(view(10, 500)), view(10, 500), 'sin panel, o guardada antes de que existiera');
  assert.deepEqual(cleanView({ ...view(10, 500), seenCz: 500 }), view(10, 500));
  assert.deepEqual(cleanView({ ...view(10, 500), seenCz: 'x' }), view(10, 500));
});
