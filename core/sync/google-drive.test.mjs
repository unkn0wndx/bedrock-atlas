import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeGoogleDrive } from './google-drive.test-helper.mjs';
import { GOOGLE_MESSAGES, GOOGLE_PLACE, createGoogleDrivePort, googleError, isGooglePlace, readFolder, syncFileName, writeOwnFile } from './index.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

/** Un puerto con un acceso que Google acepta, y la lista de accesos que se pidieron. */
function connect(drive, { tokens = ['bueno'], ...options } = {}) {
  const asked = [];
  const port = createGoogleDrivePort({
    fetch: drive.fetch,
    getToken: async ({ rejected = null } = {}) => {
      asked.push(rejected);
      return rejected ? tokens[1] : tokens[0];
    },
    ...options,
  });
  return { port, asked };
}

test('el valor de Google no se confunde con una carpeta', () => {
  assert.equal(isGooglePlace(GOOGLE_PLACE), true);
  for (const other of [null, undefined, '', 'C:\\Drive', 'content://com.google.android.apps.docs.storage/tree/x']) assert.equal(isGooglePlace(other), false);
});

test('escribe en la carpeta oculta, reemplaza el mismo archivo y lo vuelve a leer', async () => {
  const drive = fakeGoogleDrive();
  const { port } = connect(drive);
  const name = syncFileName(A);
  assert.equal((await port.write(GOOGLE_PLACE, name, '{"nota":"Aldea con herrería ñ"}')).mode, 'created');
  assert.deepEqual(drive.files.map((f) => f.parents), [['appDataFolder']]);
  assert.equal(await port.read(GOOGLE_PLACE, name), '{"nota":"Aldea con herrería ñ"}');

  const again = await port.write(GOOGLE_PLACE, name, '{"nota":"otra"}');
  assert.deepEqual(again, { size: 15, mode: 'replaced' });
  assert.equal(drive.files.length, 1);
  assert.equal(await port.read(GOOGLE_PLACE, name), '{"nota":"otra"}');
});

test('si quedaron dos archivos propios, escribe en el más nuevo y borra el otro', async () => {
  const drive = fakeGoogleDrive();
  const name = syncFileName(A);
  drive.add(name, 'viejo');
  const newest = drive.add(name, 'nuevo');
  const { port } = connect(drive);
  await writeOwnFile(port, GOOGLE_PLACE, A, 'actual');
  assert.deepEqual(drive.files.map((f) => [f.id, f.text]), [[newest.id, 'actual']]);
});

test('la lista sigue todas las páginas', async () => {
  const drive = fakeGoogleDrive({ pageSize: 2 });
  for (let i = 0; i < 5; i++) drive.add(`otro-${i}.txt`, 'x');
  const { port } = connect(drive);
  assert.equal((await port.list(GOOGLE_PLACE)).length, 5);
});

test('si Google no acepta el acceso, pide otro una sola vez', async () => {
  const drive = fakeGoogleDrive({ accept: ['nuevo'] });
  const first = connect(drive, { tokens: ['vencido', 'nuevo'] });
  assert.deepEqual(await first.port.list(GOOGLE_PLACE), []);
  assert.deepEqual(first.asked, [null, 'vencido']);

  const second = connect(drive, { tokens: ['vencido', 'tampoco'] });
  await assert.rejects(second.port.list(GOOGLE_PLACE), { code: 'NO_ACCESS', message: GOOGLE_MESSAGES().NO_ACCESS });
  assert.deepEqual(second.asked, [null, 'vencido']);
});

test('sin permiso, access() dice que no; si es la conexión, falla para volver a intentar', async () => {
  const drive = fakeGoogleDrive();
  const without = (code) =>
    createGoogleDrivePort({
      fetch: drive.fetch,
      getToken: async () => {
        throw googleError(code);
      },
    });
  assert.equal(await without('NO_ACCESS').access(GOOGLE_PLACE), false);
  await assert.rejects(without('OFFLINE').access(GOOGLE_PLACE), { code: 'OFFLINE' });
});

test('cada problema de Google tiene un mensaje que se entiende', async () => {
  const cases = [
    [403, 'storageQuotaExceeded', 'FULL'],
    [403, 'userRateLimitExceeded', 'BUSY'],
    [403, 'accessNotConfigured', 'OFF'],
    [403, 'insufficientPermissions', 'NO_ACCESS'],
    [429, 'rateLimitExceeded', 'BUSY'],
    [500, 'backendError', 'BUSY'],
  ];
  for (const [status, reason, code] of cases) {
    const drive = fakeGoogleDrive();
    drive.failNext(/** @type {number} */ (status), /** @type {string} */ (reason));
    await assert.rejects(readFolder(connect(drive).port, GOOGLE_PLACE, A), { message: GOOGLE_MESSAGES()[code] }, `${status} ${reason}`);
  }
  const offline = createGoogleDrivePort({ getToken: async () => 'bueno', fetch: async () => Promise.reject(new TypeError('fetch failed')) });
  await assert.rejects(readFolder(offline, GOOGLE_PLACE, A), { message: GOOGLE_MESSAGES().OFFLINE });
});

test('readFolder separa lo propio de lo de los demás y salta lo que no es de la app', async () => {
  const drive = fakeGoogleDrive();
  drive.add(syncFileName(A), '{}');
  drive.add(syncFileName(B), 'esto no es un archivo de sincronización');
  drive.add('notas.txt', 'x');
  const { entries, own } = await readFolder(connect(drive).port, GOOGLE_PLACE, A);
  assert.deepEqual(own.map((f) => f.name), [syncFileName(A)]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].deviceId, B);
  assert.ok(entries[0].problem);
});

test('un archivo grande tiene su propio límite de tiempo; lo demás, el de siempre', async () => {
  const drive = fakeGoogleDrive();
  drive.add('grande.json', 'x');
  /** Internet lento para el contenido, no para la lista. */
  const slow = async (url, init) => {
    if (/alt=media|upload/.test(String(url))) {
      await new Promise((done, fail) => {
        const timer = setTimeout(done, 80);
        init.signal.addEventListener('abort', () => (clearTimeout(timer), fail(init.signal.reason)));
      });
    }
    return drive.fetch(url, init);
  };
  const { port } = connect({ fetch: slow }, { timeoutMs: 20 });
  await assert.rejects(port.read(GOOGLE_PLACE, 'grande.json'), { code: 'OFFLINE' });
  assert.equal(await port.read(GOOGLE_PLACE, 'grande.json', null, { timeoutMs: 5000 }), 'x');
  await assert.rejects(port.write(GOOGLE_PLACE, 'nuevo.json', 'y'), { code: 'OFFLINE' });
  assert.equal((await port.write(GOOGLE_PLACE, 'nuevo.json', 'y', { timeoutMs: 5000 })).mode, 'created');
  assert.equal((await port.write(GOOGLE_PLACE, 'nuevo.json', 'z', { timeoutMs: 5000 })).mode, 'replaced');
});

test('borra justo ese archivo; si ya no está, es lo mismo', async () => {
  const drive = fakeGoogleDrive();
  const old = drive.add('a.json', '1');
  const other = drive.add('a.json', '2');
  const { port } = connect(drive);
  const file = { id: old.id, name: 'a.json', size: 1, lastModified: 1 };
  await port.remove?.(GOOGLE_PLACE, file);
  await port.remove?.(GOOGLE_PLACE, file);
  assert.deepEqual(drive.files.map((f) => f.id), [other.id]);
  drive.failNext(500, 'backendError');
  await assert.rejects(async () => port.remove?.(GOOGLE_PLACE, { ...file, id: other.id }), { code: 'BUSY' });
});
