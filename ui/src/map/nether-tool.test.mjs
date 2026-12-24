import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planNetherShortcut } from '../../../core/tools/nether.mjs';
import {
  matchPortals,
  netherCopyText,
  netherShapes,
  netherSummary,
  netherToolPlan,
  netherViewPoints,
  planShortcut,
  plannedPortals,
  portalMarkersToSave,
  portalName,
  portalSaveHint,
  portalsPartlySavedNotice,
  portalsSavedNotice,
} from './nether-tool.mjs';

// De la base (120, -120) a la granja (-240, 410): en el Nether de (15, -15) a (-30, 51).
const from = { x: 120, z: -120 };
const to = { x: -240, z: 410 };

test('los cuatro portales del viaje y dónde va cada uno', () => {
  const planned = plannedPortals(planNetherShortcut(from, to), from);
  assert.deepEqual(
    planned.map((p) => [p.role, p.dim, p.side, p.x, p.z]),
    [
      ['origin', 'overworld', 'from', 120, -120],
      ['entry', 'nether', 'from', 15, -15],
      ['exit', 'nether', 'to', -30, 51],
      ['arrival', 'overworld', 'to', -236, 412],
    ],
  );
});

test('un portal tuyo a 16 bloques o menos, en la misma dimensión, es ese portal del plan', () => {
  const planned = plannedPortals(planNetherShortcut(from, to), from);
  const known = [
    { id: 'n1', name: 'Portal de vuelta', dim: 'nether', x: 16, z: -14 },
    { id: 'o1', name: 'Llegada', dim: 'overworld', x: -230, z: 420 },
    { id: 'o2', name: 'Lejos', dim: 'overworld', x: 96, z: -150 },
    { id: 'n2', name: 'Otro lado', dim: 'overworld', x: 15, z: -15 },
  ];
  const m = matchPortals(planned, known);
  assert.equal(m.entry.id, 'n1');
  assert.equal(m.entry.distance, 1);
  assert.equal(m.arrival.id, 'o1');
  assert.equal(m.arrival.distance, 10);
  assert.equal(m.origin, undefined, 'a 38 bloques ya es otro portal');
  assert.equal(m.exit, undefined, 'la dimensión cuenta');
  assert.equal(matchPortals(planned, [{ id: 'x', dim: 'overworld', x: 120, z: -104 }]).origin.distance, 16, 'el borde cuenta');
  assert.equal(matchPortals(planned, [{ id: 'x', dim: 'overworld', x: 120, z: -103 }]).origin, undefined);
  assert.equal(matchPortals(planned, [{ id: 'x', x: 120, z: -120 }]).origin.id, 'x', 'sin dimensión es de la superficie');
});

test('el portal que ya es el de llegada no avisa; los demás portales cercanos sí', () => {
  const sameArrival = { id: 'a', name: 'Llegada', dim: 'overworld', x: -230, z: 420 };
  const otherNear = { id: 'b', name: 'Torre', dim: 'overworld', x: -150, z: 412 };
  const r = planShortcut(from, to, [sameArrival]);
  assert.deepEqual(r.plan.warnings, []);
  assert.equal(r.matches.arrival.id, 'a');
  const both = planShortcut(from, to, [sameArrival, otherNear]);
  assert.deepEqual(both.plan.warnings, ['portal-near-arrival']);
  assert.deepEqual(both.plan.nearbyPortals.arrival.map((p) => p.id), ['b']);
  // Sin portales cerca, igual que planNetherShortcut.
  assert.deepEqual(planShortcut(from, to).plan, planNetherShortcut(from, to));
});

test('los portales de este viaje no avisan entre ellos, aunque queden cerca', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 800, z: 0 }; // en el Nether, de (0, 0) a (100, 0): a menos de 128 bloques
  const entry = { id: 'e', dim: 'nether', x: 2, z: 1 };
  const exit = { id: 'x', dim: 'nether', x: 101, z: 3 };
  const r = planShortcut(a, b, [entry, exit]);
  assert.equal(r.matches.entry.id, 'e');
  assert.equal(r.matches.exit.id, 'x');
  assert.deepEqual(r.plan.warnings, []);
  // Un portal que no es de este viaje sí avisa.
  const other = { id: 'o', dim: 'nether', x: 60, z: 0 };
  assert.deepEqual(planShortcut(a, b, [entry, exit, other]).plan.nearbyPortals.netherTarget.map((p) => p.id), ['o']);
});

test('en un viaje muy corto, tu portal de salida avisa mientras no tengas el de llegada', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 100, z: 0 };
  const origin = { id: 's', dim: 'overworld', x: 0, z: 0 };
  const r = planShortcut(a, b, [origin]);
  assert.deepEqual(r.plan.nearbyPortals.arrival.map((p) => p.id), ['s'], 'el juego puede mandarte de vuelta a ese');
  const arrival = { id: 'l', dim: 'overworld', x: 100, z: 4 };
  assert.deepEqual(planShortcut(a, b, [origin, arrival]).plan.warnings, []);
});

test('la herramienta sin los dos puntos no tiene plan', () => {
  assert.equal(netherToolPlan(null), null);
  assert.equal(netherToolPlan({ from, to: null }), null);
  assert.equal(netherToolPlan({ from, to }).plan.saved, 561);
});

test('nombres de los portales guardados', () => {
  assert.equal(portalName('from', { fromName: 'Base principal' }), 'Portal de Base principal');
  assert.equal(portalName('to', { toName: '  Granja de hierro ' }), 'Portal de Granja de hierro');
  assert.equal(portalName('from', { fromName: 'Portal al Nether' }), 'Portal al Nether');
  assert.equal(portalName('from', { fromName: 'Portail de la mine' }), 'Portail de la mine');
  assert.equal(portalName('from'), 'Portal de salida');
  assert.equal(portalName('to', { toName: '' }), 'Portal de llegada');
  assert.equal(portalName('to', { toName: 'x'.repeat(100) }).length, 100);
});

test('guardar portales: los que faltan, con categoría portal y sin Y', () => {
  const { planned, matches } = planShortcut(from, to, [{ id: 'n1', dim: 'nether', x: 16, z: -14 }]);
  const list = portalMarkersToSave(planned, matches, { fromName: 'Base principal', toName: 'Granja' });
  assert.deepEqual(list, [
    { dim: 'overworld', category: 'portal', name: 'Portal de Base principal', x: 120, y: null, z: -120 },
    { dim: 'nether', category: 'portal', name: 'Portal de Granja', x: -30, y: null, z: 51 },
    { dim: 'overworld', category: 'portal', name: 'Portal de Granja', x: -236, y: null, z: 412 },
  ]);
  // Lo guardado ya no se vuelve a guardar.
  const again = planShortcut(from, to, list.map((m, i) => ({ ...m, id: `m${i}` })).concat({ id: 'n1', dim: 'nether', x: 16, z: -14 }));
  assert.deepEqual(portalMarkersToSave(again.planned, again.matches), []);
  // Ninguno de los cuatro avisa: son los de este viaje.
  assert.deepEqual(again.plan.warnings, []);
});

test('textos de guardar', () => {
  const mk = (dim) => ({ dim });
  assert.equal(portalSaveHint([]), 'Ya tienes los portales de este viaje en tus marcadores.');
  assert.equal(portalSaveHint([mk('nether')]), 'Se guarda 1 marcador: 1 en el Nether.');
  assert.equal(portalSaveHint([mk('overworld'), mk('overworld')]), 'Se guardan 2 marcadores: 2 en la superficie.');
  assert.equal(portalSaveHint([mk('overworld'), mk('nether'), mk('overworld')]), 'Se guardan 3 marcadores: 2 en la superficie y 1 en el Nether.');
  assert.equal(portalsSavedNotice(0), 'Ya tenías estos portales en tus marcadores');
  assert.equal(portalsSavedNotice(1), 'Se guardó 1 portal en tus marcadores');
  assert.equal(portalsSavedNotice(4), 'Se guardaron 4 portales en tus marcadores');
  assert.equal(portalsPartlySavedNotice(1), 'Se guardó 1 portal en tus marcadores. Los demás no');
  assert.equal(portalsPartlySavedNotice(2), 'Se guardaron 2 portales en tus marcadores. Los demás no');
});

test('copiar coordenadas: cada portal en las dos dimensiones', () => {
  const { planned } = planShortcut(from, to);
  assert.equal(
    netherCopyText(planned),
    'Portal de salida: superficie X 120, Z -120 · Nether X 15, Z -15\nPortal de llegada: Nether X -30, Z 51 · superficie X -236, Z 412',
  );
});

test('lo que se dibuja en la superficie: ruta directa punteada, los dos puntos y por dónde sales', () => {
  const { plan } = planShortcut(from, to);
  const shapes = netherShapes({ from, to }, plan, 'overworld');
  assert.deepEqual(shapes.map((s) => [s.kind, s.id, s.variant]), [
    ['line', 'surface', 'surface'],
    ['point', 'from', 'portal'],
    ['point', 'to', 'target'],
    ['point', 'arrival', 'portal'],
  ]);
  assert.deepEqual(shapes[0].from, from);
  assert.deepEqual(shapes[0].to, to);
  assert.equal(shapes[0].label, '641\u00a0bloques');
  assert.deepEqual([shapes[3].x, shapes[3].z], [-236, 412]);
});

test('lo que se dibuja en el Nether: los dos portales y el camino, en bloques del Nether', () => {
  const { plan } = planShortcut(from, to);
  const shapes = netherShapes({ from, to }, plan, 'nether');
  assert.deepEqual(shapes.map((s) => [s.kind, s.id, s.variant]), [
    ['line', 'nether', 'nether'],
    ['point', 'entry', 'nether-portal'],
    ['point', 'exit', 'nether-portal'],
  ]);
  assert.deepEqual(shapes[0].from, { x: 15, z: -15 });
  assert.deepEqual(shapes[0].to, { x: -30, z: 51 });
  assert.equal(shapes[0].label, '80\u00a0bloques');
  assert.deepEqual(netherShapes({ from, to }, plan, 'end'), []);
});

test('con un solo punto se dibuja solo ese, en las dos vistas', () => {
  assert.deepEqual(netherShapes({ from, to: null }, null, 'overworld').map((s) => s.id), ['from']);
  assert.deepEqual(netherShapes({ from: null, to }, null, 'overworld').map((s) => s.id), ['to']);
  assert.deepEqual(netherShapes({ from: null, to }, null, 'nether').map((s) => [s.id, s.x, s.z]), [['exit', -30, 51]]);
  assert.deepEqual(netherShapes(null, null, 'overworld'), []);
});

test('los puntos que el mapa muestra al escribirlos, en bloques de la vista', () => {
  assert.deepEqual(netherViewPoints({ from, to }, 'overworld'), [from, to]);
  assert.deepEqual(netherViewPoints({ from, to }, 'nether'), [{ x: 15, z: -15 }, { x: -30, z: 51 }]);
  assert.deepEqual(netherViewPoints({ from: null, to }, 'overworld'), [to]);
  assert.deepEqual(netherViewPoints({ from, to }, 'end'), []);
  assert.deepEqual(netherViewPoints(null, 'overworld'), []);
});

test('resumen del panel de abajo', () => {
  const { plan } = planShortcut(from, to);
  assert.equal(netherSummary({ from, to, waiting: null }, plan), 'Atajo por el Nether: te ahorras 561\u00a0bloques');
  assert.equal(netherSummary({ waiting: 'from' }, null), 'Atajo por el Nether: toca o escribe la salida');
  assert.equal(netherSummary({ waiting: 'to' }, null), 'Atajo por el Nether: toca o escribe el destino');
  assert.equal(netherSummary({ waiting: null }, null), 'Atajo por el Nether: elige los dos puntos');
  const same = planShortcut(from, from).plan;
  assert.equal(netherSummary({ from, to: from }, same), 'Atajo por el Nether: 0\u00a0bloques por el Nether');
});

test('avisa cuáles de tus portales quedarían cruzados', () => {
  const base = { id: 'base', name: 'Base', dim: 'overworld', x: 0, y: 64, z: 0 };
  const nether = { id: 'n', name: 'N', dim: 'nether', x: 0, y: 64, z: 0 };
  const other = { id: 'o', name: 'Otro', dim: 'overworld', x: 40, y: 64, z: 0 };
  const goal = { x: 2000, z: 0 };
  assert.deepEqual(planShortcut(base, goal, [base, nether]).crossed, [], 'un par que conecta bien no se cruza');
  assert.deepEqual(planShortcut(other, goal, [base, nether, other]).crossed.map((p) => p.id), ['o']);
  assert.deepEqual(planShortcut({ x: 5000, z: 0 }, { x: 9000, z: 0 }, [base, nether, other]).crossed, [], 'ya estaba cruzado y no es de este viaje');
});
