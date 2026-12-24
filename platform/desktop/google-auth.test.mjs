// El permiso de Google en la PC, con un Google de mentira: el navegador es una función que visita
// la dirección de vuelta, y el servidor de accesos responde como el de verdad.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { useLanguage } from '../../core/i18n/index.mjs';
import { GOOGLE_MESSAGES, GOOGLE_SCOPE } from '../../core/sync/index.mjs';
import { createFileVault, createGoogleAuth, readGoogleClient } from './google-auth.mjs';

const root = mkdtempSync(join(tmpdir(), 'atlas-google-'));
after(() => rmSync(root, { recursive: true, force: true }));

function memoryVault(text = null) {
  return { text, async read() { return this.text; }, async write(t) { this.text = t; }, async clear() { this.text = null; } };
}

/** `answer` cambia lo que responde el navegador; `reply`, lo que responde el servidor de accesos. */
function setup({ vault = memoryVault(), answer = (q) => ({ code: 'codigo', state: q.get('state') }), reply = null, loginLimitMs = 5000 } = {}) {
  const google = { asked: [], pages: [], challenge: null, count: 0, reply, offline: false };
  let clock = 1_000_000;
  const auth = createGoogleAuth({
    client: { id: 'cliente', secret: 'secreto' },
    vault,
    loginLimitMs,
    now: () => clock,
    open: async (address) => {
      const q = new URL(address).searchParams;
      google.query = q;
      const back = answer(q);
      if (!back) return;
      // Como el navegador: la visita llega después de que open() ya volvió.
      setTimeout(async () => {
        const res = await fetch(`${q.get('redirect_uri')}/?${new URLSearchParams(back)}`);
        google.pages.push({ status: res.status, text: await res.text() });
      }, 5);
    },
    fetch: /** @type {any} */ (async (_url, init) => {
      if (google.offline) throw new TypeError('fetch failed');
      const body = Object.fromEntries(init.body);
      google.asked.push(body);
      const given = google.reply?.(body);
      if (given) return Response.json(given.body, { status: given.status });
      return Response.json({
        access_token: `acceso-${++google.count}`,
        expires_in: 3600,
        ...(body.grant_type === 'authorization_code' ? { refresh_token: 'permiso', scope: GOOGLE_SCOPE } : {}),
      });
    }),
  });
  return { auth, google, vault, advance: (ms) => (clock += ms) };
}

test('conectar pide solo la carpeta oculta, con PKCE, y guarda el permiso', async () => {
  const { auth, google, vault } = setup();
  assert.equal(await auth.connect(), true);
  assert.equal(google.query.get('scope'), GOOGLE_SCOPE);
  assert.equal(google.query.get('code_challenge_method'), 'S256');
  assert.match(google.query.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+$/);
  const [asked] = google.asked;
  assert.equal(createHash('sha256').update(asked.code_verifier).digest('base64url'), google.query.get('code_challenge'));
  assert.equal(asked.redirect_uri, google.query.get('redirect_uri'));
  assert.equal(vault.text, 'permiso');
  assert.equal(await auth.getToken(), 'acceso-1');
  assert.equal(google.asked.length, 1, 'el acceso recién dado sirve sin pedir otro');
});

test('cancelar en el navegador no guarda nada ni es un error', async () => {
  const { auth, vault, google } = setup({ answer: (q) => ({ error: 'access_denied', state: q.get('state') }) });
  assert.equal(await auth.connect(), false);
  assert.equal(vault.text, null);
  assert.equal(google.asked.length, 0);
});

test('una visita con otro `state` no cuenta', async () => {
  const { auth, google, vault } = setup({ answer: () => ({ code: 'ajeno', state: 'otro' }), loginLimitMs: 300 });
  await assert.rejects(auth.connect(), /Se acabó el tiempo/);
  assert.equal(google.pages[0].status, 404);
  assert.equal(google.asked.length, 0);
  assert.equal(vault.text, null);
});

test('una visita con una ruta que no sirve no tira la app ni corta la espera', async () => {
  const { auth, google } = setup({ answer: () => null });
  const connected = auth.connect();
  await new Promise((r) => setTimeout(r, 50));
  const back = google.query.get('redirect_uri');
  assert.equal((await fetch(`${back}//`)).status, 404);
  const res = await fetch(`${back}/?${new URLSearchParams({ code: 'codigo', state: google.query.get('state') })}`);
  assert.equal(res.status, 200);
  assert.equal(await connected, true);
});

test('la página del navegador sale en el idioma de la app', async (t) => {
  t.after(() => useLanguage('es'));
  await useLanguage('pt-BR');
  const { auth, google } = setup();
  await auth.connect();
  while (!google.pages.length) await new Promise((r) => setTimeout(r, 5));
  assert.match(google.pages[0].text, /^<!doctype html><html lang="pt-BR">/);
});

test('tocar el botón otra vez deja sin efecto la espera anterior', async () => {
  let times = 0;
  const { auth } = setup({ answer: (q) => (++times === 1 ? null : { code: 'codigo', state: q.get('state') }) });
  const first = auth.connect();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(await auth.connect(), true);
  assert.equal(await first, false);
});

test('sin la casilla del permiso, no queda conectado y dice qué hacer', async () => {
  const { auth, vault } = setup({ reply: () => ({ status: 200, body: { access_token: 'a', refresh_token: 'p', scope: 'openid' } }) });
  await assert.rejects(auth.connect(), /deja marcada la casilla/);
  assert.equal(vault.text, null);
});

test('el acceso se renueva solo al vencer, o si Google lo rechaza, y un pedido sirve para todos', async () => {
  const { auth, google, advance } = setup({ vault: memoryVault('permiso') });
  assert.deepEqual(await Promise.all([auth.getToken(), auth.getToken()]), ['acceso-1', 'acceso-1']);
  assert.equal(google.asked.length, 1);
  assert.equal(google.asked[0].refresh_token, 'permiso');
  assert.equal(await auth.getToken({ rejected: 'acceso-1' }), 'acceso-2');
  advance(3600_000);
  assert.equal(await auth.getToken(), 'acceso-3');
});

test('si se quitó el permiso hay que conectar otra vez; sin internet, no', async () => {
  const { auth, google, vault } = setup({ vault: memoryVault('permiso') });
  google.offline = true;
  await assert.rejects(auth.getToken(), { code: 'OFFLINE' });
  google.offline = false;
  google.reply = () => ({ status: 503, body: {} });
  await assert.rejects(auth.getToken(), { code: 'BUSY' });
  google.reply = () => ({ status: 401, body: { error: 'invalid_client' } });
  await assert.rejects(auth.getToken(), { code: 'OFF' });
  assert.equal(vault.text, 'permiso', 'esos problemas pasan: el permiso se queda');
  google.reply = () => ({ status: 400, body: { error: 'invalid_grant' } });
  await assert.rejects(auth.getToken(), { code: 'NO_ACCESS', message: GOOGLE_MESSAGES().NO_ACCESS });
  assert.equal(vault.text, null);
});

test('desconectar olvida el permiso aquí y no le avisa a Google', async () => {
  const { auth, google, vault } = setup();
  await auth.connect();
  const before = google.asked.length;
  await auth.forget();
  assert.equal(vault.text, null);
  assert.equal(google.asked.length, before);
  await assert.rejects(auth.getToken(), { code: 'NO_ACCESS' });
});

test('el permiso queda cifrado en el disco; si no se puede cifrar, no se guarda', async () => {
  const path = join(root, 'google.json');
  const flip = (b) => Buffer.from(b.map((x) => x ^ 0x5a));
  const crypt = { isAsyncEncryptionAvailable: async () => true, encryptStringAsync: async (t) => flip(Buffer.from(t)), decryptStringAsync: async (b) => ({ result: flip(b).toString() }) };
  const vault = createFileVault(path, crypt);
  assert.equal(await vault.read(), null);
  await vault.write('permiso-de-prueba');
  assert.equal(readFileSync(path, 'utf8').includes('permiso-de-prueba'), false);
  assert.equal(await vault.read(), 'permiso-de-prueba');
  writeFileSync(path, 'dañado');
  assert.equal(await vault.read(), null);
  await vault.clear();
  await vault.clear();
  await assert.rejects(createFileVault(path, { ...crypt, isAsyncEncryptionAvailable: async () => false }).write('x'), /no puede guardar el permiso/);
  assert.equal(await vault.read(), null);
});

test('las credenciales se leen del .json de Google; sin él, null', () => {
  const path = join(root, 'cliente.json');
  assert.equal(readGoogleClient(path), null);
  writeFileSync(path, JSON.stringify({ web: { client_id: 'x' } }));
  assert.equal(readGoogleClient(path), null);
  writeFileSync(path, JSON.stringify({ installed: { client_id: 'x', client_secret: 'y' } }));
  assert.deepEqual(readGoogleClient(path), { id: 'x', secret: 'y' });
});
