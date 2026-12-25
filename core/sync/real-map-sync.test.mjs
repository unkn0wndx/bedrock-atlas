// Los datos de los mapas reales entre dispositivos (ADR 0031), con almacenes y lugares en memoria.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore, readMapIndex } from '../real-map/store.mjs';
import { fakeGoogleDrive } from './google-drive.test-helper.mjs';
import { GOOGLE_PLACE, KEEP_UNUSED_MS, createGoogleDrivePort, createRealMapSync, decodeMapFile, encodeMapFile, mapFileName, syncFileName } from './index.mjs';
import { MAP_A, MAP_B, putMap, sampleMap } from './real-map-sync.test-helper.mjs';

const PC = '11111111-1111-4111-8111-111111111111';
const PHONE = '22222222-2222-4222-8222-222222222222';
const THIRD = '33333333-3333-4333-8333-333333333333';
const START = Date.UTC(2026, 11, 24, 15);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const clock = { ms: START, now: () => new Date(clock.ms) };

/** Una carpeta en memoria que comparten los dispositivos. `log` es lo que se le pidió; `before` puede fallar o esperar. */
function sharedPlace() {
  /** @type {Map<string, { text: string, lastModified: number }>} */
  const files = new Map();
  const log = [];
  const hooks = { before: /** @type {(op: string, name?: string) => any} */ (() => {}) };
  const did = async (op, name) => {
    log.push(name === undefined ? op : `${op} ${name.replace(/^atlas-map-(.).*-(\d+)\.json$/, '$1$2')}`);
    await hooks.before(op, name);
  };
  const place = {
    list: async () => {
      await did('list');
      return [...files].map(([name, f]) => ({ name, size: f.text.length, lastModified: f.lastModified }));
    },
    read: async (name) => {
      await did('read', name);
      const f = files.get(name);
      if (!f) throw Object.assign(new Error('no está'), { code: 'NOT_FOUND' });
      return f.text;
    },
    write: async (name, text) => {
      await did('write', name);
      files.set(name, { text, lastModified: clock.ms });
    },
    remove: async (f) => {
      await did('remove', f.name);
      files.delete(f.name);
    },
  };
  /** Lo que se pidió desde la última vez, sin las listas. */
  const moved = () => log.splice(0).filter((l) => l !== 'list');
  return { files, place, log, hooks, moved };
}

/** Un dispositivo: su almacén, los mapas que usan sus mundos y su sincronización. */
function device(deviceId, wanted = []) {
  const store = createMemoryStore({ now: () => clock.ms });
  const maps = createRealMapSync({ store, now: clock.now, onArrived: (id) => dev.ready.push(id) });
  const dev = {
    deviceId,
    store,
    maps,
    wanted,
    ready: [],
    arrived: [],
    /** Una vuelta completa. Con `remotes: null`, lo que sigue a escribir solo el archivo propio. */
    round: (place, more = {}) => maps.run(place, { deviceId, wanted: async () => dev.wanted, onArrived: (id) => dev.arrived.push(id), remotes: [], ...more }),
  };
  return dev;
}

/** Lo que se leyó del archivo de otro dispositivo. */
const remote = (deviceId, ...ids) => ({ deviceId, state: /** @type {any} */ ({ worlds: [{ id: 'w', realMap: null }, ...ids.map((id) => ({ id: `w-${id}`, realMap: { id } }))] }) });

const offline = () => Object.assign(new Error('sin internet'), { code: 'OFFLINE', friendly: true });
const idle = { realMaps: null, realMapsError: null };

async function assertSame(store, map) {
  assert.deepEqual(await store.files(map.id), map.files.map((_, n) => n));
  for (const [n, bytes] of map.files.entries()) assert.deepEqual(await store.read(map.id, n), bytes, `archivo ${n}`);
}

/** La PC ya mandó el mapa: queda todo en la carpeta. */
async function uploaded(map = sampleMap(MAP_A)) {
  const shared = sharedPlace();
  const pc = device(PC, [map.id]);
  await putMap(pc.store, map);
  await pc.round(shared.place);
  shared.moved();
  return { map, shared, pc };
}

test('cada archivo dice con qué comprobar que llegó completo', () => {
  const bytes = Uint8Array.from({ length: 100_001 }, (_, i) => (i * i) & 0xff);
  const text = encodeMapFile(MAP_A, 3, bytes);
  assert.deepEqual(decodeMapFile(text, MAP_A, 3), bytes);
  assert.deepEqual(decodeMapFile(encodeMapFile(MAP_A, 1, new Uint8Array(0)), MAP_A, 1), new Uint8Array(0));
  assert.ok(/^[\x20-\x7e]+$/.test(text), 'solo ASCII: pesa lo mismo que su largo');
  // El CRC-32 de siempre, para que otra versión lo pueda comprobar.
  assert.equal(JSON.parse(encodeMapFile(MAP_A, 1, new TextEncoder().encode('123456789'))).crc32, 'cbf43926');

  const other = JSON.parse(text);
  const changed = JSON.stringify({ ...other, data: `${other.data.slice(0, 500)}${other.data[500] === 'A' ? 'B' : 'A'}${other.data.slice(501)}` });
  const shorter = JSON.stringify({ ...other, data: other.data.slice(0, 400) });
  for (const [name, bad] of Object.entries({ cortado: text.slice(0, 5000), cambiado: changed, corto: shorter, vacío: '', nulo: 'null', otro: '{"hola":1}', base64: JSON.stringify({ ...other, data: '%%%' }) })) {
    assert.throws(() => decodeMapFile(bad, MAP_A, 3), /incompleto o dañado/, name);
  }
  assert.throws(() => decodeMapFile(text, MAP_B, 3), /dañado/, 'es de otro mapa');
  assert.throws(() => decodeMapFile(text, MAP_A, 2), /dañado/, 'es otro archivo');
  assert.throws(() => decodeMapFile(JSON.stringify({ ...other, format: 2 }), MAP_A, 3), /versión más nueva/);
});

test('un mapa pasa de un dispositivo a otro, con el índice al final en los dos lados', async () => {
  const map = sampleMap(MAP_A);
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  const phone = device(PHONE, [MAP_A]);
  await putMap(pc.store, map);

  // Todavía no hay nada allá: el teléfono no tiene qué bajar, y no es un error.
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), []);
  assert.deepEqual(phone.maps.status(), idle);

  const seen = [];
  shared.hooks.before = (op) => op === 'write' && seen.push(pc.maps.status().realMaps);
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a1', 'write a2', 'write a3', 'write a0']);
  assert.deepEqual(seen, [0, 1, 2, 3].map((done) => ({ direction: 'up', done, total: 4 })));
  assert.deepEqual(pc.maps.status(), idle);
  assert.deepEqual(pc.arrived, []);

  const saved = [];
  const { write } = phone.store;
  phone.store.write = (id, n, bytes) => (saved.push(n), write(id, n, bytes));
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0', 'read a1', 'read a2', 'read a3']);
  assert.deepEqual(saved, [1, 2, 3, 0], 'el índice se guarda al final');
  await assertSame(phone.store, map);
  assert.deepEqual((await readMapIndex(phone.store, MAP_A))?.name, 'Copia de prueba');
  assert.deepEqual([phone.ready, phone.arrived], [[MAP_A], [MAP_A]]);
  assert.deepEqual(phone.maps.status(), idle);

  // Otra vuelta: nadie manda ni baja nada.
  await pc.round(shared.place);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), []);
  assert.deepEqual(phone.arrived, [MAP_A]);
});

test('solo se pasan los mapas que usa algún mundo y que están completos', async () => {
  const shared = sharedPlace();
  const pc = device(PC, [MAP_B]);
  await putMap(pc.store, sampleMap(MAP_A));
  const half = sampleMap(MAP_B);
  for (const n of [0, 1]) await pc.store.write(MAP_B, n, half.files[n]);
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), []);
  assert.deepEqual([...shared.files.keys()], []);
});

test('si se corta a la mitad, sigue con lo que falta: subiendo y bajando', async () => {
  const map = sampleMap(MAP_A, 5);
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, map);
  const cutAt = (op, name) => {
    shared.hooks.before = (o, n) => {
      if (o === op && n === mapFileName(MAP_A, name)) throw offline();
    };
  };

  cutAt('write', 3);
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a1', 'write a2', 'write a3']);
  assert.deepEqual(pc.maps.status(), { realMaps: { direction: 'up', done: 2, total: 6 }, realMapsError: 'sin internet' });
  // Sin índice, para el otro todavía no hay nada que bajar.
  const phone = device(PHONE, [MAP_A]);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), []);

  shared.hooks.before = () => {};
  clock.ms += 3 * MIN;
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a3', 'write a4', 'write a5', 'write a0']);
  assert.deepEqual(pc.maps.status(), idle);

  cutAt('read', 4);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0', 'read a1', 'read a2', 'read a3', 'read a4']);
  assert.deepEqual(await phone.store.files(MAP_A), [1, 2, 3], 'sin índice: aquí todavía no está');
  assert.deepEqual(phone.maps.status().realMaps, { direction: 'down', done: 3, total: 6 });
  shared.hooks.before = () => {};
  clock.ms += 3 * MIN;
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a4', 'read a5'], 'ni siquiera el índice se baja otra vez');
  await assertSame(phone.store, map);
  assert.deepEqual(phone.arrived, [MAP_A]);

  // Lo mismo si la app se cerró: solo el índice estaba en memoria.
  const again = device(THIRD, [MAP_A]);
  for (const n of [1, 2]) await again.store.write(MAP_A, n, map.files[n]);
  await again.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0', 'read a3', 'read a4', 'read a5']);
  await assertSame(again.store, map);
});

test('si aquí falta un archivo o el índice se dañó, se baja solo eso', async () => {
  const { map, shared } = await uploaded();
  const phone = device(PHONE, [MAP_A]);
  for (const n of [0, 1, 3]) await phone.store.write(MAP_A, n, map.files[n]);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a2']);
  await assertSame(phone.store, map);
  assert.deepEqual(phone.arrived, [MAP_A]);

  const third = device(THIRD, [MAP_A]);
  await putMap(third.store, map);
  await third.store.write(MAP_A, 0, new TextEncoder().encode('{"format":1'));
  await third.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0']);
  await assertSame(third.store, map);
});

test('un archivo dañado no se guarda, no detiene a los demás y se vuelve a pedir la próxima vez', async () => {
  const { map, shared } = await uploaded();
  const name = mapFileName(MAP_A, 2);
  const good = /** @type {{ text: string, lastModified: number }} */ (shared.files.get(name));
  shared.files.set(name, { ...good, text: good.text.replace(/.{4}"\}$/, '####"}') });
  const phone = device(PHONE, [MAP_A]);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0', 'read a1', 'read a2', 'read a3']);
  assert.deepEqual(await phone.store.files(MAP_A), [1, 3]);
  assert.match(phone.maps.status().realMapsError ?? '', /incompleto o dañado/);
  assert.deepEqual(phone.maps.status().realMaps, { direction: 'down', done: 2, total: 4 });
  assert.deepEqual(phone.arrived, []);

  shared.files.set(name, good);
  clock.ms += 3 * MIN;
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a2']);
  await assertSame(phone.store, map);
  assert.deepEqual(phone.maps.status(), idle);
});

test('un archivo que allá quedó a medias lo vuelve a mandar quien lo tiene, y nadie lo baja así', async () => {
  const { map, shared, pc } = await uploaded();
  const name = mapFileName(MAP_A, 2);
  shared.files.set(name, { text: /** @type {any} */ (shared.files.get(name)).text.slice(0, 900), lastModified: clock.ms });
  const phone = device(PHONE, [MAP_A]);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0', 'read a1', 'read a3']);
  assert.match(phone.maps.status().realMapsError ?? '', /le faltan archivos por llegar/);
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a2']);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a2']);
  await assertSame(phone.store, map);
});

test('la nube puede traer el índice antes que los datos: se espera sin gastar', async () => {
  const { map, shared } = await uploaded();
  const late = new Map([...shared.files].filter(([name]) => !name.endsWith('-0.json')));
  for (const name of late.keys()) shared.files.delete(name);
  const phone = device(PHONE, [MAP_A]);
  await phone.round(shared.place);
  assert.deepEqual(shared.moved(), ['read a0']);
  assert.deepEqual(phone.maps.status().realMaps, { direction: 'down', done: 0, total: 4 });
  for (const [name, f] of late) shared.files.set(name, f);
  await phone.round(shared.place); // enseguida: no hubo ningún error que haga esperar
  assert.deepEqual(shared.moved(), ['read a1', 'read a2', 'read a3']);
  await assertSame(phone.store, map);
});

test('un índice de una versión más nueva se dice y no impide pasar otros mapas', async () => {
  const shared = sharedPlace();
  const newer = sampleMap(MAP_A);
  const pc = device(PC, [MAP_B]);
  await putMap(pc.store, sampleMap(MAP_B));
  await pc.round(shared.place);
  shared.files.set(mapFileName(MAP_A, 0), { text: encodeMapFile(MAP_A, 0, new TextEncoder().encode(JSON.stringify({ ...newer.index, format: 2 }))), lastModified: clock.ms });
  // Y un archivo con el índice de otro mapa adentro no se acepta.
  const phone = device(PHONE, [MAP_A, MAP_B]);
  await phone.round(shared.place);
  assert.deepEqual(phone.arrived, [MAP_B]);
  assert.match(phone.maps.status().realMapsError ?? '', /versión más nueva de la app/);
  shared.files.set(mapFileName(MAP_A, 0), { text: encodeMapFile(MAP_A, 0, sampleMap(MAP_B).files[0]), lastModified: clock.ms });
  await phone.round(shared.place, { force: true });
  assert.match(phone.maps.status().realMapsError ?? '', /dañado/);
  assert.deepEqual(await phone.store.files(MAP_A), []);
});

test('pausa: termina el archivo en curso, no empieza otro y después sigue donde iba', async () => {
  const map = sampleMap(MAP_A, 4);
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, map);
  shared.hooks.before = (op, name) => name === mapFileName(MAP_A, 2) && pc.maps.pause();
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a1', 'write a2']);
  assert.ok(shared.files.has(mapFileName(MAP_A, 2)), 'el que estaba en curso sí llegó');
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(shared.moved(), []);
  shared.hooks.before = () => {};
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a3', 'write a4', 'write a0']);
});

test('volver mientras todavía pasa el último archivo no manda dos a la vez ni repite', async () => {
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, sampleMap(MAP_A));
  let release = () => {};
  let now = 0;
  let most = 0;
  shared.hooks.before = async (op, name) => {
    if (op !== 'write') return;
    most = Math.max(most, ++now);
    if (name === mapFileName(MAP_A, 1)) await new Promise((done) => (release = () => done(undefined)));
    now--;
  };
  const first = pc.round(shared.place);
  await new Promise((done) => setTimeout(done, 10));
  pc.maps.pause();
  const second = pc.round(shared.place);
  await new Promise((done) => setTimeout(done, 10));
  release();
  await Promise.all([first, second]);
  await pc.maps.idle();
  assert.equal(most, 1);
  assert.deepEqual(shared.moved(), ['write a1', 'write a2', 'write a3', 'write a0']);
});

test('al cambiar de lugar se olvida cómo iba, y el error del lugar anterior ya no cuenta', async () => {
  const before = sharedPlace();
  const after = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, sampleMap(MAP_A));
  before.hooks.before = (op, name) => {
    if (name !== mapFileName(MAP_A, 2)) return;
    pc.maps.reset();
    pc.round(after.place);
    throw offline();
  };
  await pc.round(before.place);
  await pc.maps.idle();
  assert.deepEqual(before.moved(), ['write a1', 'write a2']);
  assert.deepEqual(after.moved(), ['write a1', 'write a2', 'write a3', 'write a0'], 'en el lugar nuevo empieza de cero');
  assert.deepEqual(pc.maps.status(), idle);
});

test('si deja de usarse a la mitad, no se manda lo que falta', async () => {
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, sampleMap(MAP_A));
  shared.hooks.before = (op, name) => {
    if (name === mapFileName(MAP_A, 1)) pc.wanted = [];
  };
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a1']);
  assert.deepEqual(pc.maps.status(), idle);
});

test('una vuelta sin cambios de mapas no le pide nada a la nube', async () => {
  const { shared, pc } = await uploaded();
  shared.log.length = 0;
  await pc.round(shared.place, { remotes: null });
  assert.deepEqual(shared.log, [], 'después de escribir el archivo propio, sin nada nuevo');
  await pc.round(shared.place, { remotes: [], files: await shared.place.list() });
  assert.deepEqual(shared.log, ['list'], 'solo la lista que ya traía la vuelta');
  const nobody = device(PHONE);
  await nobody.round(shared.place, { remotes: null });
  assert.deepEqual(shared.log, ['list']);
  // Al ligar un mapa, sus datos salen con el archivo propio: no esperan a la vuelta que sigue.
  await putMap(pc.store, sampleMap(MAP_B));
  pc.wanted = [MAP_A, MAP_B];
  await pc.round(shared.place, { remotes: null });
  assert.deepEqual(shared.moved(), ['write b1', 'write b2', 'write b3', 'write b0']);
});

test('si falla una y otra vez espera cada vez más; pedirlo a mano o cambiar de mapa no espera', async () => {
  const shared = sharedPlace();
  const pc = device(PC, [MAP_A]);
  await putMap(pc.store, sampleMap(MAP_A));
  shared.hooks.before = (op) => {
    if (op === 'write') throw offline();
  };
  let tries = 0;
  const rounds = [];
  for (let i = 0; i < 60; i++) {
    clock.ms += 3 * MIN; // la vuelta de siempre
    await pc.round(shared.place);
    if (shared.moved().length) rounds.push(i), tries++;
    assert.equal(pc.maps.status().realMapsError, 'sin internet', 'mientras espera se sigue viendo');
  }
  assert.deepEqual(rounds.slice(0, 5), [0, 1, 3, 6, 12]);
  assert.ok(tries < 12, `${tries} intentos en tres horas`);

  await pc.round(shared.place, { force: true });
  assert.deepEqual(shared.moved(), ['write a1']);
  await putMap(pc.store, sampleMap(MAP_B));
  pc.wanted = [MAP_A, MAP_B];
  await pc.round(shared.place);
  assert.deepEqual(shared.moved(), ['write a1']);
  shared.hooks.before = () => {};
  await pc.round(shared.place, { force: true });
  assert.deepEqual(pc.maps.status(), idle);
  assert.equal(shared.files.size, 8);
});

test('sin espacio en este dispositivo lo dice, y no deja el mapa como completo', async () => {
  const { shared } = await uploaded();
  const phone = device(PHONE, [MAP_A]);
  phone.store.write = async () => {
    throw new Error('No queda espacio para guardar.', { cause: Object.assign(new Error('quota'), { name: 'QuotaExceededError' }) });
  };
  await phone.round(shared.place);
  assert.equal(phone.maps.status().realMapsError, 'No queda espacio en este dispositivo para guardar el mapa real.');
  assert.deepEqual(shared.moved(), ['read a0', 'read a1']);
  assert.deepEqual(phone.arrived, []);
});

// ---------------------------------------------------------------- limpieza

/** Una carpeta con el mapa que ya nadie usa, y los archivos de los dispositivos. */
async function abandoned({ age = KEEP_UNUSED_MS + DAY, names = [syncFileName(PC), syncFileName(PHONE)] } = {}) {
  const { shared } = await uploaded();
  for (const f of shared.files.values()) f.lastModified = clock.ms - age;
  for (const name of names) shared.files.set(name, { text: '{}', lastModified: clock.ms });
  return { shared, left: () => [...shared.files.keys()].filter((name) => name.startsWith('atlas-map-')).length };
}

test('lo que ya no usa nadie se borra a los días, con el índice primero', async () => {
  const { shared, left } = await abandoned();
  // Lo que quedó a medio escribir y las copias de ese mapa también.
  const old = { text: 'x', lastModified: clock.ms - 30 * DAY };
  shared.files.set(`${mapFileName(MAP_A, 2)}.tmp`, old);
  shared.files.set(`atlas-map-${MAP_A}-1 (1).json`, old);
  shared.files.set('atlas-map-notas.json', old);
  const pc = device(PC, [MAP_B]);
  await pc.round(shared.place, { remotes: [remote(PHONE, MAP_B)] });
  const removed = shared.moved();
  assert.equal(removed.length, 6);
  assert.equal(removed[0], 'remove a0');
  assert.equal(left(), 1, 'solo queda lo que no es de un mapa');
  assert.deepEqual(pc.maps.status(), idle);
  assert.ok(shared.files.has(syncFileName(PHONE)));
});

test('ante la duda no se borra nada', async () => {
  const cases = {
    'lo usa un mundo de aquí': { wanted: [MAP_A] },
    'lo usa otro dispositivo': { remotes: [remote(PHONE, MAP_A)] },
    'otro dispositivo usa uno que esta versión no entiende': { remotes: [{ deviceId: PHONE, state: /** @type {any} */ ({ worlds: [{ id: 'w', realMap: null, realMapUnread: true }] }) }] },
    'no se leyó ningún archivo en esta vuelta': { remotes: null },
    'un dispositivo no se pudo leer': { names: [syncFileName(PC), syncFileName(PHONE), syncFileName(THIRD)] },
    'una copia de un dispositivo no se pudo leer': { names: [syncFileName(PC), syncFileName(PHONE), `atlas-sync-${PHONE} (1).json`] },
    'de un dispositivo solo se ve un archivo a medio escribir': { names: [syncFileName(PC), syncFileName(PHONE), `${syncFileName(THIRD)}.tmp`] },
    'un dispositivo que se leyó ya no está en la lista': { names: [syncFileName(PC)] },
    'es de hace poco': { age: KEEP_UNUSED_MS - DAY },
    'la nube no dice de cuándo es': { age: clock.ms },
  };
  for (const [why, { wanted = [], remotes = [remote(PHONE)], ...folder }] of Object.entries(cases)) {
    const { shared, left } = await abandoned(folder);
    const pc = device(PC, wanted);
    if (wanted.length) await putMap(pc.store, sampleMap(MAP_A));
    await pc.round(shared.place, { remotes });
    assert.equal(left(), 4, why);
    assert.deepEqual(shared.moved(), [], why);
  }
  // Un solo archivo reciente también frena los demás: alguien lo está mandando otra vez.
  const { shared, left } = await abandoned();
  /** @type {any} */ (shared.files.get(mapFileName(MAP_A, 3))).lastModified = clock.ms - MIN;
  await device(PC).round(shared.place, { remotes: [remote(PHONE)] });
  assert.equal(left(), 4);
  // En una carpeta de la nube recién elegida los archivos de los demás pueden venir en camino.
  const early = await abandoned({ names: [syncFileName(PC)] });
  await device(PC).round({ ...early.shared.place, mayLag: true }, { remotes: [] });
  assert.equal(early.left(), 4);
  await device(PC).round(early.shared.place, { remotes: [] });
  assert.equal(early.left(), 0, 'en Google la lista siempre está completa');
  // Donde no se puede borrar no se intenta.
  const phone = await abandoned();
  await device(PC).round({ ...phone.shared.place, remove: null }, { remotes: [remote(PHONE)] });
  assert.equal(phone.left(), 4);
  // Y con todo leído, sí: la prueba de que lo de arriba no falla por otra cosa.
  const ok = await abandoned();
  await device(PC).round(ok.shared.place, { remotes: [remote(PHONE)] });
  assert.equal(ok.left(), 0);
});

test('si la limpieza falla no se dice nada y lo demás pasa igual', async () => {
  const { shared, left } = await abandoned();
  shared.hooks.before = (op) => {
    if (op === 'remove') throw offline();
  };
  const pc = device(PC, [MAP_B]);
  await putMap(pc.store, sampleMap(MAP_B));
  await pc.round(shared.place, { remotes: [remote(PHONE)] });
  assert.deepEqual(pc.maps.status(), idle);
  assert.equal(left(), 8);
});

// ---------------------------------------------------------------- Google Drive

/** Google Drive como lugar de los mapas (lo mismo que arma port-sync.mjs). */
function googlePlace(drive) {
  const port = createGoogleDrivePort({ getToken: async () => 'bueno', fetch: drive.fetch });
  return {
    list: () => port.list(GOOGLE_PLACE),
    read: (name, id) => port.read(GOOGLE_PLACE, name, id),
    write: (name, text) => port.write(GOOGLE_PLACE, name, text),
    remove: (f) => /** @type {any} */ (port).remove(GOOGLE_PLACE, f),
  };
}

test('dos dispositivos que mandan lo mismo a la vez: llega bien y no se repite sin fin', async () => {
  const drive = fakeGoogleDrive();
  const map = sampleMap(MAP_A, 6);
  const senders = [device(PC, [MAP_A]), device(THIRD, [MAP_A])];
  for (const dev of senders) await putMap(dev.store, map);
  await Promise.all(senders.map((dev) => dev.round(googlePlace(drive))));
  for (const dev of senders) assert.deepEqual(dev.maps.status(), idle);
  const before = drive.requests.filter((r) => /POST|PATCH/.test(r)).length;
  for (const dev of senders) await dev.round(googlePlace(drive), { remotes: [] });
  assert.equal(drive.requests.filter((r) => /POST|PATCH/.test(r)).length, before);
  const phone = device(PHONE, [MAP_A]);
  await phone.round(googlePlace(drive));
  await assertSame(phone.store, map);
});

test('con dos archivos del mismo nombre en Drive, sirve el que esté bien', async () => {
  const drive = fakeGoogleDrive();
  const map = sampleMap(MAP_A);
  for (const [n, bytes] of map.files.entries()) drive.add(mapFileName(MAP_A, n), encodeMapFile(MAP_A, n, bytes));
  const good = encodeMapFile(MAP_A, 1, map.files[1]);
  drive.add(mapFileName(MAP_A, 1), good.replace(/.{4}"\}$/, 'AAAA"}')); // más nuevo y dañado
  drive.add(`atlas-map-${MAP_A}-2 (1).json`, 'x'.repeat(10)); // una copia a medias
  const phone = device(PHONE, [MAP_A]);
  await phone.round(googlePlace(drive));
  await assertSame(phone.store, map);
  assert.deepEqual(phone.maps.status(), idle);
});

test('Drive lleno: se dice claro, y lo que hay que bajar llega igual', async () => {
  const drive = fakeGoogleDrive();
  const there = sampleMap(MAP_B);
  for (const [n, bytes] of there.files.entries()) drive.add(mapFileName(MAP_B, n), encodeMapFile(MAP_B, n, bytes));
  const pc = device(PC, [MAP_A, MAP_B]);
  await putMap(pc.store, sampleMap(MAP_A));
  const { write, ...place } = googlePlace(drive);
  await pc.round({
    ...place,
    write: async (name, text) => {
      drive.failNext(403, 'storageQuotaExceeded');
      return write(name, text);
    },
  });
  await assertSame(pc.store, there);
  assert.deepEqual(pc.arrived, [MAP_B]);
  assert.deepEqual(pc.maps.status(), {
    realMaps: { direction: 'up', done: 0, total: 4 },
    realMapsError: 'No hay espacio en tu Google Drive para el mapa real. Libera espacio y se manda solo.',
  });
});

test('la limpieza en Drive borra también los repetidos', async () => {
  const drive = fakeGoogleDrive();
  const map = sampleMap(MAP_A);
  for (const [n, bytes] of map.files.entries()) drive.add(mapFileName(MAP_A, n), encodeMapFile(MAP_A, n, bytes));
  drive.add(mapFileName(MAP_A, 1), 'otro');
  drive.add(syncFileName(PHONE), '{}');
  clock.ms = START + 10 * DAY;
  await device(PC).round(googlePlace(drive), { remotes: [remote(PHONE)] });
  assert.deepEqual(drive.files.map((f) => f.name), [syncFileName(PHONE)]);
});
