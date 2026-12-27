import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describePhotos, describeRealMaps } from './real-map-sync.mjs';

const NOTHING = { progress: null, error: null };
const status = (extra) => /** @type {any} */ ({ state: 'idle', realMaps: null, realMapsError: null, ...extra });

test('sin mapas reales pendientes no dice nada', () => {
  assert.deepEqual(describeRealMaps(null), NOTHING);
  assert.deepEqual(describeRealMaps(status({})), NOTHING);
  assert.deepEqual(describeRealMaps(/** @type {any} */ ({ state: 'idle' })), NOTHING, 'un servicio que todavía no los informa');
  assert.deepEqual(describeRealMaps(status({ state: 'off', realMapsError: 'No hay carpeta.' })), NOTHING);
});

test('dice cuántos archivos van, para mandar y para traer', () => {
  assert.equal(describeRealMaps(status({ realMaps: { direction: 'up', done: 3, total: 6 } })).progress, 'Mandando el mapa real: 3 de 6');
  assert.equal(describeRealMaps(status({ state: 'syncing', realMaps: { direction: 'down', done: 0, total: 9 } })).progress, 'Trayendo el mapa real: 0 de 9');
});

test('un mapa que no pasó no parece que falló todo, salvo que sí haya fallado', () => {
  assert.equal(describeRealMaps(status({ realMapsError: 'No hay espacio en la nube.' })).error, 'Falta pasar un mapa real: No hay espacio en la nube. Lo demás sí se sincroniza.');
  assert.equal(describeRealMaps(status({ state: 'error', realMapsError: 'No hay espacio en la nube.' })).error, 'Tampoco se pudo pasar un mapa real: No hay espacio en la nube.');
});

test('las fotos de los marcadores se dicen igual, aparte de los mapas', () => {
  assert.deepEqual([describePhotos(null), describePhotos(status({})), describePhotos(status({ state: 'off', photosError: 'x' }))], [NOTHING, NOTHING, NOTHING]);
  assert.equal(describePhotos(status({ photos: { direction: 'up', done: 1, total: 4 } })).progress, 'Mandando las fotos de tus marcadores: 1 de 4');
  assert.equal(describePhotos(status({ photos: { direction: 'down', done: 0, total: 2 } })).progress, 'Trayendo las fotos de tus marcadores: 0 de 2');
  assert.equal(describePhotos(status({ photosError: 'No hay espacio.' })).error, 'Faltan fotos por pasar: No hay espacio. Lo demás sí se sincroniza.');
  assert.equal(describePhotos(status({ state: 'error', photosError: 'No hay espacio.' })).error, 'Tampoco se pudieron pasar las fotos: No hay espacio.');
});
