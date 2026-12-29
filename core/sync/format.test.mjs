import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYNC_FILE_FORMAT } from '../api/contract.mjs';
import {
  buildSyncFile,
  canonicalState,
  cleanDeviceName,
  deviceIdFromFileName,
  genVersionsIn,
  parseSyncFile,
  serializeSyncFile,
  syncFileDataKey,
  syncFileName,
} from './format.mjs';

const DEVICE = '0b7f6c1e-3d2a-4c5b-9e8f-7a6b5c4d3e2f';
const AT = '2026-12-22T21:05:00.000Z';

const sampleState = () => ({
  worlds: [{ id: 'w1', aliases: ['w9', 'w1'], name: 'Isla del norte', seed: '-1835621934', platform: 'xbox', gameVersion: '26.60', genVersion: '26.60', isCustomMap: false, createdAt: AT, updatedAt: AT }],
  marks: [{ worldId: 'w1', dim: 'overworld', type: 'village', predX: 96, predZ: -208, status: 'found', realX: 120, realY: null, realZ: -190, note: 'Con herrería', genVersion: '26.60', updatedAt: AT }],
  markers: [{ id: 'm1', worldId: 'w1', dim: 'nether', category: 'portal', name: 'Portal', x: 1, y: 70, z: 1, color: null, icon: null, note: null, contents: null, createdAt: AT, updatedAt: AT }],
  deleted: {
    worlds: [{ id: 'w0', deletedAt: AT }],
    markers: [{ id: 'm0', deletedAt: AT }],
    marks: [{ worldId: 'w1', dim: 'overworld', type: 'igloo', predX: 1, predZ: 2, deletedAt: AT }],
  },
});

const build = (state = sampleState(), extra = {}) =>
  buildSyncFile({ appVersion: '0.1.0', device: { id: DEVICE, name: 'PC de la sala' }, writtenAt: AT, state, ...extra });

test('el archivo se escribe y se vuelve a leer igual', () => {
  const file = build();
  const text = serializeSyncFile(file);
  const raw = JSON.parse(text);
  assert.equal(raw.kind, 'bedrock-atlas-sync');
  assert.equal(raw.format, 1); // lo lee cualquier versión de la app
  assert.deepEqual(raw.device, { id: DEVICE, name: 'PC de la sala' });
  assert.deepEqual(Object.keys(raw), ['kind', 'format', 'app', 'device', 'writtenAt', 'worlds', 'marks', 'markers', 'deleted']);
  assert.deepEqual(raw.worlds[0].aliases, ['w9']); // sin repetir su propio id
  assert.equal(raw.worlds[0].seed, '-1835621934'); // la seed va como texto (regla 2)

  const back = parseSyncFile(new TextEncoder().encode(text), { expectedDeviceId: DEVICE });
  assert.deepEqual(back.state, file.state);
  assert.equal(syncFileDataKey(back), syncFileDataKey(file));
  assert.deepEqual(genVersionsIn(back.state), ['26.60']);
});

test('la llave de contenido no cambia por la fecha de escritura ni por el orden', () => {
  const a = build();
  const shuffled = sampleState();
  shuffled.worlds[0].aliases.reverse();
  const b = build(shuffled, { writtenAt: '2026-12-23T00:00:00.000Z' });
  assert.equal(syncFileDataKey(a), syncFileDataKey(b));
  const renamed = buildSyncFile({ appVersion: '0.1.0', device: { id: DEVICE, name: 'Otra' }, writtenAt: AT, state: sampleState() });
  assert.notEqual(syncFileDataKey(a), syncFileDataKey(renamed));
  assert.deepEqual(canonicalState(canonicalState(sampleState())), canonicalState(sampleState()));
});

test('rechaza archivos a medias, de otra app o de una versión más nueva, con mensajes claros', () => {
  const text = serializeSyncFile(build());
  assert.throws(() => parseSyncFile(text.slice(0, text.length / 2)), /incompleto o dañado/);
  assert.throws(() => parseSyncFile(Uint8Array.of(0xff, 0xfe, 0x00)), /dañado/);
  assert.throws(() => parseSyncFile('{"format": 1, "world": {}}'), /no es de sincronización/);
  const raw = JSON.parse(text);
  assert.throws(() => parseSyncFile(JSON.stringify({ ...raw, format: SYNC_FILE_FORMAT + 1 })), /versión más nueva/);
  assert.throws(() => parseSyncFile(text, { expectedDeviceId: '11111111-1111-4111-8111-111111111111' }), /otro dispositivo/);
  assert.throws(() => parseSyncFile(JSON.stringify({ ...raw, deleted: undefined })), /falta la lista de borrados/);
  assert.throws(() => parseSyncFile(JSON.stringify({ ...raw, markers: [{ ...raw.markers[0], category: 'castillo' }] })), /marcador 1 .*Categoría/);
  assert.throws(() => parseSyncFile(JSON.stringify({ ...raw, worlds: [{ ...raw.worlds[0], seed: 12 }] })), /mundo 1 .*semilla/);
  assert.throws(() => parseSyncFile(JSON.stringify({ ...raw, markers: [raw.markers[0], raw.markers[0]] })), /mismo id/);
  // Lo que no se conoce se ignora.
  assert.equal(parseSyncFile(JSON.stringify({ ...raw, extra: 1 })).state.worlds.length, 1);
});

test('las copias numeradas que hace Google Drive son del mismo dispositivo', () => {
  assert.equal(deviceIdFromFileName(`atlas-sync-${DEVICE} (1).json`), DEVICE);
  assert.equal(deviceIdFromFileName(`atlas-sync-${DEVICE} (12).json`), DEVICE);
  for (const name of [`atlas-sync-${DEVICE} (1).json.tmp`, `atlas-sync-${DEVICE}(1).json`, `atlas-sync-${DEVICE} (x).json`, `atlas-sync-${DEVICE} - copia.json`]) {
    assert.equal(deviceIdFromFileName(name), null, name);
  }
});

test('la fecha de la plataforma y el mundo de cada lápida van en el archivo; sin ellos se lee igual', () => {
  const state = sampleState();
  state.worlds[0].platformAt = AT;
  state.deleted.markers[0].worldId = 'w1';
  const file = build(state);
  const back = parseSyncFile(serializeSyncFile(file)).state;
  assert.equal(back.worlds[0].platformAt, AT);
  assert.equal(back.deleted.markers[0].worldId, 'w1');
  assert.notEqual(syncFileDataKey(file), syncFileDataKey(build())); // un cambio de esos también se publica

  // Así lo escribe la 0.5.0.
  const old = JSON.parse(serializeSyncFile(build()));
  delete old.worlds[0].platformAt;
  delete old.deleted.markers[0].worldId;
  const read = parseSyncFile(JSON.stringify(old)).state;
  assert.equal(read.worlds[0].platformAt, null);
  assert.equal(read.deleted.markers[0].worldId, null);
});

test('el mapa real va en el archivo; sin él, o si no se entiende, lo demás se lee igual', () => {
  const realMap = { id: '5a3c1d10-0000-4000-8000-000000000001', name: 'Copia', readAt: AT, parts: 3, sizeBytes: 5_000_000 };
  const state = sampleState();
  Object.assign(state.worlds[0], { realMap: { sizeBytes: 5_000_000, extra: 1, ...realMap }, realMapAt: AT });
  const file = build(state);
  const raw = JSON.parse(serializeSyncFile(file));
  assert.equal(raw.format, 1, 'las versiones de antes lo leen y lo ignoran');
  const back = parseSyncFile(JSON.stringify(raw)).state.worlds[0];
  assert.deepEqual([back.realMap, back.realMapAt], [realMap, AT]);
  assert.notEqual(syncFileDataKey(file), syncFileDataKey(build()));

  const readWith = (changes) => {
    const world = { ...raw.worlds[0], ...changes };
    const [w, ...more] = parseSyncFile(JSON.stringify({ ...raw, worlds: [world] })).state.worlds;
    assert.deepEqual([w.name, more.length], [raw.worlds[0].name, 0]);
    return [w.realMap, w.realMapAt, w.realMapUnread ?? false];
  };
  // Así lo escribe la 0.10.0.
  assert.deepEqual(readWith({ realMap: undefined, realMapAt: undefined }), [null, null, false]);
  assert.deepEqual(readWith({ realMap: null }), [null, AT, false], 'se quitó');
  assert.deepEqual(readWith({ realMapAt: null }), [null, null, false]);
  // Uno que no sirve tampoco trae su fecha: si no, borraría el que hay aquí. Y se dice, para no limpiar la nube.
  for (const bad of [{ realMap: 'texto' }, { realMap: { ...realMap, id: '../otro' } }, { realMap: { ...realMap, parts: 9999 } }, { realMapAt: 'ayer' }, { realMapAt: 7 }]) {
    assert.deepEqual(readWith(bad), [null, null, true], JSON.stringify(bad));
  }
});

test('nombres de archivo: solo los de la app; las copias de conflicto de OneDrive no cuentan', () => {
  assert.equal(syncFileName(DEVICE), `atlas-sync-${DEVICE}.json`);
  assert.equal(deviceIdFromFileName(`atlas-sync-${DEVICE}.json`), DEVICE);
  assert.equal(deviceIdFromFileName(`atlas-sync-${DEVICE}.json.tmp`), null);
  assert.equal(deviceIdFromFileName(`atlas-sync-${DEVICE}-DESKTOP-ABC.json`), null);
  assert.equal(deviceIdFromFileName('atlas-2026-12-22T21-05-00-auto.db'), null);
  assert.throws(() => syncFileName('no-soy-un-id'), /no válido/);
});

test('el nombre del dispositivo se limpia', () => {
  assert.equal(cleanDeviceName('  Teléfono \n de   Ana '), 'Teléfono de Ana');
  assert.equal(cleanDeviceName(''), 'Otro dispositivo');
  assert.equal(cleanDeviceName('x'.repeat(80)).length, 40);
});

test('una plataforma que las versiones viejas no conocen sube el formato, para que pidan actualizar', () => {
  const state = sampleState();
  state.worlds[0].platform = 'playstation';
  const text = serializeSyncFile(build(state));
  assert.equal(JSON.parse(text).format, 2);
  assert.equal(parseSyncFile(text).state.worlds[0].platform, 'playstation');
});

test('una estructura "movida" de una versión de antes se lee como encontrada, en su lugar', () => {
  const raw = JSON.parse(serializeSyncFile(build()));
  const read = (mark) => parseSyncFile(JSON.stringify({ ...raw, marks: [{ ...raw.marks[0], ...mark }] })).state.marks[0];
  const { status, realX, realZ } = read({ status: 'moved' });
  assert.deepEqual([status, realX, realZ], ['found', 120, -190]);
  assert.equal(read({ status: 'moved', hidden: true }).status, 'hidden');
});

test('las fotos de una estructura van en el archivo, y sin ellas se escribe igual que antes', () => {
  assert.equal(Object.keys(JSON.parse(serializeSyncFile(build())).marks[0]).some((k) => k.startsWith('photos')), false);
  const photo = { id: 'a'.repeat(32), width: 2560, height: 1440, sizeBytes: 100 };
  const state = sampleState();
  Object.assign(state.marks[0], { photos: [{ ...photo, extra: 1 }], photosAt: AT });
  const file = build(state);
  const raw = JSON.parse(serializeSyncFile(file));
  assert.equal(raw.format, 1, 'las versiones de antes lo leen y las ignoran');
  assert.deepEqual([raw.marks[0].photos, raw.marks[0].photosAt], [[photo], AT]);
  assert.deepEqual(parseSyncFile(JSON.stringify(raw)).state, file.state);
  assert.notEqual(syncFileDataKey(file), syncFileDataKey(build()));
  state.marks[0].photos = [];
  assert.deepEqual(JSON.parse(serializeSyncFile(build(state))).marks[0].photos, [], 'que se quitaron también se dice');
});

test('el área de un marcador va en el archivo; sin ella, o si no se entiende, lo demás se lee igual', () => {
  const area = { shape: 'polygon', points: [[-8, -8], [8, -8], [0, 9]] };
  const state = sampleState();
  state.markers[0].area = { points: area.points, extra: 1, shape: 'polygon' };
  const file = build(state);
  const raw = JSON.parse(serializeSyncFile(file));
  assert.equal(raw.format, 1, 'las versiones de antes lo leen y la ignoran');
  assert.deepEqual(raw.markers[0].area, area);
  assert.deepEqual(parseSyncFile(JSON.stringify(raw)).state, file.state);
  assert.notEqual(syncFileDataKey(file), syncFileDataKey(build()));
  state.markers[0].area = null;
  assert.equal(JSON.parse(serializeSyncFile(build(state))).markers[0].area, null);

  const readWith = (value) => {
    const markers = [{ ...raw.markers[0], area: value }];
    const [m] = parseSyncFile(JSON.stringify({ ...raw, markers })).state.markers;
    assert.equal(m.name, 'Portal');
    return m;
  };
  assert.equal(readWith(null).area, null);
  for (const unknown of [undefined, { shape: 'star' }, 'texto', { shape: 'circle', r: 1e9 }, { shape: 'polygon', points: [[0, 0]] }]) {
    assert.equal('area' in readWith(unknown), false, JSON.stringify(unknown));
  }
});
