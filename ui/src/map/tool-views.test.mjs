import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_TOOLS, setNetherPoint, startTool, typePoint } from './map-tools.mjs';
import { TOOL_VIEWS } from './tool-views.mjs';

/** Un mundo sin nada guardado (ctx en tool-views.mjs). */
const EMPTY = { world: { seed: '4242', genVersion: '1.21.60' }, dim: 'overworld', portals: [], worldMarkers: [], marks: new Map(), orphanKeys: new Set(), search: null };

test('cada herramienta tiene su resumen y funciona recién abierta, sin puntos', () => {
  assert.deepEqual(Object.keys(TOOL_VIEWS).sort(), MAP_TOOLS().map((t) => t.id).sort());
  for (const { id, dims } of MAP_TOOLS()) {
    const view = TOOL_VIEWS[id];
    const tool = startTool(id);
    const result = view.result?.(tool, EMPTY) ?? null;
    assert.equal(result, null, id);
    for (const dim of dims) {
      assert.ok(view.summary(tool, result, dim).length > 0, id);
      assert.ok((view.shapes?.(tool, result, dim) ?? []).length === 0, id);
    }
    assert.equal(view.focus?.(tool, result, 'overworld') ?? null, null, id);
    assert.equal(view.search?.request(tool, EMPTY) ?? null, null, id);
  }
});

test('el atajo: resultado, figuras y lo que se muestra al escribir', () => {
  const tool = setNetherPoint(setNetherPoint(startTool('nether'), 'from', { x: 0, z: 0 }), 'to', { x: 800, z: 0 });
  const r = TOOL_VIEWS.nether.result(tool, { portals: [] });
  assert.equal(r.plan.netherDistance, 100);
  assert.ok(TOOL_VIEWS.nether.shapes(tool, r, 'nether').length > 0);
  assert.deepEqual(TOOL_VIEWS.nether.viewPoints(tool, 'nether'), [{ x: 0, z: 0 }, { x: 100, z: 0 }]);
  assert.match(TOOL_VIEWS.nether.summary(tool, r, 'overworld'), /te ahorras 700/);
});

test('los slimes: el chunk queda al centro sin perder de vista el punto de partida', () => {
  const tool = typePoint(startTool('slime'), 'origin', { x: 0, z: 0 });
  const r = TOOL_VIEWS.slime.result(tool, {});
  const f = TOOL_VIEWS.slime.focus(tool, r);
  const mid = (k) => (Math.min(...f.points.map((p) => p[k])) + Math.max(...f.points.map((p) => p[k]))) / 2;
  assert.ok(Math.abs(mid('x') - r.center.x) <= 1 && Math.abs(mid('z') - r.center.z) <= 1);
  assert.ok(f.points.some((p) => p.x === 0 && p.z === 0));
  assert.notEqual(f.key, TOOL_VIEWS.slime.focus(...((t) => [t, TOOL_VIEWS.slime.result(t, {})])(typePoint(tool, 'origin', { x: 900, z: 900 }))).key);
  assert.equal(TOOL_VIEWS.slime.shapes(tool, r, 'nether'), null);
});
