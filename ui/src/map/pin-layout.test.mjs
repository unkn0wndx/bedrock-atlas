import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toItem } from './marks.mjs';
import {
  CANVAS_FROM,
  CANVAS_UNTIL,
  GROUP_MIN_BPP,
  GROUP_RADIUS_PX,
  bppToSplit,
  canvasMode,
  centerOfItems,
  groupName,
  groupSummary,
  groupingOrder,
  layoutPins,
  markerFace,
  markerTilts,
  nearestTo,
  nextInDirection,
  objectAt,
  pinName,
  worldPx,
} from './pin-layout.mjs';
import { groupSize, ringParts } from './pin-sprites.mjs';
import { STATUS_INFO } from './structure-types.mjs';

/** Números al azar que salen iguales en cada corrida. */
function randomFrom(seed) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TYPES = ['village', 'shipwreck', 'ruined_portal', 'ocean_ruin', 'trial_chambers'];

function randomItems(count, half, seed = 7) {
  const rnd = randomFrom(seed);
  const seen = new Set();
  const out = [];
  while (out.length < count) {
    const it = toItem(TYPES[Math.floor(rnd() * TYPES.length)], Math.round((rnd() - 0.5) * 2 * half), Math.round((rnd() - 0.5) * 2 * half), null);
    if (seen.has(it.key)) continue;
    seen.add(it.key);
    out.push(it);
  }
  return out;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const describe = (objects) => objects.map((o) => `${o.id}:${o.members.map((m) => m.key).sort().join('+')}`).sort();

// --- Agrupar ------------------------------------------------------------------------------

test('de cerca no hay grupos: cada estructura es un pin y las encimadas van en fila', () => {
  const items = [toItem('village', 100, 100, null), toItem('stronghold', 100, 104, null), toItem('igloo', 900, 100, null)];
  const objects = layoutPins(items, { bpp: GROUP_MIN_BPP });
  assert.deepEqual(objects.map((o) => o.kind), ['pin', 'pin', 'pin']);
  assert.deepEqual(objects.map((o) => o.id), items.map((it) => it.key), 'en el mismo orden en que se dibujan');
  assert.equal(objects[1].x - objects[0].x, 30);
  assert.equal(objects[2].x, worldPx(900, GROUP_MIN_BPP), 'la que no choca queda en su lugar');
});

test('de lejos, las que se encimarían quedan en un grupo y la que cabe sigue como pin', () => {
  const items = [toItem('village', 0, 0, null), toItem('shipwreck', 80, 40, null), toItem('igloo', 2000, 0, null)];
  const objects = layoutPins(items, { bpp: 8 });
  assert.equal(objects.length, 2);
  const group = objects.find((o) => o.kind === 'group');
  assert.equal(group.members.length, 2);
  assert.equal(objects.find((o) => o.kind === 'pin').id, 'igloo|2000|0');
});

test('ninguna estructura se pierde ni se repite, y nada dibujado se encima', () => {
  const items = randomItems(1500, 6000);
  for (const bpp of [2.5, 4, 8, 16, 32]) {
    const objects = layoutPins(items, { bpp });
    const keys = objects.flatMap((o) => o.members.map((m) => m.key));
    assert.equal(keys.length, items.length, `bpp ${bpp}`);
    assert.equal(new Set(keys).size, items.length);
    for (let i = 0; i < objects.length; i++) {
      for (let j = i + 1; j < objects.length; j++) assert.ok(dist(objects[i], objects[j]) >= GROUP_RADIUS_PX);
    }
  }
});

test('un grupo se dibuja en el lugar real de una de sus estructuras', () => {
  const bpp = 8;
  for (const o of layoutPins(randomItems(600, 4000), { bpp })) {
    assert.ok(o.members.includes(o.item));
    assert.equal(o.x, worldPx(o.item.x, bpp));
    assert.equal(o.y, worldPx(o.item.z, bpp));
    for (const m of o.members) assert.ok(dist({ x: worldPx(m.x, bpp), y: worldPx(m.z, bpp) }, o) < GROUP_RADIUS_PX);
  }
});

test('los grupos no dependen del orden en que llegan las estructuras', () => {
  const items = randomItems(500, 4000);
  const expected = describe(layoutPins(items, { bpp: 8 }));
  assert.deepEqual(describe(layoutPins([...items].reverse(), { bpp: 8 })), expected);
  assert.deepEqual(describe(layoutPins(items, { bpp: 8, ordered: groupingOrder(items) })), expected);
});

test('al cargar más mapa, los grupos lejos de lo nuevo no cambian', () => {
  const items = randomItems(900, 5000);
  const before = layoutPins(items.filter((it) => it.x < 3000), { bpp: 8 });
  const after = new Set(describe(layoutPins(items, { bpp: 8 })));
  const middle = describe(before.filter((o) => o.item.x < 1000));
  const same = middle.filter((d) => after.has(d)).length;
  assert.ok(middle.length > 100);
  assert.equal(same, middle.length);
});

test('la elegida siempre se ve sola y en su lugar, y lo de junto no queda detrás', () => {
  const items = [toItem('village', 0, 0, null), toItem('shipwreck', 40, 0, null), toItem('igloo', 0, 40, null)];
  const objects = layoutPins(items, { bpp: 8, selectedKey: 'shipwreck|40|0' });
  const selected = objects.at(-1);
  assert.equal(selected.id, 'shipwreck|40|0');
  assert.equal(selected.kind, 'pin');
  assert.equal(selected.x, worldPx(40, 8));
  const others = objects.slice(0, -1);
  assert.deepEqual(others.flatMap((o) => o.members.map((m) => m.key)).sort(), ['igloo|0|40', 'village|0|0']);
  for (const o of others) assert.ok(dist(o, selected) >= 32, `${o.id} a ${dist(o, selected)} px`);
});

test('un marcador del usuario no deja una estructura escondida detrás', () => {
  const items = [toItem('village', 0, 0, null)];
  const bpp = 8;
  const marker = { x: 0, z: 40 };
  const [o] = layoutPins(items, { bpp, markers: [marker] });
  const dx = Math.abs(o.x - worldPx(marker.x, bpp));
  const dy = o.y - worldPx(marker.z, bpp);
  assert.ok(dx >= 21 || dy >= 17, `sigue detrás: ${dx}, ${dy}`);
  assert.ok(dist(o, { x: worldPx(0, bpp), y: worldPx(0, bpp) }) <= 24, 'se mueve lo justo');
  assert.equal(layoutPins(items, { bpp, markers: [{ x: 900, z: 0 }] })[0].x, worldPx(0, bpp), 'un marcador lejos no mueve nada');
});

test('las huérfanas y las movidas también se agrupan, sin perder sus datos', () => {
  const moved = { dim: 'overworld', type: 'village', predX: 0, predZ: 0, status: 'moved', realX: 50, realY: 64, realZ: 10, note: null, genVersion: '1.21.60' };
  const items = [toItem('village', 0, 0, moved), toItem('igloo', 60, 0, { ...moved, type: 'igloo', status: 'found', realX: null, realZ: null }, true)];
  const [group] = layoutPins(items, { bpp: 8 });
  assert.equal(group.kind, 'group');
  assert.equal(group.members.find((m) => m.type === 'village').x, 50, 'cuenta en su lugar corregido');
  assert.ok(group.members.some((m) => m.orphan));
  assert.match(groupName(group), /1 marca huérfana/);
});

test('acercar un grupo lo separa de verdad', () => {
  const items = randomItems(1500, 6000);
  const ordered = groupingOrder(items);
  const groups = layoutPins(items, { bpp: 16, ordered }).filter((o) => o.kind === 'group');
  assert.ok(groups.length > 50);
  for (const g of groups.slice(0, 60)) {
    const bpp = bppToSplit(ordered, g.members, 16);
    assert.ok(bpp < 16);
    const keys = new Set(g.members.map((m) => m.key));
    const still = layoutPins(items, { bpp, ordered }).filter((o) => o.kind === 'group' && o.members.some((m) => keys.has(m.key)));
    assert.deepEqual(still, []);
  }
  const together = [toItem('village', 0, 0, null), toItem('stronghold', 0, 0, null)];
  assert.equal(bppToSplit(groupingOrder(together), together, 32), GROUP_MIN_BPP, 'en el mismo lugar: hasta donde van en fila');
});

test('centerOfItems es el centro del área que ocupan', () => {
  assert.deepEqual(centerOfItems([toItem('village', -10, 0, null), toItem('igloo', 30, 80, null), toItem('igloo', 0, 10, null)]), { x: 10, z: 40 });
});

// --- Marcadores del usuario ---------------------------------------------------------------

/** Centro de la cara de cada marcador, en pixeles del mundo. */
function faces(markers, bpp) {
  const tilts = markerTilts(markers, bpp);
  return markers.map((m) => {
    const f = markerFace(tilts.get(m) ?? 0);
    return { x: worldPx(m.x, bpp) + f.x, y: worldPx(m.z, bpp) + f.y };
  });
}

test('marcadores que se taparían se abren como abanico y se ven todos', () => {
  // Los tres del mundo de ejemplo que están juntos: base, almacén y portal.
  const markers = [{ x: 120, z: -120 }, { x: 140, z: -96 }, { x: 96, z: -150 }];
  const tilts = markerTilts(markers, 2);
  assert.deepEqual(markers.map((m) => tilts.get(m)), [0, 50, -50], 'el portal está a la izquierda y el almacén a la derecha');
  for (const bpp of [2, 4, 8, 32]) {
    const f = faces(markers, bpp);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(dist(f[i], f[j]) > 18, `bpp ${bpp}: ${dist(f[i], f[j])}`);
  }
});

test('un marcador que no choca con otro sigue derecho', () => {
  const markers = [{ x: 0, z: 0 }, { x: 400, z: 0 }];
  assert.equal(markerTilts(markers, 2).size, 0);
  assert.equal(markerTilts(markers, 32).size, 2, 'de lejos sí chocan');
  assert.equal(markerTilts([], 2).size, 0);
});

test('muchos marcadores en el mismo lugar caben en medio círculo, cada uno en su ángulo', () => {
  const markers = Array.from({ length: 9 }, (_, i) => ({ x: i, z: 0 }));
  const tilts = markerTilts(markers, 8);
  const angles = markers.map((m) => tilts.get(m));
  assert.equal(Math.min(...angles), -90);
  assert.equal(Math.max(...angles), 90);
  assert.equal(new Set(angles).size, 9);
});

test('una estructura no queda detrás de un marcador inclinado', () => {
  const bpp = 8;
  const markers = [{ x: 0, z: 0 }, { x: 8, z: 0 }];
  const spots = faces(markers, bpp);
  for (const [x, z] of [[-140, -120], [150, -110], [0, -40], [60, 10]]) {
    const [o] = layoutPins([toItem('village', x, z, null)], { bpp, markers });
    for (const f of spots) assert.ok(dist(o, f) >= 21.9, `${x}, ${z}: a ${dist(o, f)} px de una cara`);
  }
});

// --- Qué hay bajo el cursor -------------------------------------------------------------

test('objectAt: el de centro más cercano entre los que tienen el cursor dentro de su cuadro', () => {
  const a = { id: 'a', x: 100, y: 100 };
  const b = { id: 'b', x: 130, y: 100 };
  assert.equal(objectAt([a, b], 100, 100), a);
  assert.equal(objectAt([a, b], 114, 100), a);
  assert.equal(objectAt([a, b], 116, 100), b);
  assert.equal(objectAt([a, b], 79, 121), a, 'la esquina del cuadro de 44 px también cuenta');
  assert.equal(objectAt([a, b], 77, 100), null);
  assert.equal(objectAt([a, b], 100, 123), null);
  assert.equal(objectAt([], 0, 0), null);
});

test('objectAt da lo mismo que buscar en todos, en puntos al azar', () => {
  const objects = layoutPins(randomItems(800, 4000), { bpp: 8 });
  const rnd = randomFrom(3);
  let hits = 0;
  for (let i = 0; i < 500; i++) {
    const x = (rnd() - 0.5) * 1000;
    const y = (rnd() - 0.5) * 1000;
    const inside = objects.filter((o) => Math.abs(o.x - x) <= 22 && Math.abs(o.y - y) <= 22).sort((p, q) => dist(p, { x, y }) - dist(q, { x, y }));
    assert.equal(objectAt(objects, x, y), inside[0] ?? null);
    if (inside.length) hits++;
  }
  assert.ok(hits > 100);
});

test('canvasMode no cambia a cada rato cuando el número anda por el límite', () => {
  assert.equal(canvasMode(CANVAS_FROM, false), false);
  assert.equal(canvasMode(CANVAS_FROM + 1, false), true);
  assert.equal(canvasMode(CANVAS_FROM, true), true);
  assert.equal(canvasMode(CANVAS_UNTIL + 1, true), true);
  assert.equal(canvasMode(CANVAS_UNTIL, true), false);
});

// --- Teclado y nombres --------------------------------------------------------------------

test('las flechas pasan al ícono más cercano hacia ese lado', () => {
  const list = [
    { id: 'centro', x: 0, y: 0 },
    { id: 'derecha', x: 100, y: 10 },
    { id: 'diagonal', x: 80, y: 70 },
    { id: 'abajo', x: 5, y: 120 },
    { id: 'arriba', x: 0, y: -300 },
  ];
  assert.equal(nextInDirection(list, 'centro', 'ArrowRight').id, 'derecha');
  assert.equal(nextInDirection(list, 'centro', 'ArrowDown').id, 'abajo');
  assert.equal(nextInDirection(list, 'centro', 'ArrowUp').id, 'arriba');
  assert.equal(nextInDirection(list, 'centro', 'ArrowLeft'), null);
  assert.equal(nextInDirection(list, 'centro', 'Enter'), null);
  assert.equal(nextInDirection(list, 'otro', 'ArrowUp'), null);
  assert.equal(nearestTo(list, 90, 0).id, 'derecha');
  assert.equal(nearestTo([], 0, 0), null);
});

test('dos íconos en el mismo punto se pueden recorrer los dos', () => {
  const list = [{ id: 'a', x: 10, y: 10 }, { id: 'b', x: 10, y: 10 }, { id: 'c', x: 60, y: 10 }];
  assert.equal(nextInDirection(list, 'a', 'ArrowRight').id, 'b');
  assert.equal(nextInDirection(list, 'b', 'ArrowRight').id, 'c');
  assert.equal(nextInDirection(list, 'b', 'ArrowLeft').id, 'a');
});

test('con las flechas se llega a todos los íconos, desde cualquiera', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const list = layoutPins(randomItems(150, 1000 + seed * 150, seed), { bpp: seed % 2 ? 8 : 4 });
    const links = new Map(list.map((o) => [o.id, ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map((key) => nextInDirection(list, o.id, key)?.id).filter(Boolean)]));
    const back = new Map(list.map((o) => [o.id, []]));
    for (const [from, to] of links) for (const id of to) back.get(id).push(from);
    // Si desde el primero se llega a todos, y desde todos al primero, se puede ir de cualquiera a cualquiera.
    for (const graph of [links, back]) {
      const seen = new Set([list[0].id]);
      const pending = [list[0].id];
      while (pending.length) {
        for (const id of graph.get(pending.pop())) {
          if (seen.has(id)) continue;
          seen.add(id);
          pending.push(id);
        }
      }
      assert.equal(seen.size, list.length, `mapa ${seed}`);
    }
  }
});

test('el nombre de cada ícono dice dónde está: dos portales no se llaman igual', () => {
  assert.equal(pinName(toItem('ruined_portal', 136, -264, null)), 'Portal en ruinas, X 136, Z -264, Sin revisar');
  assert.notEqual(pinName(toItem('ruined_portal', 136, -264, null)), pinName(toItem('ruined_portal', 8, 40, null)));
  assert.match(pinName(toItem('village', 0, 0, null, true)), /marca huérfana$/);
});

test('el resumen de un grupo dice qué tiene, de lo que más a lo que menos', () => {
  const of = (...types) => types.map((t, i) => toItem(t, i * 16, 0, null));
  assert.equal(groupSummary(of('shipwreck', 'village', 'village')), 'Aldea (2), Naufragio');
  assert.equal(groupSummary(of('village', 'village', 'village', 'shipwreck', 'igloo', 'ruined_portal', 'ocean_ruin')), 'Aldea (3), Iglú, Naufragio y 2 más');
});

test('el aro del grupo reparte los estados en el orden de la leyenda', () => {
  const parts = ringParts([{ status: 'completed' }, { status: 'unchecked' }, { status: 'completed' }, { status: 'found' }]);
  assert.deepEqual(parts, [
    { status: 'unchecked', from: 0, to: 0.25 },
    { status: 'found', from: 0.25, to: 0.5 },
    { status: 'completed', from: 0.5, to: 1 },
  ]);
  assert.ok(groupSize(2) < groupSize(10) && groupSize(10) < groupSize(100));
});

test('el aro del grupo usa los mismos colores de estado que los pines', () => {
  const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  const pins = readFileSync(new URL('./pins.css', import.meta.url), 'utf8');
  for (const { key } of STATUS_INFO()) {
    const pin = new RegExp(`\\[data-status='${key}'\\][^}]*--st-ring:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)?.[1];
    const ring = new RegExp(`--ring-${key}:\\s*(#[0-9a-f]{6})`, 'i').exec(pins)?.[1];
    assert.ok(pin && ring, key);
    assert.equal(ring.toLowerCase(), pin.toLowerCase(), key);
  }
});

test('el nombre dice si la ciudad tiene barco, menos si marcaste que no existe', () => {
  const city = { ...toItem('end_city', 0, 0, null), ship: true };
  assert.match(pinName(city), /con barco/);
  assert.doesNotMatch(pinName({ ...city, status: 'missing' }), /con barco/);
});
