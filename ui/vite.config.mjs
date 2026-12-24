import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/** El servidor de Vite recarga por ws://; la app compilada no se conecta a ningún lado. */
export function withoutDevServer(html) {
  const out = html.replace(/ ws:\/\/localhost:\d+/, '');
  if (out === html || /localhost/.test(out)) throw new Error('ui/index.html cambió: revisa withoutDevServer() en ui/vite.config.mjs');
  return out;
}

// La UI vive en ui/, pero importa engine/ y core/ de la raíz del repo.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './', // Electron carga los archivos con file://
  plugins: [react(), { name: 'atlas-csp', apply: 'build', transformIndexHtml: withoutDevServer }],
  server: { port: 5173, strictPort: true, fs: { allow: [repoRoot] } },
  worker: { format: 'es' },
  build: { outDir: fileURLToPath(new URL('../dist-ui', import.meta.url)), emptyOutDir: true, target: 'es2022' },
});
