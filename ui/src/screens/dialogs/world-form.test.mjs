import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLATFORMS } from '../../../../core/api/contract.mjs';
import {
  OTHER_VERSION,
  PLATFORM_CHOICES,
  generationNote,
  readAddForm,
  readEditForm,
  readLastPlatform,
  saveLastPlatform,
  startValues,
  versionOptions,
  versionValue,
} from './world-form.js';

const GENS = ['Beta 1.7', '1.20', '1.21', '1.21.50', '1.21.60', '26.20', '26.50', '26.60'];

const fakeStorage = (data = {}) => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), data });

test('se puede elegir cualquier plataforma del contrato, todas con nombre', () => {
  assert.deepEqual(PLATFORM_CHOICES().map((p) => p.id), [...PLATFORMS]);
  for (const p of PLATFORM_CHOICES()) assert.notEqual(p.label, p.id, p.id);
});

test('el formulario de agregar empieza con lo que se dejó escrito, y al corregir, con ese mundo', () => {
  const options = versionOptions(GENS, '26.60');
  const empty = { platform: 'xbox', name: '', seed: '', version: { choice: options[0], custom: '' } };
  assert.deepEqual(startValues(options, { lastPlatform: 'xbox' }), empty);
  assert.deepEqual(startValues(options, { lastPlatform: 'xbox', draft: null }), empty);
  const draft = { platform: 'switch', name: 'Mi mundo', seed: '-42', version: { choice: OTHER_VERSION, custom: '26.70' } };
  assert.deepEqual(startValues(options, { lastPlatform: 'xbox', draft }), draft);
  const from = { platform: 'pc', name: 'Casa', seed: '4242', gameVersion: '26.60' };
  assert.deepEqual(startValues(options, { from, draft }), { platform: 'pc', name: 'Casa', seed: '4242', version: versionValue(options, '26.60') });
});

test('recuerda la última plataforma y no se rompe sin almacenamiento o con basura', () => {
  const storage = fakeStorage();
  assert.equal(readLastPlatform(storage), null, 'la primera vez no se supone ninguna');
  saveLastPlatform('playstation', storage);
  assert.equal(readLastPlatform(storage), 'playstation');
  assert.equal(readLastPlatform(fakeStorage({ 'atlas.lastPlatform': 'dreamcast' })), null);
  const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
  assert.equal(readLastPlatform(broken), null);
  saveLastPlatform('pc', broken);
});

test('las versiones ofrecidas no traen las Beta de Java', () => {
  const options = versionOptions(GENS, '26.60');
  assert.equal(options[0], '26.70');
  assert.ok(options.every((v) => /^\d/.test(v)));
  assert.equal(versionOptions(null, null)[0], '26.70', 'hay opciones aunque el motor no cargue');
});

test('una versión guardada que no está en la lista se muestra escrita', () => {
  const options = versionOptions(GENS, '26.60');
  assert.deepEqual(versionValue(options, '26.60'), { choice: '26.60', custom: '' });
  assert.deepEqual(versionValue(options, '1.26.60'), { choice: '26.60', custom: '' });
  assert.deepEqual(versionValue(options, '1.21.93'), { choice: OTHER_VERSION, custom: '1.21.93' });
  assert.deepEqual(versionValue(options, null), { choice: OTHER_VERSION, custom: '' });
});

test('dice con qué generación se calcula el mapa', () => {
  const other = (custom) => ({ choice: OTHER_VERSION, custom });
  assert.equal(generationNote(GENS, { choice: '1.21.132', custom: '' }), 'El mapa se calculará con la generación 1.21.60.');
  assert.equal(generationNote(GENS, { choice: '26.60', custom: '' }), 'El mapa se calculará con la generación 26.60.');
  assert.equal(generationNote(GENS, other('26.70')), 'El mapa se calculará con la generación 26.60, que también sirve para la 26.70.');
  assert.match(generationNote(GENS, other('26.80')), /generación 26\.60, la más nueva que conoce la app/);
  assert.match(generationNote(GENS, other('')), /Sin la versión.*26\.60/);
  assert.equal(generationNote(GENS, other('nueva')), null);
  assert.equal(generationNote(null, other('26.60')), null);
});

const form = (extra = {}) => ({ platform: 'playstation', name: 'Isla', seed: '-42', version: { choice: '26.60', custom: '' }, ...extra });

test('el formulario de agregar junta los datos para worlds.add', () => {
  assert.deepEqual(readAddForm(form()), { errors: {}, input: { name: 'Isla', seed: '-42', platform: 'playstation', gameVersion: '26.60' } });
  assert.equal(readAddForm(form({ seed: 'hola' })).input.seed, '3208380', 'la semilla de texto se convierte');
  const typed = (custom) => readAddForm(form({ version: { choice: OTHER_VERSION, custom } }));
  assert.equal(typed('v26,70').input.gameVersion, '26.70');
  assert.equal(typed('1.26.70').input.gameVersion, '26.70');
  assert.equal(typed('').input.gameVersion, null, 'sin saber la versión también se puede agregar');
});

test('el formulario de agregar dice qué falta', () => {
  const { errors, input } = readAddForm(form({ platform: null, name: ' ', seed: '', version: { choice: OTHER_VERSION, custom: 'la última' } }));
  assert.equal(input, null);
  assert.deepEqual(Object.keys(errors), ['platform', 'name', 'seed', 'version']);
  assert.match(errors.version, /por ejemplo 26\.60/);
});

test('al corregir la semilla no deja repetir la que estaba mal', () => {
  assert.match(readAddForm(form(), { wrongSeed: '-42' }).errors.seed, /misma semilla/);
  assert.match(readAddForm(form({ seed: ' -042 ' }), { wrongSeed: '-42' }).errors.seed, /misma semilla/);
  assert.deepEqual(readAddForm(form({ seed: '42' }), { wrongSeed: '-42' }).errors, {});
});

test('al editar solo se manda lo que cambió', () => {
  const world = { name: 'Isla', platform: 'xbox', gameVersion: '1.26.60' };
  const same = { choice: '26.60', custom: '' };
  assert.deepEqual(readEditForm(world, { name: ' Isla ', platform: 'xbox', version: same }).patch, {});
  assert.deepEqual(readEditForm(world, { name: 'Faro', platform: 'playstation', version: { choice: '1.21.132', custom: '' } }).patch, {
    name: 'Faro',
    platform: 'playstation',
    gameVersion: '1.21.132',
  });
  assert.deepEqual(readEditForm(world, { name: 'Isla' }).patch, {}, 'en un mundo de esta PC no se cambia la versión');
  assert.equal(readEditForm(world, { name: '', platform: 'xbox', version: same }).patch, null);
  assert.deepEqual(readEditForm(world, { name: 'Isla', platform: 'xbox', version: { choice: OTHER_VERSION, custom: '' } }).patch, { gameVersion: null });
});

test('«hecho a mano» se puede marcar y desmarcar siempre', () => {
  const world = { name: 'Isla', platform: 'pc', gameVersion: '26.60', isCustomMap: false };
  assert.deepEqual(readEditForm(world, { name: 'Isla', isCustomMap: true }).patch, { isCustomMap: true });
  assert.deepEqual(readEditForm({ ...world, isCustomMap: true }, { name: 'Isla', isCustomMap: false }).patch, { isCustomMap: false });
  assert.deepEqual(readEditForm(world, { name: 'Isla', isCustomMap: false }).patch, {});
});
