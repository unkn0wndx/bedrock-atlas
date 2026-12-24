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
/** Dentro de la caché, qué versión está en uso. No es un archivo de la app: nunca se sirve. */
const IN_USE = new URL('.version-en-uso', BASE).href;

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

/** Consigue un archivo de esta versión: de otra caché si no cambió, o de la red. */
async function fetchFile(cache, file, others) {
  for (const name of others) if (await keep(cache, file, await (await caches.open(name)).match(urlOf(file)))) return;
  for (const mode of ['no-cache', 'reload']) if (await keep(cache, file, await fetch(urlOf(file), { cache: mode }))) return;
  throw new Error(`No coincide con esta versión: ${file}`);
}

/** Corre `work` con cada archivo, de a seis. */
async function eachFile(work) {
  const pending = Object.keys(BUILD.files);
  const lane = async () => {
    while (pending.length) await work(pending.shift());
  };
  try {
    await Promise.all(Array.from({ length: 6 }, lane));
  } catch (error) {
    pending.length = 0;
    throw error;
  }
}

const otherCaches = async () => (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);

/** ¿La versión `a` es anterior a la `b`? */
function isOlder(a, b) {
  const [x, y] = [a, b].map((version) => version.split('.').map((n) => parseInt(n, 10) || 0));
  const at = [0, 1, 2].find((i) => (x[i] ?? 0) !== (y[i] ?? 0));
  return at !== undefined && (x[at] ?? 0) < (y[at] ?? 0);
}

/** Anota en su caché qué versión está en uso. */
const markInUse = async () => (await caches.open(CACHE)).put(IN_USE, new Response(BUILD.version));

/** ¿Ya se usa una versión más nueva que esta? Regresar podría dejar los datos sin abrir. */
async function newerInUse(others) {
  for (const name of others) {
    const version = await (await (await caches.open(name)).match(IN_USE))?.text();
    if (version && isOlder(BUILD.version, version)) return true;
  }
  return false;
}

/**
 * Le dice a cada página abierta que esta versión no se instala por ser anterior. Espera a que lo reciba: si no,
 * la página podría enterarse antes de que se descartó y creer que falló la descarga.
 */
async function tellOlder() {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const told = pages
    .filter((page) => page.url.startsWith(BASE.href))
    .map(
      (page) =>
        new Promise((resolve) => {
          const { port1, port2 } = new MessageChannel();
          const done = () => {
            clearTimeout(timer);
            port1.close();
            resolve();
          };
          const timer = setTimeout(done, 1_000); // una página dormida no contesta
          port1.onmessage = done;
          page.postMessage({ type: 'older' }, [port2]);
        }),
    );
  await Promise.all(told);
}

async function install() {
  const others = await otherCaches();
  if (await newerInUse(others)) {
    await tellOlder();
    throw new Error(`Es una versión anterior: ${BUILD.version}`);
  }
  const cache = await caches.open(CACHE);
  try {
    await eachFile(async (file) => {
      if (!(await keep(cache, file, await cache.match(urlOf(file))))) await fetchFile(cache, file, others);
    });
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

/**
 * El navegador puede borrar la caché y dejar el service worker, que no se instala otra vez hasta la versión
 * siguiente. Descarga lo que falte de esta misma versión; lo que ya está no se toca. true si quedó completa.
 */
async function repair() {
  try {
    const cache = await caches.open(CACHE);
    const others = await otherCaches();
    await eachFile(async (file) => {
      if (!(await cache.match(urlOf(file)))) await fetchFile(cache, file, others);
    });
    await markInUse();
    return true;
  } catch {
    return false; // sin internet, o la página ya sirve otra versión
  }
}

self.addEventListener('install', (event) => event.waitUntil(install()));

async function activate() {
  for (const name of await otherCaches()) await caches.delete(name);
  await markInUse().catch(() => {}); // sin espacio: se anota al revisar los archivos
}

self.addEventListener('activate', (event) => event.waitUntil(activate()));

self.addEventListener('message', (event) => {
  const { type, entry } = event.data ?? {};
  // `mine`: ¿la página que pregunta es de esta misma versión?
  if (type === 'version') event.ports[0]?.postMessage({ version: BUILD.version, mine: fileOf(entry) in BUILD.files });
  if (type === 'repair') event.waitUntil(repair().then((ok) => event.ports[0]?.postMessage({ ok })));
  // Solo cuando el usuario lo pide, o si la página ya es de esta versión (app/web/updates.mjs).
  if (type === 'activate') self.skipWaiting();
  // La página que se abrió sin pasar por este service worker, si es de esta misma versión.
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
