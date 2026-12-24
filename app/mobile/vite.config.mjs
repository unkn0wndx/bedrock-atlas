// Compilación de la interfaz para el teléfono (Capacitor): la misma UI de ui/ con otra entrada.
//
//   npm run build:android-ui   → dist-android/ (Capacitor la copia a la app con `cap sync`)
//   npm run dev:android-ui     → servidor de desarrollo en http://localhost:5174 con los datos
//                                reales del teléfono (sqlite-wasm en OPFS) en el navegador
//
// Diferencias con la de escritorio (ui/vite.config.mjs):
// - La entrada es app/mobile/main.mjs: arma window.atlas con el Worker de los datos y luego
//   carga ui/src/main.jsx.
// - viewport-fit=cover: la app se dibuja detrás de las barras del sistema y la UI deja el
//   espacio con env(safe-area-inset-*).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import { sqlitePatch } from '../../platform/mobile/sqlite-patch.mjs';
import base from '../../ui/vite.config.mjs';

export const OUT_DIR = fileURLToPath(new URL('../../dist-android', import.meta.url));
export const DEV_PORT = 5174;
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

/** Cambia la entrada, el viewport y el puerto del servidor de desarrollo en la CSP. */
export function mobileHtml(html) {
  const out = html
    .replace('src="./src/main.jsx"', 'src="../app/mobile/main.mjs"')
    .replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"')
    .replace('ws://localhost:5173', `ws://localhost:${DEV_PORT}`);
  if (!out.includes('app/mobile/main.mjs') || !out.includes('viewport-fit=cover')) {
    throw new Error('ui/index.html cambió: revisa mobileHtml() en app/mobile/vite.config.mjs');
  }
  return out;
}

/** La licencia de la app y los avisos de lo que usa van dentro del APK (en la PC los pone electron-builder). */
const notices = {
  name: 'atlas-notices',
  apply: 'build',
  generateBundle() {
    for (const [file, fileName] of [['LICENSE', 'LICENSE.txt'], ['GPL-ADDITIONAL-PERMISSION.md'], ['THIRD_PARTY_NOTICES.md']]) {
      this.emitFile({ type: 'asset', fileName: fileName ?? file, source: readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8') });
    }
  },
};

export default mergeConfig(
  base,
  defineConfig({
    plugins: [{ name: 'atlas-mobile-html', transformIndexHtml: { order: 'pre', handler: mobileHtml } }, notices, sqlitePatch()],
    worker: { plugins: () => [sqlitePatch()] },
    define: { __ATLAS_APP_VERSION__: JSON.stringify(pkg.version) },
    // sqlite-wasm busca su .wasm junto a su módulo: no se pre-empaqueta en desarrollo.
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    server: { port: DEV_PORT },
    build: { outDir: OUT_DIR },
  }),
);
