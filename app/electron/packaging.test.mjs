// Revisa que la configuración del instalador y el proceso principal no se separen.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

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

test('electron-updater va en dependencies: la app instalada lo necesita', () => {
  assert.ok(pkg.dependencies?.['electron-updater']);
  assert.equal(pkg.devDependencies?.['electron-updater'], undefined);
});

test('el instalador lleva la UI compilada y el motor, y deja fuera las pruebas', () => {
  for (const pattern of ['dist-ui/**/*', 'engine/index.mjs', 'engine/dist/**/*', 'app/electron/**/*', '"!**/*.test.mjs"']) {
    assert.ok(builderConfig.includes(`- ${pattern}`), `falta ${pattern} en files`);
  }
});
