// Compilación de la versión web instalable (ADR 0028): la misma UI de ui/ con otra entrada, como la del
// teléfono (app/mobile/vite.config.mjs), más el manifiesto, los íconos y el service worker.
//
//   npm run build:web   → dist-web/, que se puede servir desde cualquier carpeta de un sitio con https
//   npm run serve:web   → la sirve como GitHub Pages, en http://localhost:4180/bedrock-atlas/app/

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import { sqlitePatch } from '../../platform/mobile/sqlite-patch.mjs';
import base from '../../ui/vite.config.mjs';

export const OUT_DIR = fileURLToPath(new URL('../../dist-web', import.meta.url));
/** ATLAS_WEB_VERSION: solo para probar el paso de una versión a otra (docs/web.md). */
const VERSION = process.env.ATLAS_WEB_VERSION || JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

const HEAD = `<meta name="theme-color" content="#0E1311">
  <meta name="robots" content="noindex">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Bedrock Atlas">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="icon" href="./icons/icon-192.png">
  <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
  <title>`;

/** La entrada de la web, las áreas seguras y lo que hace falta para instalarla. */
export function webHtml(html) {
  const out = html
    .replace('src="./src/main.jsx"', 'src="../app/web/main.mjs"')
    .replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"')
    .replace('<title>', HEAD);
  if (!out.includes('app/web/main.mjs') || !out.includes('viewport-fit=cover') || !out.includes('manifest.webmanifest')) {
    throw new Error('ui/index.html cambió: revisa webHtml() en app/web/vite.config.mjs');
  }
  return out;
}

const SLOT = /\/\* __ATLAS_BUILD__ \*\/ \{[^}]*\{\} \}/;

/** Pone en el service worker la lista de archivos de esta compilación. El id cambia si cambia cualquiera. */
export function fillServiceWorker(source, files, version) {
  if (!SLOT.test(source)) throw new Error('app/web/sw.js cambió: revisa SLOT en app/web/vite.config.mjs');
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
  const id = createHash('sha256').update(JSON.stringify([version, sorted])).digest('hex').slice(0, 16);
  return source.replace(SLOT, () => JSON.stringify({ id, version, files: sorted }));
}

/** Lo que la app no pide nunca: los navegadores con .woff2 no usan .woff, y las licencias solo se publican. */
const NOT_OFFLINE = /\.woff$|\.md$/;

export function writeServiceWorker(dir) {
  const files = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    const name = path.slice(dir.length + 1).split(sep).join('/');
    if (entry.isFile() && name !== 'sw.js' && !NOT_OFFLINE.test(name)) files[name] = createHash('sha256').update(readFileSync(path)).digest('hex');
  }
  writeFileSync(join(dir, 'sw.js'), fillServiceWorker(readFileSync(new URL('./sw.js', import.meta.url), 'utf8'), files, VERSION));
}

const web = {
  name: 'atlas-web',
  transformIndexHtml: { order: /** @type {const} */ ('pre'), handler: webHtml },
  generateBundle() {
    for (const [file, fileName] of [['LICENSE', 'LICENSE.txt'], ['GPL-ADDITIONAL-PERMISSION.md'], ['THIRD_PARTY_NOTICES.md']]) {
      this.emitFile({ type: 'asset', fileName: fileName ?? file, source: readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8') });
    }
  },
  // Con todo ya escrito: el hash es el de los archivos que se publican.
  writeBundle: { order: /** @type {const} */ ('post'), sequential: true, handler: ({ dir }) => writeServiceWorker(dir) },
};

export default mergeConfig(
  base,
  defineConfig({
    publicDir: fileURLToPath(new URL('./public', import.meta.url)),
    plugins: [web, sqlitePatch()],
    worker: { plugins: () => [sqlitePatch()] },
    define: { __ATLAS_APP_VERSION__: JSON.stringify(VERSION) },
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    build: { outDir: OUT_DIR },
  }),
);
