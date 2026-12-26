import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { GOOGLE_PLACE } from '../../core/sync/index.mjs';
import { createPathGuard } from './path-guard.mjs';

const FILE = resolve('/datos/mundo.atlas.json');
const OTHER = resolve('/datos/otro.atlas.json');
const FOLDER = resolve('/nube/Respaldos');
const denied = /la app solo usa los que tú eliges/;

test('exportar solo escribe donde se eligió guardar, y después se puede mostrar ese archivo', () => {
  const guard = createPathGuard();
  assert.throws(() => guard.check('worlds.export', ['id', FILE]), denied);
  guard.learn('dialog.saveFile', FILE);
  guard.check('worlds.export', ['id', FILE]);
  assert.throws(() => guard.check('worlds.export', ['id', OTHER]), denied);
  assert.throws(() => guard.check('app.showInFolder', [FILE]), denied, 'todavía no existe');
  // Los servicios pueden cambiar el nombre ("mundo (2)"): vale el que devolvieron.
  guard.learn('worlds.export', { file: OTHER });
  guard.check('app.showInFolder', [OTHER]);
});

test('importar solo lee el archivo que se eligió abrir', () => {
  const guard = createPathGuard();
  guard.learn('dialog.saveFile', FILE);
  for (const method of ['worlds.previewImport', 'worlds.import']) assert.throws(() => guard.check(method, [FILE, {}]), denied);
  guard.learn('dialog.openFile', FILE);
  for (const method of ['worlds.previewImport', 'worlds.import']) guard.check(method, [FILE, {}]);
  for (const bad of [undefined, null, '', 7, [FILE], { toString: () => FILE }]) assert.throws(() => guard.check('worlds.import', [bad]), denied);
});

test('las carpetas de Ajustes salen del diálogo o de la que sugiere la app', () => {
  for (const key of ['backupFolder', 'syncFolder']) {
    const guard = createPathGuard();
    assert.throws(() => guard.check('settings.set', [{ [key]: FOLDER }]), denied);
    guard.learn('dialog.pickFolder', FOLDER);
    guard.check('settings.set', [{ [key]: FOLDER, theme: 'dark' }]);
    guard.check('settings.set', [{ [key]: ` ${FOLDER} ` }]); // los ajustes quitan los espacios
    assert.throws(() => guard.check('settings.set', [{ [key]: resolve(FOLDER, '..') }]), denied);
  }
  const guard = createPathGuard();
  guard.learn('sync.status', { suggestedFolder: FOLDER });
  guard.check('settings.set', [{ syncFolder: FOLDER }]);
});

test('una copia de un mundo se lee de lo que se eligió o de los mundos que encontró la app', () => {
  const guard = createPathGuard();
  const read = (path) => guard.check('realMaps.read', [path]);
  const world = resolve('/juego/minecraftWorlds/abc');
  for (const path of [FILE, FOLDER, world]) assert.throws(() => read(path), denied);
  guard.learn('worlds.detectLocal', [{ sourceFolder: world }, { sourceFolder: null }, null]);
  read(world);
  for (const path of [resolve(world, '..'), resolve(world, 'db'), FILE, FOLDER]) assert.throws(() => read(path), denied);
  guard.learn('dialog.pickFolder', FOLDER);
  guard.learn('dialog.openFile', FILE);
  for (const path of [world, FOLDER, FILE]) read(path);
  guard.learn('dialog.saveFile', OTHER);
  for (const path of [OTHER, undefined, null, '', [world]]) assert.throws(() => read(path), denied);
  guard.learn('worlds.detectLocal', undefined);
  // Haber encontrado un mundo no deja usar su carpeta para lo demás.
  assert.throws(() => guard.check('settings.set', [{ backupFolder: world }]), denied);
  assert.throws(() => guard.check('worlds.import', [world]), denied);
});

test('un mundo se agrega con una carpeta solo si la encontró la app', () => {
  const guard = createPathGuard();
  const world = resolve('/juego/minecraftWorlds/abc');
  const add = (sourceFolder) => guard.check('worlds.add', [{ name: 'Mundo', seed: '1', platform: 'pc', sourceFolder }]);
  for (const none of [undefined, null]) add(none);
  for (const path of [world, '', '\\\\servidor\\carpeta', 7]) assert.throws(() => add(path), denied);
  guard.learn('worlds.detectLocal', [{ sourceFolder: world }]);
  add(world);
  assert.throws(() => add(resolve(world, '..')), denied);
});

test('lo que no es una ruta pasa: otros ajustes, apagar la sincronización y Google', () => {
  const guard = createPathGuard();
  for (const patch of [{ theme: 'light' }, { syncFolder: null }, { syncFolder: GOOGLE_PLACE }, undefined, null]) guard.check('settings.set', [patch]);
  guard.check('worlds.list', []);
});

test('cancelar un diálogo no da permiso de nada', () => {
  const guard = createPathGuard();
  for (const method of ['dialog.saveFile', 'dialog.openFile', 'dialog.pickFolder']) guard.learn(method, null);
  assert.throws(() => guard.check('worlds.import', [process.cwd()]), denied);
});
