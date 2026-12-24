// Revisa que la configuración del instalador y el proceso principal no se separen.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FALLBACK_LANGUAGE, LANGUAGES } from '../../core/i18n/index.mjs';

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

test('lo de la app de Android no entra en el instalador', () => {
  assert.ok(builderConfig.includes('- "!platform/mobile/**/*"'), 'falta excluir platform/mobile');
  const block = builderConfig.match(/^files:\n((?:\s+-.*\n|\s*#.*\n)+)/m)?.[1] ?? '';
  // Solo las entradas, sin los comentarios.
  const files = block.split('\n').filter((line) => line.trim().startsWith('-')).join('\n');
  assert.ok(files, 'no encontré la lista files');
  for (const path of ['app/mobile', 'app/android', 'capacitor.config.json', 'dist-android']) {
    assert.equal(files.includes(path), false, `${path} no debería estar en files`);
  }
  assert.equal(files.includes('- app/**'), false, 'app/ entero metería lo de Android');
  // Capacitor y sqlite-wasm solo los usa el teléfono: si fueran dependencies, irían en el instalador.
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    assert.equal(/^@capacitor\/|^@sqlite\.org\//.test(dep), false, `${dep} debería ir en devDependencies`);
  }
});
