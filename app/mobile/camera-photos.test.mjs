import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMERA_DONE } from '../../ui/src/map/photo-file.mjs';
import { clearCameraPhotos } from './camera-photos.mjs';

test('cada vez que la interfaz termina con una foto de la cámara, se borra el original', async () => {
  const target = new EventTarget();
  let cleared = 0;
  clearCameraPhotos({ clear: async () => void cleared++ }, target);
  target.dispatchEvent(new Event(CAMERA_DONE));
  target.dispatchEvent(new Event(CAMERA_DONE));
  target.dispatchEvent(new Event('otra-cosa'));
  assert.equal(cleared, 2);
});

test('si no se pudo borrar, no molesta: se repite al abrir la app', async () => {
  const target = new EventTarget();
  clearCameraPhotos({ clear: () => Promise.reject(new Error('sin acceso')) }, target);
  target.dispatchEvent(new Event(CAMERA_DONE));
  await new Promise((done) => setTimeout(done, 5)); // un rechazo suelto haría fallar la prueba
});
