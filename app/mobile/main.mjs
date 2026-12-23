// Entrada de la app del teléfono (Capacitor). Hace lo que en escritorio hacen el preload
// y el proceso principal, y después carga la misma interfaz de ui/:
//
// 1. window.atlas habla con el Worker de los datos (bridge.mjs), antes de cargar la UI.
// 2. El botón Atrás de Android: primero lo atiende la interfaz (cierra un diálogo, el panel,
//    vuelve al mapa); si no tiene nada que cerrar, la app se va al fondo.
// 3. Los íconos de la barra de estado siguen el tema de la app (claro u oscuro).
//
// Compilar: npm run android:build (ver docs/android.md).

import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { installMobileAtlas } from './bridge.mjs';

installMobileAtlas();
document.documentElement.dataset.platform = 'android';

if (Capacitor.isNativePlatform()) {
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
