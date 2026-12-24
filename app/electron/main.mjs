// Proceso principal de Electron.
//
// - Abre una sola ventana segura (contextIsolation, sandbox, sin nodeIntegration).
// - En desarrollo carga el servidor de Vite (ATLAS_DEV_SERVER_URL); si no, la UI compilada
//   de dist-ui/ por el protocolo app://atlas (así fetch, WASM y workers tienen un origen propio).
// - Responde cada método de core/api/contract.mjs por IPC con los servicios de
//   platform/desktop/services.mjs. Solo en desarrollo, si ese archivo no carga, usa la versión
//   en memoria; la app instalada nunca (ADR 0005).
// - Los diálogos, el Explorador y las actualizaciones (app/electron/updater.mjs) los responde
//   este proceso: MAIN_HANDLERS.
// - Al cerrar, llama a services.onQuit() (archivo de sincronización y respaldo automático) con un
//   tiempo máximo (app/electron/quit.mjs).
// - Fuera de la prueba de humo, arranca la sincronización en segundo plano (ADR 0009) y la revisión
//   de respaldos con la app abierta (ADR 0015).
// - Si atlas.db está dañada, pregunta qué hacer (app/electron/recover-database.mjs, ADR 0015).
//
// Modos:
//   npm run dev     ATLAS_DEV_SERVER_URL=http://localhost:5173/  (lo pone app/electron/dev.mjs)
//   npm run start   UI compilada
//   npm run smoke   --smoke: ventana oculta, revisa window.atlas y sale con 0 o 1
//   npm run dist    instalador en release/; la app instalada corre desde resources/app.asar
//   ATLAS_MOCK=1    fuerza los datos de ejemplo en memoria (solo en desarrollo)
//   ATLAS_GOOGLE_CLIENT=<ruta>  las credenciales de Google para probar «Conectar con Google» en desarrollo (ADR 0019)

import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, safeStorage, session, shell } from 'electron';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { API_METHODS } from '../../core/api/contract.mjs';
import { createQuitFlow } from './quit.mjs';
import { openWithRecovery } from './recover-database.mjs';
import { createUpdater } from './updater.mjs';
import { resolveLanguage, t, useLanguage } from '../../core/i18n/index.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const DIST_UI = join(ROOT, 'dist-ui');
const SERVICES_FILE = join(ROOT, 'platform', 'desktop', 'services.mjs');
const RECOVERY_FILE = join(ROOT, 'platform', 'desktop', 'recovery.mjs');
const GOOGLE_AUTH_FILE = join(ROOT, 'platform', 'desktop', 'google-auth.mjs');
/** Las credenciales de Google de la app instalada: las pone scripts/google-client.mjs al compilar. */
const GOOGLE_CLIENT_FILE = join(ROOT, 'platform', 'desktop', 'google-client.json');
const PRELOAD = join(HERE, 'preload.cjs');

/** Solo en desarrollo: la página que se carga recibe todo window.atlas. */
const DEV_URL = app.isPackaged ? null : process.env.ATLAS_DEV_SERVER_URL || null;
const SMOKE = process.argv.includes('--smoke');
const FORCE_MOCK = process.env.ATLAS_MOCK === '1';

const APP_SCHEME = 'app';
const APP_ORIGIN = 'app://atlas';
// Igual que appId en electron-builder.yml: los accesos directos del instalador lo llevan, y así
// Windows agrupa la ventana abierta con el ícono anclado en la barra de tareas.
const APP_USER_MODEL_ID = 'io.github.unkn0wndx.bedrockatlas';
const QUIT_TIMEOUT_MS = 10_000;
const SMOKE_TIMEOUT_MS = 45_000;
/** Si la ventana se cae dos veces en este tiempo, recargarla sola no sirve: se le pregunta al usuario. */
const CRASH_AGAIN_MS = 60_000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// La prueba de humo nunca toca los datos reales: usa una carpeta temporal.
const SMOKE_PREFIX = 'bedrock-atlas-smoke-';
const smokeDataDir = SMOKE ? mkdtempSync(join(tmpdir(), SMOKE_PREFIX)) : null;
if (smokeDataDir) {
  app.setPath('userData', smokeDataDir);
  removeOldSmokeDirs();
}

protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

if (process.platform === 'win32' && app.isPackaged) app.setAppUserModelId(APP_USER_MODEL_ID);

/** @type {any} */
let services = null;
let servicesKind = 'none';
/** @type {BrowserWindow|null} */
let mainWindow = null;
/** @type {ReturnType<typeof createUpdater>|null} */
let updater = null;
/** Carga la interfaz en la ventana; null mientras la app todavía se está abriendo. */
let loadUi = /** @type {(() => void)|null} */ (null);

const quitFlow = createQuitFlow({
  onQuit: () => services?.onQuit?.(),
  quit: () => app.quit(),
  timeoutMs: QUIT_TIMEOUT_MS,
});

if (!SMOKE && !app.requestSingleInstanceLock()) {
  // Ya hay una ventana abierta: la otra instancia la trae al frente.
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      focusMainWindow();
    } else if (loadUi && quitFlow.reopen()) {
      // La ventana ya se cerró y se está terminando el respaldo: en vez de salir, se abre otra vez.
      openMainWindow();
      loadUi();
    }
  });
  hardenWebContents();
  setupQuit();
  app.whenReady().then(start).catch((err) => fatal(err));
}

async function start() {
  if (!DEV_URL) Menu.setApplicationMenu(null);
  registerAppProtocol();
  restrictPermissions();

  const url = DEV_URL ?? `${APP_ORIGIN}/index.html`;
  if (!DEV_URL && !existsSync(join(DIST_UI, 'index.html'))) {
    throw new Error(t('No existe dist-ui/index.html. Compila la interfaz con "npm run build:ui".'));
  }

  const dataDir = app.getPath('userData');
  // El del sistema mientras se abren los ajustes: abrir los datos puede preguntar algo.
  await followLanguage();
  ({ services, kind: servicesKind } = await loadServices(dataDir));
  if (!services) {
    // Los datos están dañados y el usuario prefirió cerrar sin tocar nada.
    app.quit();
    return;
  }
  await followLanguage();
  updater = createUpdater({
    currentVersion: app.getVersion(),
    // Solo la app instalada se actualiza; la prueba de humo nunca busca versiones.
    supported: app.isPackaged && !SMOKE,
    autoCheckEnabled: async () => (await services?.settings?.get?.())?.checkUpdates !== false,
    prepareQuit: quitFlow.prepare,
    cancelQuit: quitFlow.cancel,
  });
  registerIpc();
  openMainWindow();

  if (SMOKE) {
    await runSmoke(mainWindow, url);
    return;
  }
  // La búsqueda de versiones nuevas espera a que la ventana se vea y no la bloquea.
  mainWindow.once('ready-to-show', () => updater?.scheduleStartupCheck());
  // Sincronización por carpeta: no hace nada mientras no se elija una carpeta en Ajustes.
  services?.startBackgroundSync?.();
  // Respaldos: por si la vez pasada Windows se apagó con la app abierta (ahí no corre onQuit).
  services?.startBackgroundBackups?.();
  loadUi = () => mainWindow?.loadURL(url).catch((err) => console.error('[atlas] No se pudo cargar la interfaz:', err));
  loadUi();
}

function focusMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show(); // si la página no alcanzó a dibujarse, la ventana sigue oculta y focus() no la muestra
  mainWindow.focus();
}

function openMainWindow() {
  const win = createWindow();
  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  let crashedAt = -Infinity;
  win.webContents.on('render-process-gone', (_event, { reason }) => {
    // La prueba de humo lo atiende por su cuenta (runSmoke) y nunca llega a poner loadUi.
    if (reason === 'clean-exit' || mainWindow !== win || !loadUi) return;
    console.error(`[atlas] La ventana se cayó (${reason}).`);
    const again = Date.now() - crashedAt < CRASH_AGAIN_MS;
    crashedAt = Date.now();
    if (again) askAfterCrash(win);
    else loadUi();
  });
}

/** La ventana quedó en blanco otra vez: que el usuario decida si la vuelve a cargar. */
async function askAfterCrash(win) {
  const { response } = await dialog.showMessageBox({
    type: 'error',
    title: 'Bedrock Atlas',
    message: t('La ventana de Bedrock Atlas dejó de funcionar'),
    detail: t('Lo que ya habías guardado está a salvo. Si vuelve a pasar, cierra otros programas o reinicia la PC.'),
    buttons: [t('Volver a cargar'), t('Cerrar la app')],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (mainWindow !== win) return;
  if (response === 0) loadUi?.();
  else app.quit();
}

// ---------- idioma ----------

/** Pone en este proceso el mismo idioma que la ventana: aquí nacen los diálogos y los mensajes de error (ADR 0021). */
async function followLanguage() {
  try {
    const settings = await services?.settings?.get?.();
    await useLanguage(resolveLanguage(settings?.language, app.getPreferredSystemLanguages()));
  } catch (err) {
    console.error('[atlas] No se pudo poner el idioma:', err);
  }
}

// ---------- servicios ----------

async function loadServices(dataDir) {
  if (app.isPackaged) {
    // La app instalada no trae la API en memoria (ui/src/api/mock.js no se empaqueta):
    // si los servicios no cargan, falla con un error visible (ADR 0005).
    if (FORCE_MOCK) console.warn('[atlas] ATLAS_MOCK=1 no aplica en la app instalada.');
    return { services: await openDesktopServices(dataDir), kind: 'desktop' };
  }
  if (!FORCE_MOCK && existsSync(SERVICES_FILE)) {
    try {
      return { services: await openDesktopServices(dataDir), kind: 'desktop' };
    } catch (err) {
      // Mientras se arma la app, un módulo que falta no debe impedir abrirla en desarrollo.
      if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
      console.error(`[atlas] platform/desktop/services.mjs no se pudo cargar (${err.message}). Se usan datos de ejemplo en memoria.`);
    }
  } else if (FORCE_MOCK) {
    console.warn('[atlas] ATLAS_MOCK=1: se usan datos de ejemplo en memoria. Nada se guarda.');
  } else {
    console.warn('[atlas] Todavía no existe platform/desktop/services.mjs: se usan datos de ejemplo en memoria. Nada se guarda.');
  }
  const { createMockAtlas } = await import('../../ui/src/api/mock.js');
  return { services: createMockAtlas({ version: app.getVersion(), dataDir }), kind: 'mock' };
}

/** Los servicios de verdad, o null si los datos están dañados y el usuario prefirió cerrar. */
async function openDesktopServices(dataDir) {
  const { createServices } = await import(pathToFileURL(SERVICES_FILE).href);
  const google = SMOKE ? null : await openGoogle(dataDir);
  const create = (options) => createServices({ dataDir, google, ...options });
  if (SMOKE) return create(); // nunca abre diálogos
  const { createRecovery } = await import(pathToFileURL(RECOVERY_FILE).href);
  return openWithRecovery({ create, createRecovery: () => createRecovery({ dataDir }), ask: (options) => dialog.showMessageBox(options) });
}

/** El permiso de Google (ADR 0019), o null si esta copia de la app no trae sus credenciales. */
async function openGoogle(dataDir) {
  const { GOOGLE_VAULT_FILE, createFileVault, createGoogleAuth, readGoogleClient } = await import(pathToFileURL(GOOGLE_AUTH_FILE).href);
  const client = readGoogleClient((!app.isPackaged && process.env.ATLAS_GOOGLE_CLIENT) || GOOGLE_CLIENT_FILE);
  if (!client) return null;
  const auth = createGoogleAuth({
    client,
    vault: createFileVault(join(dataDir, GOOGLE_VAULT_FILE), safeStorage),
    open: (url) => shell.openExternal(url),
  });
  return {
    ...auth,
    async connect() {
      const connected = await auth.connect();
      focusMainWindow(); // el permiso se dio en el navegador: la app vuelve al frente
      return connected;
    },
  };
}

// ---------- IPC ----------

function registerIpc() {
  ipcMain.on('atlas:start', (event) => {
    event.returnValue = isTrustedFrame(event.senderFrame) ? { methods: API_METHODS, languages: app.getPreferredSystemLanguages() } : { methods: [], languages: [] };
  });

  for (const name of API_METHODS) {
    ipcMain.handle(name, async (event, ...args) => {
      if (!isTrustedFrame(event.senderFrame)) {
        return { ok: false, error: { message: t('Origen no permitido.') } };
      }
      try {
        return { ok: true, value: await dispatch(name, args, event) };
      } catch (err) {
        console.error(`[atlas] ${name} falló:`, err);
        return { ok: false, error: { message: err?.message || t('Algo falló en la app.') } };
      }
    });
  }
}

// Lo que responde el proceso principal (MAIN_PROCESS_METHODS del contrato).
const MAIN_HANDLERS = {
  'dialog.pickFolder': (event) => pickFolder(event),
  'dialog.saveFile': (event, options) => saveFile(event, options),
  'dialog.openFile': (event, options) => openFile(event, options),
  'app.showInFolder': (_event, filePath) => showInFolder(filePath),
  'updates.status': () => requireUpdater().status(),
  'updates.check': () => requireUpdater().check(),
  'updates.install': () => requireUpdater().install(),
};

function requireUpdater() {
  if (!updater) throw new Error(t('Las actualizaciones todavía no están listas.'));
  return updater;
}

/** Después de estos, el idioma elegido pudo cambiar. */
const CHANGES_SETTINGS = new Set(['settings.set', 'backups.restore']);

async function dispatch(name, args, event) {
  if (MAIN_HANDLERS[name]) return MAIN_HANDLERS[name](event, ...args);
  const [ns, fn] = name.split('.');
  const target = services?.[ns];
  if (typeof target?.[fn] !== 'function') throw new Error(t('Esta función todavía no está disponible ({name}).', { name }));
  const value = await target[fn](...args);
  if (CHANGES_SETTINGS.has(name)) await followLanguage();
  return value;
}

async function pickFolder(event) {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const res = await dialog.showOpenDialog(win, {
    title: t('Elige una carpeta'),
    buttonLabel: t('Elegir carpeta'),
    properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
  });
  return res.canceled || !res.filePaths.length ? null : res.filePaths[0];
}

/** Filtros de archivo que llegan de la UI: solo nombres y extensiones simples. */
function cleanFilters(filters) {
  if (!Array.isArray(filters)) return undefined;
  return filters
    .filter((x) => x && typeof x.name === 'string' && Array.isArray(x.extensions))
    .map((x) => ({ name: x.name.slice(0, 80), extensions: x.extensions.filter((e) => /^[a-z0-9.*]{1,20}$/i.test(e)) }));
}

async function saveFile(event, { title, defaultName, filters } = {}) {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const name = typeof defaultName === 'string' ? defaultName.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) : undefined;
  const res = await dialog.showSaveDialog(win, {
    title: typeof title === 'string' ? title : t('Guardar'),
    defaultPath: name ? join(app.getPath('documents'), name) : undefined,
    filters: cleanFilters(filters),
    properties: ['createDirectory', 'showOverwriteConfirmation'],
  });
  return res.canceled || !res.filePath ? null : res.filePath;
}

async function openFile(event, { title, filters } = {}) {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const res = await dialog.showOpenDialog(win, {
    title: typeof title === 'string' ? title : t('Abrir'),
    filters: cleanFilters(filters),
    properties: ['openFile'],
  });
  return res.canceled || !res.filePaths.length ? null : res.filePaths[0];
}

function showInFolder(filePath) {
  if (typeof filePath !== 'string' || !filePath) throw new Error(t('Falta la ruta del archivo'));
  shell.showItemInFolder(resolve(filePath));
}

// ---------- ventana y seguridad ----------

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 720,
    minHeight: 520,
    show: false,
    backgroundColor: '#0E1311', // igual que --bg: sin destello blanco al abrir
    title: 'Bedrock Atlas',
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  if (!SMOKE) win.once('ready-to-show', () => win.show());
  return win;
}

/** ¿La URL es de la propia app? Solo la UI de la app puede navegar o hablar por IPC. */
function isAppUrl(url) {
  if (typeof url !== 'string') return false;
  if (DEV_URL) {
    try {
      return new URL(url).origin === new URL(DEV_URL).origin;
    } catch {
      return false;
    }
  }
  return url.startsWith(`${APP_ORIGIN}/`);
}

function isTrustedFrame(frame) {
  return !!frame && frame.parent === null && isAppUrl(frame.url);
}

function hardenWebContents() {
  app.on('web-contents-created', (_event, contents) => {
    const block = (event, url) => {
      if (!isAppUrl(url)) {
        event.preventDefault();
        console.warn(`[atlas] Navegación bloqueada: ${url}`);
      }
    };
    contents.on('will-navigate', block);
    contents.on('will-redirect', block);
    contents.on('will-attach-webview', (event) => event.preventDefault());
    contents.setWindowOpenHandler(({ url }) => {
      // Nunca se abren ventanas nuevas. Un enlace https externo se abre en el navegador del sistema.
      if (/^https:\/\//i.test(url) && !isAppUrl(url)) shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    });
  });
}

function restrictPermissions() {
  const allowed = new Set(['clipboard-sanitized-write']); // copiar coordenadas
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'atlas') return new Response(null, { status: 404 });
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (pathname === '/' || pathname === '') pathname = '/index.html';
    const file = resolve(DIST_UI, `.${pathname}`);
    if (!file.startsWith(DIST_UI + sep)) return new Response(null, { status: 403 });
    try {
      const body = await readFile(file);
      return new Response(body, {
        headers: {
          'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
          'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

// ---------- cierre ----------

function setupQuit() {
  if (SMOKE) {
    // La prueba de humo sale con app.exit() y nunca corre onQuit: no debe escribir respaldos.
    app.on('window-all-closed', () => {});
    return;
  }
  app.on('before-quit', quitFlow.beforeQuit);
  app.on('window-all-closed', () => app.quit());
}

function fatal(err) {
  console.error('[atlas] No se pudo abrir la app:', err);
  if (SMOKE) {
    finishSmoke({ ok: false, error: err?.message || String(err) });
    return;
  }
  dialog.showErrorBox(t('No se pudo abrir Bedrock Atlas'), err?.message || String(err));
  app.exit(1);
}

// ---------- prueba de humo ----------

async function runSmoke(win, url) {
  const timer = setTimeout(() => finishSmoke({ ok: false, error: `Tiempo agotado (${SMOKE_TIMEOUT_MS / 1000} s)` }), SMOKE_TIMEOUT_MS); // i18n: no se ve
  const consoleErrors = [];
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') consoleErrors.push(String(details.message));
  });
  win.webContents.on('preload-error', (_e, _path, err) => consoleErrors.push(`preload: ${err?.message ?? err}`));
  win.webContents.on('render-process-gone', (_e, details) =>
    finishSmoke({ ok: false, error: `La ventana se cerró sola (${details.reason})` }), // i18n: no se ve
  );

  try {
    await win.loadURL(url);
    const options = { wasmUrl: findUiWasmUrl() };
    const probe = await win.webContents.executeJavaScript(`(${smokeProbe.toString()})(${JSON.stringify(options)})`, true);
    clearTimeout(timer);
    const screensOk = probe.screens.length >= 4 && probe.screens.every((s) => s.ok);
    const ok =
      probe.hasAtlas &&
      !!probe.info?.version &&
      Array.isArray(probe.worlds) &&
      probe.shell &&
      screensOk &&
      probe.engineWasm !== false &&
      consoleErrors.length === 0;
    finishSmoke({ ok, services: servicesKind, ...probe, consoleErrors });
  } catch (err) {
    clearTimeout(timer);
    finishSmoke({ ok: false, services: servicesKind, error: err?.message || String(err), consoleErrors });
  }
}

let smokeFinished = false;
function finishSmoke(result) {
  if (smokeFinished) return;
  smokeFinished = true;
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  try {
    mainWindow?.destroy();
  } catch {
    // la ventana ya no existe
  }
  setTimeout(() => {
    if (smokeDataDir) {
      try {
        rmSync(smokeDataDir, { recursive: true, force: true, maxRetries: 2 });
      } catch {
        // Chromium puede tener archivos abiertos todavía; es una carpeta temporal.
      }
    }
    // app.exit no corre onQuit: la prueba no debe escribir respaldos.
    app.exit(result.ok ? 0 : 1);
  }, 200);
}

/**
 * Borra carpetas de pruebas anteriores (al salir, Chromium a veces todavía tiene archivos abiertos).
 * Solo las de hace más de 10 minutos, por si hay otra prueba corriendo al mismo tiempo.
 */
function removeOldSmokeDirs() {
  const limit = Date.now() - 10 * 60_000;
  try {
    for (const name of readdirSync(tmpdir())) {
      if (!name.startsWith(SMOKE_PREFIX)) continue;
      const dir = join(tmpdir(), name);
      try {
        if (dir !== smokeDataDir && statSync(dir).mtimeMs < limit) rmSync(dir, { recursive: true, force: true });
      } catch {
        // sigue con las demás
      }
    }
  } catch {
    // no es grave: son carpetas temporales
  }
}

/**
 * URL del WASM del motor dentro de la UI compilada (el nombre lleva un hash de Vite), para que la
 * prueba de humo revise que el motor también carga en la ventana por app:// (y desde app.asar).
 */
function findUiWasmUrl() {
  if (DEV_URL) return null;
  try {
    const name = readdirSync(join(DIST_UI, 'assets')).find((f) => f.endsWith('.wasm'));
    return name ? `${APP_ORIGIN}/assets/${name}` : null;
  } catch {
    return null;
  }
}

/** Corre dentro de la página (se serializa con toString). */
async function smokeProbe({ wasmUrl } = {}) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (fn, ms = 10_000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const atlas = window.atlas;
  if (!atlas) return { hasAtlas: false, info: null, worlds: null, shell: false, screens: [] };
  const methods = Object.entries(atlas).flatMap(([ns, group]) => Object.keys(group).map((fn) => `${ns}.${fn}`));
  const info = await atlas.app.info();
  const worlds = await atlas.worlds.list();

  // Por sus botones y no por su nombre, que cambia con el idioma del sistema.
  const nav = await until(() => document.querySelector('nav [data-screen]')?.closest('nav'));
  const screens = [];
  if (nav) {
    for (const button of nav.querySelectorAll('[data-screen]')) {
      button.click();
      await until(() => button.getAttribute('aria-current') === 'page', 3000);
      await wait(300);
      const main = document.querySelector('main');
      screens.push({
        screen: button.dataset.screen,
        ok: !!main && main.textContent.trim().length > 0 && !main.querySelector('[data-screen-error]'),
        title: main?.querySelector('h1')?.textContent?.trim() ?? null,
      });
    }
  }
  // El motor en la ventana: el .wasm llega por app:// con su tipo y compila (null si no hay .wasm).
  let engineWasm = null;
  if (wasmUrl) {
    try {
      const module = await WebAssembly.compileStreaming(fetch(wasmUrl));
      engineWasm = WebAssembly.Module.exports(module).length > 0;
    } catch {
      engineWasm = false;
    }
  }
  return {
    hasAtlas: true,
    methods: methods.length,
    info,
    worlds: worlds.map((w) => ({ name: w.name, platform: w.platform, seed: w.seed, genVersion: w.genVersion })),
    shell: !!nav,
    screens,
    engineWasm,
  };
}
