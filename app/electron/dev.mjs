// `npm run dev`: arranca Vite (con recarga en caliente) y luego Electron apuntando a él.
// Al cerrar Electron se apaga Vite; con Ctrl+C se cierran los dos.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const configFile = fileURLToPath(new URL('../../ui/vite.config.mjs', import.meta.url));

const server = await createServer({ configFile });
await server.listen();
server.printUrls();

const url = server.resolvedUrls?.local?.[0] ?? `http://localhost:${server.config.server.port}/`;
const env = { ...process.env, ATLAS_DEV_SERVER_URL: url };
delete env.ELECTRON_RUN_AS_NODE; // si viene puesto, Electron arrancaría como Node

const child = spawn(electronPath, ['.', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env });

let closing = false;
async function shutdown(code) {
  if (closing) return;
  closing = true;
  await server.close().catch(() => {});
  process.exit(code);
}

child.on('exit', (code, signal) => shutdown(code ?? (signal ? 1 : 0)));
child.on('error', (err) => {
  console.error('No se pudo abrir Electron:', err.message);
  shutdown(1);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (child.exitCode === null) child.kill();
    else shutdown(0);
  });
}
