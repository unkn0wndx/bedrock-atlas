import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// La UI vive en ui/, pero importa engine/ y core/ de la raíz del repo.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './', // Electron carga los archivos con file://
  plugins: [react()],
  server: { port: 5173, strictPort: true, fs: { allow: [repoRoot] } },
  worker: { format: 'es' },
  build: { outDir: fileURLToPath(new URL('../dist-ui', import.meta.url)), emptyOutDir: true, target: 'es2022' },
});
