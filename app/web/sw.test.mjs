// El service worker (sw.js) con cachés y red de mentira, relleno como lo deja la compilación.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { fillServiceWorker, webHtml } from './vite.config.mjs';

const SOURCE = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
const BASE = 'https://ejemplo.test/bedrock-atlas/app/';
const hash = (text) => createHash('sha256').update(text).digest('hex');

function fakeCaches() {
  const stores = new Map();
  return {
    stores,
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { match: async (url) => store.get(url)?.clone(), put: async (url, response) => void store.set(url, response) };
    },
  };
}

/** Una versión de la app instalándose. `site` es lo que sirve la página: { archivo: texto }. */
function load({ version, files, site, caches }) {
  const listeners = {};
  const fetched = [];
  const calls = [];
  const self = {
    location: { href: `${BASE}sw.js` },
    addEventListener: (name, fn) => (listeners[name] = fn),
    skipWaiting: () => calls.push('skipWaiting'),
    clients: {
      claim: async () => void calls.push('claim'),
      matchAll: async () => [{ url: BASE, postMessage: (m, [port]) => setTimeout(() => (calls.push(m.type), port.postMessage(true)), 20) }],
    },
  };
  const fetch = async (request) => {
    const url = typeof request === 'string' ? request : request.url;
    fetched.push(url.replace(BASE, ''));
    const body = site[url.replace(BASE, '')];
    return new Response(body ?? '404', { status: body === undefined ? 404 : 200, headers: { 'content-type': 'text/plain' } });
  };
  const code = fillServiceWorker(SOURCE, Object.fromEntries(Object.entries(files).map(([name, text]) => [name, hash(text)])), version);
  vm.runInNewContext(code, { self, caches, fetch, crypto, URL, Response, Uint8Array, Array, Object, Promise, Error, MessageChannel, setTimeout, clearTimeout });
  const run = async (name, event = {}) => {
    let done;
    listeners[name]({ waitUntil: (p) => (done = p), respondWith: (p) => (done = p), ...event });
    return done;
  };
  const get = (url, mode = 'no-cors') => run('fetch', { request: { method: 'GET', url: new URL(url, BASE).href, mode } });
  return { run, get, fetched, calls };
}

const V1 = { 'index.html': 'página 1', 'assets/a.js': 'igual', 'assets/b-1.js': 'uno' };
const V2 = { 'index.html': 'página 2', 'assets/a.js': 'igual', 'assets/b-2.js': 'dos' };

test('guarda la versión completa y la sirve sin internet, también con ?datos en la dirección', async () => {
  const caches = fakeCaches();
  const sw = load({ version: '1', files: V1, site: V1, caches });
  await sw.run('install');
  sw.fetched.length = 0;
  assert.equal(await (await sw.get('', 'navigate')).text(), 'página 1');
  assert.equal(await (await sw.get('index.html?x=1', 'navigate')).text(), 'página 1');
  assert.equal(await (await sw.get('assets/b-1.js')).text(), 'uno');
  assert.deepEqual(sw.fetched, []);
  // Lo que no es de la app no se toca: el resto del sitio, y otros sitios de la misma cuenta.
  for (const url of ['../', '../privacy/', 'https://ejemplo.test/otro/', 'otra-pagina']) assert.equal(await sw.get(url, 'navigate'), undefined, url);
});

test('la versión nueva se guarda aparte, sin descargar lo que no cambió ni tomar el control', async () => {
  const caches = fakeCaches();
  const old = load({ version: '1', files: V1, site: V1, caches });
  await old.run('install');
  const next = load({ version: '2', files: V2, site: V2, caches });
  await next.run('install');
  assert.deepEqual(next.fetched.sort(), ['assets/b-2.js', 'index.html']);
  assert.equal(caches.stores.size, 2);
  assert.deepEqual(next.calls, []);
  assert.equal(await (await old.get('', 'navigate')).text(), 'página 1', 'la abierta sigue con lo suyo');

  caches.stores.set('de-otro-sitio', new Map());
  await next.run('activate');
  assert.equal(caches.stores.size, 2, 'se borra la anterior y no la de otro sitio');
  assert.ok(caches.stores.has('de-otro-sitio'));
});

test('si un archivo no coincide o falta, no se instala nada', async () => {
  for (const site of [{ ...V2, 'index.html': 'página 1' }, { ...V2, 'assets/b-2.js': undefined }]) {
    const caches = fakeCaches();
    await load({ version: '1', files: V1, site: V1, caches }).run('install');
    const next = load({ version: '2', files: V2, site, caches });
    await assert.rejects(next.run('install'), /No coincide/);
    assert.equal(caches.stores.size, 1);
  }
});

/** Le pide al service worker que descargue lo que falte. */
async function repair(sw) {
  const replies = [];
  await sw.run('message', { data: { type: 'repair' }, ports: [{ postMessage: (m) => replies.push(m.ok) }] });
  return replies[0];
}

test('si el navegador borró la caché, descarga lo que falta de su versión y nada más', async () => {
  const caches = fakeCaches();
  const site = { ...V1 };
  const sw = load({ version: '1', files: V1, site, caches });
  await sw.run('install');
  await sw.run('activate');
  sw.fetched.length = 0;
  assert.equal(await repair(sw), true);
  assert.deepEqual(sw.fetched, [], 'completa: no descarga nada');

  caches.stores.clear();
  assert.equal(await repair(sw), true);
  assert.deepEqual(sw.fetched.sort(), Object.keys(V1).sort());
  sw.fetched.length = 0;
  assert.equal(await (await sw.get('', 'navigate')).text(), 'página 1');
  assert.deepEqual(sw.fetched, []);

  // La página ya sirve otra versión: no se mezclan.
  caches.stores.clear();
  for (const file of Object.keys(site)) delete site[file];
  Object.assign(site, V2);
  assert.equal(await repair(sw), false);
  const texts = await Promise.all([...caches.stores.values()].flatMap((store) => [...store.values()]).map((r) => r.clone().text()));
  assert.ok(!texts.includes('página 2'));
});

test('no se instala una versión anterior a la que se usa, y la misma publicada otra vez sí', async () => {
  const caches = fakeCaches();
  const used = load({ version: '0.10.0', files: V2, site: V2, caches });
  await used.run('install');
  await used.run('activate');
  const past = load({ version: '0.9.1', files: V1, site: V1, caches });
  await assert.rejects(past.run('install'), /versión anterior/);
  assert.deepEqual(past.calls, ['older'], 'se lo dice a la página');
  assert.deepEqual(past.fetched, []);
  assert.equal(caches.stores.size, 1);
  await load({ version: '0.10.0', files: V1, site: V1, caches }).run('install');
  assert.equal(caches.stores.size, 2);
});

test('solo activa la nueva si se le pide, y solo toma una página de su versión', async () => {
  const sw = load({ version: '2', files: V2, site: V2, caches: fakeCaches() });
  await sw.run('message', { data: { type: 'claim', entry: `${BASE}assets/b-1.js` } });
  assert.deepEqual(sw.calls, []);
  await sw.run('message', { data: { type: 'claim', entry: `${BASE}assets/b-2.js` } });
  await sw.run('message', { data: { type: 'activate' } });
  assert.deepEqual(sw.calls, ['claim', 'skipWaiting']);
  const replies = [];
  await sw.run('message', { data: { type: 'version', entry: `${BASE}assets/b-2.js` }, ports: [{ postMessage: (m) => replies.push(m) }] });
  await sw.run('message', { data: { type: 'version', entry: `${BASE}assets/b-1.js` }, ports: [{ postMessage: (m) => replies.push(m) }] });
  assert.deepEqual(replies.map((m) => [m.version, m.mine]), [['2', true], ['2', false]]);
});

test('la página de la web sale de la de ui/, y avisa si esa cambió', () => {
  const html = webHtml(readFileSync(new URL('../../ui/index.html', import.meta.url), 'utf8'));
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /rel="apple-touch-icon"/);
  assert.doesNotMatch(html, /noindex/, 'los buscadores la pueden mostrar');
  assert.throws(() => webHtml('<html></html>'), /ui\/index\.html cambió/);
});

test('el manifiesto se puede instalar desde una subcarpeta', () => {
  const manifest = JSON.parse(readFileSync(new URL('./public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  for (const path of [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)]) assert.doesNotMatch(path, /^\/|:/, 'relativo');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192') && manifest.icons.some((i) => i.sizes === '512x512') && manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const { src } of manifest.icons) assert.ok(readFileSync(new URL(`./public/${src.replace('./', '')}`, import.meta.url)).length > 0);
});
