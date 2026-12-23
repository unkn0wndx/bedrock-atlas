// Prueba para el ADR 0019: ¿dos clientes de OAuth del mismo proyecto de Google ven los mismos
// archivos de Drive? De eso depende que la PC y el teléfono (que usan clientes distintos) se
// puedan sincronizar sin que el usuario elija una carpeta.
//
//   node scripts/google-drive-check.mjs "C:\ruta\cliente-a.json" "C:\ruta\cliente-b.json"
//
// Los dos .json son clientes "Desktop app" del mismo proyecto, descargados al crearlos. No van en
// el repo. El programa abre el navegador dos veces para dar permiso, crea dos archivos de prueba
// con el primero, busca los dos con el segundo y los borra. Los accesos solo viven en memoria.
//
// No es parte de la app: se borra cuando el ADR 0019 quede decidido.

import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const SCOPES = ['https://www.googleapis.com/auth/drive.appdata', 'https://www.googleapis.com/auth/drive.file'];
const GOOGLE = Object.freeze({
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  api: 'https://www.googleapis.com',
});
const LOGIN_LIMIT_MS = 5 * 60_000;
/** Drive puede tardar unos segundos en mostrar en la lista lo recién creado. */
const LIST_TRIES = 5;

/** Lee el .json de un cliente de escritorio. */
export function readClient(path) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`No se pudo leer ${path}: ${error.message}`, { cause: error });
  }
  const c = raw?.installed;
  if (!c?.client_id) throw new Error(`${path} no es de un cliente de tipo "Desktop app".`);
  return { id: c.client_id, secret: c.client_secret ?? null, project: c.project_id ?? null };
}

function openInBrowser(url) {
  // Sin pasar por cmd: la dirección lleva "&".
  const [command, args] =
    process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

/** Espera la respuesta de Google en 127.0.0.1. Solo acepta la que trae nuestro `state`. */
function listenForCode(state) {
  let settle;
  const code = new Promise((resolve, reject) => (settle = { resolve, reject }));
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const ours = url.pathname === '/' && url.searchParams.get('state') === state;
    res.writeHead(ours ? 200 : 404, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' });
    res.end(ours ? 'Listo. Ya puedes cerrar esta pestaña y volver a la terminal.' : '');
    if (!ours) return;
    const error = url.searchParams.get('error');
    if (error) settle.reject(new Error(error === 'access_denied' ? 'No se dio el permiso en el navegador.' : `Google respondió: ${error}`));
    else settle.resolve(url.searchParams.get('code'));
  });
  const timer = setTimeout(() => settle.reject(new Error('Pasaron 5 minutos sin respuesta del navegador.')), LOGIN_LIMIT_MS);
  code.catch(() => {}).finally(() => {
    clearTimeout(timer);
    server.close();
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ redirect: `http://127.0.0.1:${server.address().port}`, code }));
  });
}

/** Pide permiso en el navegador y devuelve el acceso, que solo se usa en memoria. */
async function signIn(client, { google, open, log }) {
  const verifier = randomBytes(48).toString('base64url');
  const state = randomUUID();
  const { redirect, code } = await listenForCode(state);
  const url = `${google.auth}?${new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirect,
    response_type: 'code',
    scope: SCOPES.join(' '),
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'consent select_account',
  })}`;
  log(`  Si el navegador no se abre, copia esta dirección:\n  ${url}`);
  open(url);

  const res = await fetch(google.token, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: client.id,
      ...(client.secret ? { client_secret: client.secret } : {}),
      code: await code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirect,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google no dio el acceso (${res.status}): ${body.error_description ?? body.error ?? 'sin detalle'}`);
  const missing = SCOPES.filter((s) => !String(body.scope ?? '').split(' ').includes(s));
  if (missing.length) throw new Error('Faltó marcar algún permiso en el navegador. Vuelve a correr la prueba y acepta los dos.');
  return body.access_token;
}

function drive(token, { google }) {
  const call = async (path, init = {}) => {
    const res = await fetch(`${google.api}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } });
    if (res.status === 204) return null;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Drive respondió ${res.status}: ${body.error?.message ?? 'sin detalle'}`);
    return body;
  };
  return {
    create: (name, parents) =>
      call('/drive/v3/files?fields=id', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'text/plain', ...(parents ? { parents } : {}) }),
      }),
    find: async (name, spaces) => {
      const query = new URLSearchParams({ q: `name = '${name}' and trashed = false`, spaces, fields: 'files(id)' });
      return (await call(`/drive/v3/files?${query}`)).files.length > 0;
    },
    remove: (id) => call(`/drive/v3/files/${id}`, { method: 'DELETE' }),
  };
}

/**
 * @returns {Promise<{ hidden: boolean, visible: boolean }>} si el segundo cliente ve lo que creó
 *   el primero en la carpeta oculta de la app (drive.appdata) y en Mi unidad (drive.file)
 */
export async function checkSharedFiles([a, b], { google = GOOGLE, open = openInBrowser, log = console.log, wait = 2000 } = {}) {
  if (a.id === b.id) throw new Error('Los dos archivos son del mismo cliente. Crea dos clientes distintos en el mismo proyecto.');
  if (a.project !== b.project) throw new Error(`Los clientes son de proyectos distintos (${a.project} y ${b.project}). Tienen que ser del mismo.`);
  const ctx = { google, open, log };
  log('1/3  Da permiso al primer cliente en el navegador.');
  const first = drive(await signIn(a, ctx), ctx);
  log('2/3  Da permiso al segundo, con la misma cuenta de Google.');
  const second = drive(await signIn(b, ctx), ctx);

  log('3/3  Creando y buscando los archivos de prueba...');
  const name = `bedrock-atlas-prueba-${randomUUID()}.txt`;
  const created = [];
  /** Lo busca varias veces con el segundo. Si no sale, revisa que el primero sí lo vea. */
  const isShared = async (spaces) => {
    for (let i = 0; i < LIST_TRIES; i++) {
      if (await second.find(name, spaces)) return true;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    if (!(await first.find(name, spaces))) throw new Error('Ni el primer cliente ve su propio archivo: la prueba no sirve. Vuelve a correrla.');
    return false;
  };
  try {
    created.push((await first.create(name, ['appDataFolder'])).id);
    created.push((await first.create(name)).id);
    return { hidden: await isShared('appDataFolder'), visible: await isShared('drive') };
  } finally {
    for (const id of created) {
      await first.remove(id).catch(() => log(`  No se pudo borrar un archivo de prueba. Si lo ves en tu Drive, bórralo: ${name}`));
    }
  }
}

async function main(paths) {
  if (paths.length !== 2) throw new Error('Uso: node scripts/google-drive-check.mjs "cliente-a.json" "cliente-b.json"');
  const { hidden, visible } = await checkSharedFiles(paths.map(readClient));
  const say = (shared) => (shared ? 'SÍ la ve el otro cliente' : 'NO la ve el otro cliente');
  console.log(`\nCarpeta oculta de la app (drive.appdata): ${say(hidden)}`);
  console.log(`Archivo normal en Mi unidad (drive.file):  ${say(visible)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`\nNo se pudo terminar la prueba. ${error.message}`);
    process.exitCode = 1;
  });
}
