// Service worker de la versión web (ADR 0028): la app abre sin internet y nunca mezcla dos versiones.
//
// app/web/vite.config.mjs pone abajo la lista de archivos de esta compilación, cada uno con su hash. Al
// instalar se descargan todos y se revisa cada uno: si alguno no coincide (GitHub Pages puede tardar unos
// minutos en servir la publicación completa) o falta internet, no se instala nada y se sigue con la versión
// de antes. Cada versión tiene su propia caché; la de antes se borra cuando la nueva toma su lugar.

const BUILD = /* __ATLAS_BUILD__ */ { id: '', version: '', files: {} };

// El origen de GitHub Pages lo comparten todos los sitios de la misma cuenta: solo se tocan estas.
const PREFIX = 'bedrock-atlas-app-';
const CACHE = PREFIX + BUILD.id;
const BASE = new URL('./', self.location.href);
const PAGE = 'index.html';

const urlOf = (file) => new URL(file, BASE).href;

async function hashOf(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Guarda la respuesta si es justo el archivo de esta versión. */
async function keep(cache, file, response) {
  if (!response?.ok) return false;
  const bytes = await response.arrayBuffer();
  if ((await hashOf(bytes)) !== BUILD.files[file]) return false;
  await cache.put(urlOf(file), new Response(bytes, { headers: { 'content-type': response.headers.get('content-type') ?? '' } }));
  return true;
}

async function install() {
  const cache = await caches.open(CACHE);
  const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  const get = async (file) => {
    if (await keep(cache, file, await cache.match(urlOf(file)))) return;
    // Lo que no cambió no se descarga otra vez.
    for (const name of old) if (await keep(cache, file, await (await caches.open(name)).match(urlOf(file)))) return;
    for (const mode of ['no-cache', 'reload']) if (await keep(cache, file, await fetch(urlOf(file), { cache: mode }))) return;
    throw new Error(`No coincide con esta versión: ${file}`);
  };
  const pending = Object.keys(BUILD.files);
  const lane = async () => {
    while (pending.length) await get(pending.shift());
  };
  try {
    await Promise.all(Array.from({ length: 6 }, lane));
  } catch (error) {
    pending.length = 0;
    await caches.delete(CACHE);
    throw error;
  }
}

self.addEventListener('install', (event) => event.waitUntil(install()));

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)))),
  );
});

self.addEventListener('message', (event) => {
  const { type, entry } = event.data ?? {};
  if (type === 'version') event.ports[0]?.postMessage({ version: BUILD.version });
  // Solo cuando el usuario lo pide (app/web/updates.mjs).
  if (type === 'activate') self.skipWaiting();
  // La página que se abrió antes de que hubiera service worker, si es de esta misma versión.
  if (type === 'claim' && fileOf(entry) in BUILD.files) event.waitUntil(self.clients.claim());
});

/** El archivo de la app que pide una dirección, null si no es de la app. La raíz es ''. */
function fileOf(address) {
  const url = new URL(address, BASE);
  return url.origin === BASE.origin && url.pathname.startsWith(BASE.pathname) ? url.pathname.slice(BASE.pathname.length) : null;
}

async function respond(file, request) {
  const saved = await (await caches.open(CACHE)).match(urlOf(file));
  return saved ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const file = fileOf(request.url);
  if (request.mode === 'navigate' && (file === '' || file === PAGE)) event.respondWith(respond(PAGE, request));
  else if (file in BUILD.files) event.respondWith(respond(file, request));
});
