import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLD_FILE_FORMAT } from '../api/contract.mjs';
import {
  buildWorldFile,
  decodeBase64,
  deriveMarkerId,
  encodeBase64,
  importedWorldName,
  parseWorldFile,
  planImport,
  serializeWorldFile,
  withWorldFileExtension,
  worldFileCounts,
} from './atlas-file.mjs';

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 7);
const T1 = '2026-12-20T10:00:00.000Z';
const T2 = '2026-12-21T10:00:00.000Z';

const world = { name: 'Mundo de prueba', seed: '-899768065723880815', platform: 'pc', gameVersion: '1.21.132', genVersion: '1.21.60', isCustomMap: false };
const mark = (extra = {}) => ({
  dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found',
  realX: null, realY: null, realZ: null, note: null, added: false, genVersion: '1.21.60', updatedAt: T1, ...extra,
});
const marker = (extra = {}) => ({
  id: 'marker-1', dim: 'overworld', category: 'base', name: 'Casa', x: 10, y: 64, z: 20,
  color: null, icon: null, note: null, contents: null, createdAt: T1, updatedAt: T1, ...extra,
});
const snapshot = (extra = {}) => ({ dim: 'overworld', genVersion: '1.21.60', x0: -256, z0: -256, x1: 256, z1: 256, scale: 2, createdAt: T1, png: PNG, ...extra });

function sampleFile(extra = {}) {
  return buildWorldFile({
    appVersion: '0.1.0',
    exportedAt: T2,
    world,
    marks: [mark(), mark({ dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'found', realX: 8, realZ: 24, note: 'Con blazes' })],
    markers: [marker(), marker({ id: 'marker-2', category: 'storage', name: 'Bodega', y: null, contents: 'Diamantes' })],
    snapshots: [snapshot()],
    ...extra,
  });
}

/** El archivo como JSON con un cambio aplicado, para probar la validación. */
function tampered(change) {
  const raw = JSON.parse(serializeWorldFile(sampleFile()));
  change(raw);
  return JSON.stringify(raw);
}

test('armar y volver a leer un archivo deja los mismos datos', () => {
  const built = sampleFile();
  assert.equal(built.format, 1); // lo lee cualquier versión de la app
  assert.equal(typeof built.snapshots[0].png, 'string');
  const text = serializeWorldFile(built);
  assert.ok(text.endsWith('\n'));

  const parsed = parseWorldFile(text);
  assert.deepEqual(parsed.world, world);
  assert.equal(parsed.exportedAt, T2);
  assert.deepEqual(parsed.app, { version: '0.1.0' });
  assert.deepEqual(parsed.marks[1], mark({ dim: 'nether', type: 'fortress', predX: 0, predZ: 16, status: 'found', realX: 8, realZ: 24, note: 'Con blazes' }));
  assert.deepEqual(parsed.markers.map((m) => m.id), ['marker-1', 'marker-2']);
  assert.ok(parsed.snapshots[0].png instanceof Uint8Array);
  assert.deepEqual([...parsed.snapshots[0].png], [...PNG]);
  assert.deepEqual(worldFileCounts(parsed), { marks: 2, markers: 2, snapshots: 1, photos: 0 });
  // Las que están sin revisar y sin nota viajan, pero no son anotaciones.
  const bare = parseWorldFile(tampered((f) => f.marks.push(mark({ predX: 999, status: 'unchecked', note: null }), mark({ predX: 998, status: 'unchecked', note: 'Volver' }))));
  assert.equal(bare.marks.length, 4);
  assert.equal(worldFileCounts(bare).marks, 3);
  // También se lee desde los bytes, con o sin BOM.
  const bytes = new TextEncoder().encode(`\uFEFF${text}`);
  assert.deepEqual(parseWorldFile(bytes).world, world);
});

test('las estructuras agregadas viajan, y un archivo de antes no las convierte en marcas sueltas', () => {
  const key = { type: 'dungeon', predX: 40, predZ: 41, status: 'unchecked' };
  const built = sampleFile({ marks: [mark(), mark({ ...key, added: true })] });
  assert.deepEqual(built.marks.map((m) => 'added' in m), [false, true], 'solo lo dice la que lo es');
  const parsed = parseWorldFile(serializeWorldFile(built));
  assert.deepEqual(parsed.marks.map((m) => m.added), [false, true]);
  assert.equal(worldFileCounts(parsed).marks, 2);
  assert.throws(() => parseWorldFile(tampered((f) => (f.marks[0].added = 'sí'))), /debe ser sí o no/);

  const target = { worldId: 'w1', markers: [], snapshots: [], markerOwner: () => null, newId: () => 'x' };
  const old = { ...sampleFile({ marks: [], markers: [], snapshots: [] }), marks: [mark({ ...key, status: 'found', updatedAt: T2 })], photos: [] };
  const plan = planImport(old, { ...target, marks: [{ dim: 'overworld', ...key, added: 1, updatedAt: T1 }] });
  assert.deepEqual(plan.marks.update.map((m) => [m.status, m.added]), [['found', true]]);
});

test('lo oculto viaja en un campo que las versiones de antes ignoran', () => {
  const built = sampleFile({ marks: [mark({ status: 'hidden' }), mark({ predX: 1 })], markers: [marker({ hidden: true }), marker({ id: 'marker-2', hidden: false })] });
  assert.deepEqual(built.marks.map((m) => [m.status, m.hidden]), [['unchecked', true], ['found', undefined]]);
  const parsed = parseWorldFile(serializeWorldFile(built));
  assert.deepEqual(parsed.marks.map((m) => [m.status, 'hidden' in m]), [['hidden', false], ['found', false]]);
  assert.deepEqual(parsed.markers.map((m) => m.hidden), [true, false]);

  const old = parseWorldFile(tampered((f) => f.markers.forEach((m) => delete m.hidden)));
  assert.equal('hidden' in old.markers[0], false);
  const plan = planImport({ ...old, markers: [{ ...old.markers[0], updatedAt: T2 }] }, {
    worldId: 'w1', marks: [], snapshots: [], markerOwner: () => null, newId: () => 'x', markers: [{ id: 'marker-1', updatedAt: T1, hidden: true }],
  });
  assert.equal(plan.markers.update[0].hidden, true, 'un archivo que no lo dice no lo vuelve a mostrar');
});

test('el área de un marcador va siempre que se sepa, y lo que no se entiende no tira el archivo', () => {
  const circle = { shape: 'circle', r: 128 };
  const polygon = { shape: 'polygon', points: [[-8, -8], [8, -8], [8, 8], [-8, 8]] };
  const built = sampleFile({ markers: [marker({ area: circle }), marker({ id: 'marker-2', area: polygon }), marker({ id: 'marker-3', area: null })] });
  assert.equal(built.format, 1);
  const parsed = parseWorldFile(serializeWorldFile(built));
  assert.deepEqual(parsed.markers.map((m) => m.area), [circle, polygon, null]);

  const target = (area) => ({ worldId: 'w1', marks: [], snapshots: [], markerOwner: () => null, newId: () => 'x', markers: [{ id: 'marker-1', updatedAt: T1, area }] });
  const merged = (area, here) => {
    const file = parseWorldFile(tampered((f) => (f.markers = [{ ...f.markers[0], area, updatedAt: T2 }])));
    return planImport(file, target(here)).markers.update[0];
  };
  assert.deepEqual(merged(undefined, circle).area, circle, 'una versión de antes no la quita');
  assert.deepEqual(merged({ shape: 'star' }, circle).area, circle, 'una forma que no se entiende tampoco');
  assert.deepEqual(merged(polygon, circle).area, polygon);
  assert.equal(merged(null, circle).area, null, 'quitarla sí');
  assert.equal('area' in merged(undefined, undefined), false, 'nadie la sabe');

  // El mismo archivo otra vez, después de actualizar la app: aquí el marcador llegó sin su área.
  const again = (area, here, updatedAt = T1) => planImport(parseWorldFile(tampered((f) => (f.markers = [{ ...f.markers[0], area, updatedAt }]))), target(here)).markers;
  assert.deepEqual([again(circle).areas, again(circle).update], [[{ id: 'marker-1', area: circle }], []]);
  assert.deepEqual([again(circle, null).areas, again(circle, polygon).areas, again(null).areas, again(undefined).areas], [[], [], [], []], 'si aquí ya se sabe, o el archivo no trae una, no cambia');
});

test('el archivo solo lleva los campos del formato', () => {
  const built = buildWorldFile({
    appVersion: '0.1.0',
    exportedAt: T2,
    world: { ...world, id: 'w1', sourceFolder: 'C:\\Juegos\\mundo', stats: {} },
    marks: [],
    markers: [{ ...marker(), worldId: 'w1' }],
    snapshots: [{ ...snapshot(), id: 's1', worldId: 'w1' }],
  });
  assert.deepEqual(Object.keys(built.world), ['name', 'seed', 'platform', 'gameVersion', 'genVersion', 'isCustomMap']);
  assert.equal('worldId' in built.markers[0], false);
  assert.equal('id' in built.snapshots[0], false);
  assert.ok(!serializeWorldFile(built).includes('Juegos'));
});

test('rechaza lo que no es un archivo de Bedrock Atlas', () => {
  assert.throws(() => parseWorldFile('esto no es json'), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile('{"format": 1, "world": '), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile('[]'), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile('{"name": "otra cosa"}'), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile(tampered((f) => (f.format = '1'))), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile(tampered((f) => (f.format = 0))), /no es de Bedrock Atlas/);
  assert.throws(() => parseWorldFile(Uint8Array.of(0xff, 0xfe, 0x00, 0x7b)), /no es de Bedrock Atlas/);
});

test('un formato más nuevo pide actualizar la app', () => {
  assert.throws(() => parseWorldFile(tampered((f) => (f.format = WORLD_FILE_FORMAT + 1))), /versión más nueva de la app \(formato 3\)/);
});

test('la seed debe ser un entero de 64 bits escrito como texto', () => {
  for (const seed of ['abc', '', 4242, '9223372036854775808', '-9223372036854775809', '0042', '1e5', ' 42']) {
    assert.throws(() => parseWorldFile(tampered((f) => (f.world.seed = seed))), /semilla/, String(seed));
  }
  for (const seed of ['9223372036854775807', '-9223372036854775808', '0', '-1']) {
    assert.equal(parseWorldFile(tampered((f) => (f.world.seed = seed))).world.seed, seed);
  }
});

test('estados, dimensiones y categorías deben ser de la lista del contrato', () => {
  assert.throws(() => parseWorldFile(tampered((f) => (f.marks[0].status = 'perdida'))), /El archivo tiene un error en la marca 1 \(village\)\. Estado: "perdida" no es una opción válida/);
  assert.throws(() => parseWorldFile(tampered((f) => (f.marks[1].dim = 'aether'))), /marca 2 .*dimensión/i);
  assert.throws(() => parseWorldFile(tampered((f) => (f.markers[1].category = 'tesoro'))), /marcador 2 \(«Bodega»\).*categoría/i);
  assert.throws(() => parseWorldFile(tampered((f) => (f.snapshots[0].dim = 'cielo'))), /foto 1.*dimensión/i);
  assert.throws(() => parseWorldFile(tampered((f) => (f.world.platform = 'atari'))), /mundo.*plataforma/i);
});

test('revisa cada marca, marcador y foto', () => {
  const cases = [
    [(f) => (f.marks[0].predX = 1.5), /X predicha/],
    [(f) => (f.marks[1].status = 'perdida'), /Estado/],
    [(f) => (f.marks[0].updatedAt = 'ayer'), /fecha ISO/],
    [(f) => (f.marks[0].updatedAt = 'December 17, 1995 03:24:00'), /fecha ISO/],
    [(f) => (f.marks[0].updatedAt = '9999-12-31T23:59:59.999Z'), /fecha no es posible/],
    [(f) => (f.marks[0].updatedAt = '0000-01-01T00:00:00+12:00'), /fecha no es posible/],
    [(f) => (f.marks[0].genVersion = ''), /generación/],
    [(f) => f.marks.push(f.marks[0]), /dos marcas de la misma estructura/],
    [(f) => (f.markers[0].name = '   '), /Nombre del marcador: falta/],
    [(f) => (f.markers[0] = 'cofre'), /en el marcador 1\. Faltan los datos/],
    [(f) => (f.markers[0].id = '../otro'), /id del marcador/],
    [(f) => (f.markers[1].id = 'marker-1'), /dos marcadores con el mismo id/],
    [(f) => (f.markers[0].x = '10'), /X: debe ser un número entero/],
    [(f) => (f.snapshots[0].png = 'no es base64!'), /imagen de la foto está dañada/],
    [(f) => (f.snapshots[0].png = encodeBase64(Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9))), /PNG/],
    [(f) => (f.snapshots[0].scale = 0), /escala/],
    [(f) => delete f.markers, /falta la lista "markers"/],
    [(f) => (f.marks = {}), /falta la lista "marks"/],
    [(f) => (f.exportedAt = null), /Fecha de exportación/],
    [(f) => (f.world.name = ''), /Nombre del mundo: falta/],
    [(f) => (f.world.genVersion = null), /generación/],
  ];
  for (const [change, error] of cases) assert.throws(() => parseWorldFile(tampered(change)), error, change.toString());
});

test('una "movida" de una versión de antes queda encontrada, con sus coordenadas o sin ellas', () => {
  const read = (change) => parseWorldFile(tampered((f) => Object.assign(f.marks[1], { status: 'moved' }, change))).marks[1];
  assert.deepEqual([read().status, read().realX, read().realZ, read().note], ['found', 8, 24, 'Con blazes']);
  assert.deepEqual([read({ realX: null }).status, read({ realX: null }).realX], ['found', null]);
});

test('normaliza las fechas e ignora los campos que no conoce', () => {
  const parsed = parseWorldFile(
    tampered((f) => {
      f.marks[0].updatedAt = '2026-12-20T04:00:00-06:00';
      f.extra = { algo: 1 };
      f.world.color = 'verde';
    }),
  );
  assert.equal(parsed.marks[0].updatedAt, T1);
  assert.equal('extra' in parsed, false);
  assert.equal('color' in parsed.world, false);
});

test('base64 ida y vuelta, y rechaza lo que no es base64', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
    const text = encodeBase64(bytes);
    assert.equal(text, Buffer.from(bytes).toString('base64'));
    assert.deepEqual([...decodeBase64(text)], [...bytes]);
  }
  for (const bad of ['abc', 'ab=c', '=abc', 'a===', 'ab c', 'abcd\n', 'ñañá', 42]) assert.equal(decodeBase64(bad), null, String(bad));
});

test('agrega la extensión solo si falta', () => {
  assert.equal(withWorldFileExtension('C:\\x\\Mundo - 2026-12-22'), 'C:\\x\\Mundo - 2026-12-22.atlas.json');
  assert.equal(withWorldFileExtension('C:\\x\\mundo.atlas.json'), 'C:\\x\\mundo.atlas.json');
  assert.equal(withWorldFileExtension('C:\\x\\mundo.ATLAS.JSON'), 'C:\\x\\mundo.ATLAS.JSON');
  assert.equal(withWorldFileExtension('C:\\x\\mundo.json'), 'C:\\x\\mundo.json');
  assert.equal(withWorldFileExtension('C:\\x\\mundo.v2'), 'C:\\x\\mundo.v2.atlas.json');
});

test('el nombre de un mundo importado no repite uno existente', () => {
  assert.equal(importedWorldName('Isla', ['Mundo']), 'Isla');
  assert.equal(importedWorldName('Isla', ['isla ']), 'Isla (importado)');
  assert.equal(importedWorldName('Isla', ['Isla', 'Isla (importado)']), 'Isla (importado 2)');
  // Un mundo que ya era importado no junta dos "(importado)".
  assert.equal(importedWorldName('Isla (importado)', ['Isla', 'Isla (importado)']), 'Isla (importado 2)');
  assert.equal(importedWorldName('Isla (importado 2)', ['Isla (importado 2)']), 'Isla (importado)');
  // Otro paréntesis es parte del nombre.
  assert.equal(importedWorldName('Isla (norte)', ['Isla (norte)']), 'Isla (norte) (importado)');
  assert.equal(importedWorldName('Isla (2)', ['Isla (2)']), 'Isla (2) (importado)');
  const long = 'x'.repeat(100);
  const name = importedWorldName(long, [long]);
  assert.equal(name.length, 100);
  assert.ok(name.endsWith(' (importado)'));
});

test('el id derivado de un marcador es estable y distinto por mundo', () => {
  const a = deriveMarkerId('marker-1', 'world-a');
  assert.equal(a, deriveMarkerId('marker-1', 'world-a'));
  assert.notEqual(a, deriveMarkerId('marker-1', 'world-b'));
  assert.notEqual(a, deriveMarkerId('marker-2', 'world-a'));
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

// ---------------------------------------------------------------- planImport

let counter = 0;
const newId = () => `nuevo-${++counter}`;
const empty = (worldId = 'w') => ({ worldId, marks: [], markers: [], snapshots: [], markerOwner: () => null, newId });

test('en un mundo vacío se agrega todo', () => {
  const file = parseWorldFile(serializeWorldFile(sampleFile()));
  const plan = planImport(file, empty());
  assert.equal(plan.marks.insert.length, 2);
  assert.deepEqual(plan.markers.insert.map((m) => m.id), ['marker-1', 'marker-2']);
  assert.equal(plan.snapshots.insert.length, 1);
  assert.deepEqual([plan.marks.update.length, plan.markers.update.length], [0, 0]);
});

test('al unir se queda lo más reciente, se agrega lo que falta y no se borra nada', () => {
  const file = parseWorldFile(serializeWorldFile(sampleFile()));
  const target = {
    ...empty('w'),
    marks: [
      { ...mark(), updatedAt: '2026-12-19T00:00:00.000Z' }, // más vieja que la del archivo → se actualiza
      { dim: 'nether', type: 'fortress', predX: 0, predZ: 16, updatedAt: '2026-12-25T00:00:00.000Z' }, // más nueva → se queda
      { dim: 'end', type: 'end_city', predX: 5, predZ: 5, updatedAt: T1 }, // solo en el destino → se queda
    ],
    markers: [
      { id: 'marker-1', updatedAt: T1 }, // misma fecha → gana lo que ya está
      { id: 'solo-aqui', updatedAt: T1 },
    ],
    snapshots: [{ dim: 'overworld', genVersion: '1.21.60', x0: -256, z0: -256, x1: 256, z1: 256, createdAt: T1 }],
  };
  const plan = planImport(file, target);
  assert.deepEqual(plan.marks.update.map((m) => m.type), ['village']);
  assert.deepEqual(plan.marks.insert, []);
  assert.deepEqual(plan.markers.update, []);
  assert.deepEqual(plan.markers.insert.map((m) => m.id), ['marker-2']);
  assert.deepEqual(plan.snapshots.insert, []);
  // El plan no tiene nada para borrar.
  assert.deepEqual(Object.keys(plan.marks), ['insert', 'update', 'photos']);
  assert.deepEqual(Object.keys(plan.markers), ['insert', 'update', 'photos', 'areas']);
  assert.deepEqual(Object.keys(plan.snapshots), ['insert']);
});

test('un id de marcador que ya es de otro mundo se deriva, y la segunda vez coincide', () => {
  const file = parseWorldFile(serializeWorldFile(sampleFile()));
  const owner = (id) => (id === 'marker-1' ? 'otro-mundo' : null);
  const first = planImport(file, { ...empty('w'), markerOwner: owner });
  const derived = deriveMarkerId('marker-1', 'w');
  assert.deepEqual(first.markers.insert.map((m) => m.id), [derived, 'marker-2']);

  const second = planImport(file, {
    ...empty('w'),
    markerOwner: owner,
    markers: first.markers.insert.map((m) => ({ id: m.id, updatedAt: m.updatedAt })),
  });
  assert.deepEqual(second.markers.insert, []);
  assert.deepEqual(second.markers.update, []);
});

test('un mundo de PlayStation usa el formato 2 y se lee igual', () => {
  const file = sampleFile();
  const built = buildWorldFile({
    appVersion: '0.6.0',
    exportedAt: '2026-12-23T10:00:00.000Z',
    world: { ...file.world, platform: 'playstation' },
    marks: [],
    markers: [],
    snapshots: [],
  });
  assert.equal(built.format, 2);
  assert.equal(parseWorldFile(serializeWorldFile(built)).world.platform, 'playstation');
});
