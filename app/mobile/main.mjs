// Entrada de la app del teléfono (Capacitor). Hace lo que en escritorio hacen el preload
// y el proceso principal, y después carga la misma interfaz de ui/:
//
// 1. window.atlas habla con el Worker de los datos (bridge.mjs), antes de cargar la UI.
// 2. El botón Atrás de Android: primero lo atiende la interfaz (cierra un diálogo, el panel,
//    vuelve al mapa); si no tiene nada que cerrar, la app se va al fondo.
// 3. Los íconos de la barra de estado siguen el tema de la app (claro u oscuro).
// 4. La sincronización por carpeta: el Worker usa el plugin FolderAccess a través de la
//    ventana, y sabe cuándo la app vuelve al frente (sincroniza) o se va al fondo (escribe
//    su archivo). Con Google Drive, el permiso lo da el plugin GoogleAccess (ADR 0019).
// 5. Lo que deja la cámara al tomar la foto de un marcador se borra (camera-photos.mjs).
//
// Compilar: npm run android:build (ver docs/android.md).

import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { createWorkerAtlas, notifyWorker } from './bridge.mjs';
import { watchCameraPhotos } from './camera-photos.mjs';
import { nativeFolderHost } from './folder-access.mjs';
import { nativeGoogleHost } from './google-access.mjs';
import { createStorageCare } from './storage-care.mjs';

const folderHost = nativeFolderHost();
const worker = new Worker(new URL('../../platform/mobile/db-worker.mjs', import.meta.url), { type: 'module', name: 'atlas-datos' });
const storageCare = createStorageCare(navigator.storage);
storageCare.ask();
window.atlas = createWorkerAtlas(worker, { host: folderHost && { ...folderHost, ...nativeGoogleHost() }, storageCare });
document.documentElement.dataset.platform = 'android';
watchCameraPhotos();

if (Capacitor.isNativePlatform()) {
  App.addListener('appStateChange', ({ isActive }) => notifyWorker(worker, isActive ? 'foreground' : 'background'));

  App.addListener('backButton', () => {
    // La interfaz cancela el evento si lo usó (ui/src/components/back-button.js).
    const handled = !window.dispatchEvent(new Event('atlas:back', { cancelable: true }));
    if (!handled) App.minimizeApp().catch(() => {});
  });

  const syncBars = () => {
    const light = document.documentElement.dataset.theme === 'light';
    SystemBars.setStyle({ style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
  };
  new MutationObserver(syncBars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  syncBars();
}

await import('../../ui/src/main.jsx');
