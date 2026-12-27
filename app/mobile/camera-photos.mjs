// El plugin nativo CameraPhotos (app/android/app/src/main/java/.../CameraPhotosPlugin.kt) visto desde la
// ventana. La interfaz avisa con el evento `atlas:camera-done` que ya no necesita la foto que dejó la cámara,
// y aquí se borra ese original, que puede llevar la ubicación (ADR 0036).

import { Capacitor, registerPlugin } from '@capacitor/core';
import { CAMERA_DONE } from '../../ui/src/map/photo-file.mjs';

const CameraPhotos = registerPlugin('CameraPhotos');

/** @param {any} plugin @param {EventTarget} target */
export function clearCameraPhotos(plugin, target) {
  // Si no se pudo borrar, el plugin lo repite al abrir la app.
  target.addEventListener(CAMERA_DONE, () => void plugin.clear().catch(() => {}));
}

export function watchCameraPhotos() {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('CameraPhotos')) clearCameraPhotos(CameraPhotos, window);
}
