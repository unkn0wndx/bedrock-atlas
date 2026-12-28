// Revisa que la configuración del instalador y el proceso principal no se separen.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FALLBACK_LANGUAGE, LANGUAGES } from '../../core/i18n/index.mjs';
import { withoutDevServer } from '../../ui/vite.config.mjs';
import { CONTENT_SECURITY_POLICY } from './csp.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const builderConfig = read('../../electron-builder.yml');
const mainSource = read('./main.mjs');
const pkg = JSON.parse(read('../../package.json'));

test('el appId del instalador es el mismo que usa la app en la barra de tareas', () => {
  const appId = builderConfig.match(/^appId:\s*(\S+)\s*$/m)?.[1];
  const inMain = mainSource.match(/APP_USER_MODEL_ID = '([^']+)'/)?.[1];
  assert.ok(appId, 'falta appId en electron-builder.yml');
  assert.equal(inMain, appId);
});

test('el instalador sale en los idiomas de la app', () => {
  const list = builderConfig.match(/^ {2}installerLanguages:\n((?: {4}- \S+\n)+)/m)?.[1] ?? '';
  const languages = list.trim().split(/\s*- /).filter(Boolean).map((l) => l.trim());
  assert.deepEqual(languages.map((l) => l.slice(0, 2)).sort(), LANGUAGES.map(({ id }) => id.slice(0, 2)).sort());
  assert.ok(languages[0].startsWith(FALLBACK_LANGUAGE), 'el primero es el que sale si Windows está en otro idioma');
});

test('electron-updater va en dependencies: la app instalada lo necesita', () => {
  assert.ok(pkg.dependencies?.['electron-updater']);
  assert.equal(pkg.devDependencies?.['electron-updater'], undefined);
});

test('el instalador lleva la UI compilada y el motor, y deja fuera las pruebas', () => {
  for (const pattern of ['dist-ui/**/*', 'engine/index.mjs', 'engine/dist/**/*', 'app/electron/**/*', '"!**/*.test.mjs"']) {
    assert.ok(builderConfig.includes(`- ${pattern}`), `falta ${pattern} en files`);
  }
});

test('lo de la app de Android y lo de la web no entran en el instalador', () => {
  assert.ok(builderConfig.includes('- "!platform/mobile/**/*"'), 'falta excluir platform/mobile');
  assert.ok(builderConfig.includes('- "!platform/web/**/*"'), 'falta excluir platform/web');
  const block = builderConfig.match(/^files:\n((?:\s+-.*\n|\s*#.*\n)+)/m)?.[1] ?? '';
  // Solo las entradas, sin los comentarios.
  const files = block.split('\n').filter((line) => line.trim().startsWith('-')).join('\n');
  assert.ok(files, 'no encontré la lista files');
  for (const path of ['app/mobile', 'app/android', 'app/web', 'capacitor.config.json', 'dist-android', 'dist-web']) {
    assert.equal(files.includes(path), false, `${path} no debería estar en files`);
  }
  assert.equal(files.includes('- app/**'), false, 'app/ entero metería lo de Android');
  // Capacitor y sqlite-wasm solo los usa el teléfono: si fueran dependencies, irían en el instalador.
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    assert.equal(/^@capacitor\/|^@sqlite\.org\//.test(dep), false, `${dep} debería ir en devDependencies`);
  }
});

// ---------- lo que no puede cambiar ----------
// De estos nombres cuelgan los datos de quien ya tiene la app: con otro, la versión nueva abriría vacía
// o Android no la instalaría encima. Aquí van escritos a mano a propósito.

const APP_ID = 'io.github.unkn0wndx.bedrockatlas';

test('la carpeta de datos de la PC sigue siendo %APPDATA%\\bedrock-atlas', () => {
  assert.equal(pkg.name, 'bedrock-atlas');
  assert.equal(pkg.productName, undefined, 'con productName en package.json, Electron usaría otra carpeta');
  assert.match(read('../../platform/desktop/recovery.mjs'), /DB_FILE = 'atlas\.db'/);
  assert.match(builderConfig, /^ {2}deleteAppDataOnUninstall: false$/m, 'desinstalar no borra los datos');
});

test('la base del teléfono sigue en el mismo lugar', () => {
  const sqlite = read('../../platform/mobile/sqlite.mjs');
  assert.match(sqlite, /DB_FILE = '\/atlas\.db'/);
  assert.match(sqlite, /POOL_DIRECTORY = '\.bedrock-atlas'/);
});

test('el id de la app es el de siempre en Windows y en Android', () => {
  const gradle = read('../android/app/build.gradle');
  assert.equal(builderConfig.match(/^appId:\s*(\S+)\s*$/m)?.[1], APP_ID);
  assert.equal(gradle.match(/applicationId "([^"]+)"/)?.[1], APP_ID);
  assert.equal(JSON.parse(read('../../capacitor.config.json')).appId, APP_ID);
});

test('cada versión tiene su versionCode en Android', () => {
  const [, minor, patch] = pkg.version.split('.').map(Number);
  assert.match(read('../android/app/build.gradle'), /\* 10000 \+ appVersionParts\[2\]\.toInteger\(\) \* 100 \+/);
  assert.ok(minor < 100 && patch < 100, 'con 100 o más, el versionCode choca con el de otra versión (app/android/app/build.gradle)');
});

// ---------- lo que arranca solo ----------

test('main.mjs usa lifecycle.mjs: respaldo al cerrar, sincronización, respaldos y versiones', () => {
  assert.match(mainSource, /^ {2}lifecycle\.wireQuit\(\);$/m);
  assert.match(mainSource, /^ {2}lifecycle\.startBackground\(mainWindow\);$/m);
  // Y no lo hace por su cuenta, donde no hay pruebas.
  assert.doesNotMatch(mainSource, /startBackgroundSync|startBackgroundBackups|scheduleStartupCheck|'before-quit'/);
});

test('todo lo que pide la ventana pasa por path-guard.mjs', () => {
  assert.match(mainSource, /async function dispatch\(name, args, event\) \{\n {2}paths\.check\(name, args\);\n {2}const value = await run\(name, args, event\);\n {2}paths\.learn\(name, value\);/);
});

test('la ventana compañera es igual de segura que la otra, y no detiene el cierre de la app', () => {
  const [preferences] = mainSource.match(/const WEB_PREFERENCES = Object\.freeze\(\{[^}]+\}\)/) ?? [''];
  for (const line of ['preload: PRELOAD', 'contextIsolation: true', 'nodeIntegration: false', 'sandbox: true', 'webSecurity: true']) assert.ok(preferences.includes(line), line);
  assert.equal(mainSource.match(/new BrowserWindow\(/g)?.length, mainSource.match(/webPreferences: \{ \.\.\.WEB_PREFERENCES/g)?.length);
  // Con ella abierta no llega window-all-closed: se cierra con la principal.
  assert.match(mainSource, /mainWindow = null;\n.*\n {4}companion\?\.close\(\);/);
});

// ---------- lo que puede cargar la ventana ----------

test('la política de contenido es la misma en la página y en la cabecera de app://', () => {
  const inPage = read('../../ui/index.html').match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  // Lo único de más en la página es la recarga en vivo; al compilar se quita.
  assert.equal(inPage, CONTENT_SECURITY_POLICY.replace("connect-src 'self'", "connect-src 'self' ws://localhost:5173"));
  assert.match(mainSource, /'content-security-policy': CONTENT_SECURITY_POLICY/);
});

test('la app compilada no se puede conectar al servidor de desarrollo', () => {
  const html = withoutDevServer(read('../../ui/index.html'));
  assert.ok(html.includes(CONTENT_SECURITY_POLICY));
  assert.throws(() => withoutDevServer('<html></html>'), /cambió/, 'si la página cambia, compilar falla');
});

test('la licencia va en el paquete y junto a la app (ADR 0029)', () => {
  assert.equal(pkg.license, 'GPL-3.0-only');
  assert.match(read('../../LICENSE'), /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/);
  assert.match(builderConfig, /- from: LICENSE\n\s+to: LICENSE\.txt\n/);
  assert.match(builderConfig, /- GPL-ADDITIONAL-PERMISSION\.md\n/);
});
