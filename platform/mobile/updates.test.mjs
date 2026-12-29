// El aviso de versión nueva en Android, con respuestas de GitHub de mentira (ADR 0035).

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { LATEST_RELEASE_URL } from '../../core/api/releases.mjs';
import { createMobileServices } from './services.mjs';
import { openMemoryDatabase } from './sqlite.mjs';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const OFFLINE = /parece que no hay conexión a internet/;

let sqlite3;
before(async () => {
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
});

const release = (version, apk = true) => Response.json({ tag_name: `v${version}`, assets: apk ? [{ name: `Bedrock-Atlas-${version}.apk`, state: 'uploaded' }] : [] });

/** Un GitHub de mentira: `reply` es lo que contesta y `calls`, lo que se le pidió. */
function fakeReleases(reply) {
  const github = { reply, calls: [], fetch: async (url, init) => (github.calls.push({ url, init }), github.reply()) };
  return github;
}

/** La app instalada, con la versión `appVersion`. Con la misma `db`, es la misma app al abrirla otra vez. */
async function phone(github, { appVersion = '0.13.0', db = openMemoryDatabase(sqlite3), at = Date.parse('2026-12-26T12:00:00Z') } = {}) {
  const clock = { at };
  const { updates, settings } = await createMobileServices({ db, appVersion, now: () => new Date(clock.at), getEngine: async () => ({ versions: [] }), releases: github?.fetch ?? null });
  return { updates, settings, db, clock };
}

/** Espera a que termine la búsqueda que empezó sola. */
async function settled(updates) {
  for (let i = 0; i < 50; i++) {
    const status = await updates.status();
    if (status.state !== 'checking' && !status.searching) return status;
    await new Promise((done) => setImmediate(done));
  }
  throw new Error('la búsqueda no termina');
}

test('al abrir busca sola y avisa de la versión nueva', async () => {
  const github = fakeReleases(() => release('0.14.0'));
  const { updates } = await phone(github);
  assert.equal((await updates.status()).state, 'checking');
  assert.deepEqual(await settled(updates), { state: 'published', currentVersion: '0.13.0', version: '0.14.0', progress: null, checkedAt: '2026-12-26T12:00:00.000Z', error: null });
  assert.equal(github.calls.length, 1);
  const [{ url, init }] = github.calls;
  assert.equal(url, LATEST_RELEASE_URL);
  assert.deepEqual([init.method, init.body, init.credentials, init.referrerPolicy], [undefined, undefined, 'omit', 'no-referrer'], 'no manda nada de la persona');
});

test('pregunta como mucho una vez al día, aunque la app se cierre y se abra', async () => {
  const github = fakeReleases(() => release('0.13.0'));
  const first = await phone(github);
  await first.updates.status();
  assert.equal((await settled(first.updates)).state, 'none');

  const again = await phone(github, { db: first.db, at: first.clock.at + 5 * HOUR });
  assert.equal((await again.updates.status()).state, 'none');
  assert.equal(github.calls.length, 1);

  github.reply = () => release('0.13.1');
  again.clock.at += DAY;
  await again.updates.status();
  assert.equal((await settled(again.updates)).version, '0.13.1');
  assert.equal(github.calls.length, 2);
});

test('encontró la 0.17 y después salió la 0.18: al pasar una hora avisa de la 0.18', async () => {
  const github = fakeReleases(() => release('0.17.0'));
  const first = await phone(github, { appVersion: '0.16.0' });
  await first.updates.status();
  assert.equal((await settled(first.updates)).version, '0.17.0');

  github.reply = () => release('0.18.0');
  const again = await phone(github, { db: first.db, appVersion: '0.16.0', at: first.clock.at + HOUR - 1 });
  assert.equal((await again.updates.status()).searching, undefined);
  assert.equal(github.calls.length, 1, 'todavía no pasa una hora');

  again.clock.at += 1;
  const meanwhile = await again.updates.status();
  assert.deepEqual([meanwhile.state, meanwhile.version, meanwhile.searching], ['published', '0.17.0', true], 'el aviso no se quita mientras busca');
  const found = await settled(again.updates);
  assert.deepEqual([found.state, found.version, found.searching, found.error], ['published', '0.18.0', undefined, null]);
  assert.equal(github.calls.length, 2);

  again.clock.at += HOUR - 1;
  await again.updates.status();
  assert.equal(github.calls.length, 2, 'como mucho una vez por hora');
});

test('con una versión ya encontrada, «Buscar ahora» busca otra vez, y sin internet lo dice sin quitar el aviso', async () => {
  const github = fakeReleases(() => release('0.17.0'));
  const { updates, settings, clock } = await phone(github, { appVersion: '0.16.0' });
  await settings.set({ checkUpdates: false });
  await updates.check();

  github.reply = () => Promise.reject(new TypeError('Failed to fetch'));
  const offline = await updates.check();
  assert.deepEqual([offline.state, offline.version], ['published', '0.17.0']);
  assert.match(offline.error, OFFLINE);

  clock.at += DAY;
  await updates.status();
  assert.equal(github.calls.length, 2, 'con «Buscar al abrir» apagado no busca sola');

  github.reply = () => release('0.18.0');
  const found = await updates.check();
  assert.deepEqual([found.state, found.version, found.error], ['published', '0.18.0', null]);
});

test('el aviso sigue sin internet y se quita al instalar esa versión', async () => {
  const github = fakeReleases(() => release('0.14.0'));
  const first = await phone(github);
  await first.updates.check();

  github.reply = () => Promise.reject(new TypeError('Failed to fetch'));
  const offline = await phone(github, { db: first.db, at: first.clock.at + 3 * DAY });
  for (let i = 0; i < 3; i++) assert.equal((await settled(offline.updates)).version, '0.14.0');
  assert.equal(github.calls.length, 2, 'si falla, no insiste');

  const updated = await phone(github, { db: first.db, appVersion: '0.14.0', at: first.clock.at + HOUR });
  assert.equal((await updated.updates.status()).state, 'none');
});

test('con «Buscar al abrir» apagado no pregunta nada, salvo con «Buscar ahora»', async () => {
  const github = fakeReleases(() => release('0.14.0'));
  const { updates, settings } = await phone(github);
  await settings.set({ checkUpdates: false });
  assert.equal((await updates.status()).state, 'disabled');
  assert.equal(github.calls.length, 0);
  assert.equal((await updates.check()).version, '0.14.0');
});

test('sin internet o con una respuesta rara lo dice en una línea, y después se recupera', async () => {
  const github = fakeReleases(() => Promise.reject(new TypeError('Failed to fetch')));
  const { updates, clock } = await phone(github);
  const offline = await updates.check();
  assert.equal(offline.state, 'error');
  assert.match(offline.error, OFFLINE);

  for (const reply of [() => new Response('{}', { status: 403 }), () => new Response('<html>'), () => Response.json({ tag_name: 'v9' })]) {
    github.reply = reply;
    const status = await updates.check();
    assert.equal(status.state, 'error');
    assert.doesNotMatch(status.error, OFFLINE);
    assert.equal(status.checkedAt, null);
  }

  github.reply = () => release('0.14.0');
  assert.equal((await updates.status()).state, 'error', 'acaba de fallar: espera un rato');
  clock.at += 2 * HOUR;
  assert.equal((await settled(updates)).state, 'published');
});

test('una versión que todavía no tiene su APK no se anuncia, ni una más vieja', async () => {
  for (const reply of [() => release('0.14.0', false), () => release('0.12.9'), () => release('0.9.0')]) {
    const { updates } = await phone(fakeReleases(reply));
    const status = await updates.check();
    assert.deepEqual([status.state, status.version], ['none', null]);
  }
  const { updates } = await phone(fakeReleases(() => release('0.13.10')), { appVersion: '0.13.9' });
  assert.equal((await updates.check()).version, '0.13.10', 'se comparan como números');
});

test('dos búsquedas a la vez son una sola', async () => {
  const github = fakeReleases(() => release('0.14.0'));
  const { updates } = await phone(github);
  await Promise.all([updates.status(), updates.check(), updates.check()]);
  assert.equal(github.calls.length, 1);
});

test('en el navegador no se busca', async () => {
  const { updates } = await phone(null);
  assert.equal((await updates.status()).state, 'unsupported');
  assert.equal((await updates.check()).state, 'unsupported');
});
